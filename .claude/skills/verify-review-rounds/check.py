#!/usr/bin/env python3
"""Explore every history of a small pull request against the real round.sh.

Exit 0: the promise holds, and the known finding is still there.
Exit 1: a history breaks the promise, or the known finding is gone.
"""
import argparse
import json
import os
import subprocess
import sys
import tempfile
from collections import deque
from functools import cache
from pathlib import Path
from typing import NamedTuple

ROOT = Path(__file__).resolve().parents[3]
SCRIPT = ROOT / ".github/review/round.sh"
WORKFLOW = ROOT / ".github/workflows/ci.yml"

PARENTS = {
    "m0": [], "m1": ["m0"],
    "s1": ["m0"],
    "a": ["m0"], "b": ["a"], "a2": ["m0"], "b2": ["a2"],
    "a+m1": ["a", "m1"], "b+m1": ["b", "m1"],
    "p": ["s1"], "q": ["p"], "p+m1": ["p", "m1"],
}
HEADS = [c for c in PARENTS if c not in ("m0", "m1", "s1")]
BASES = {"master at m0": "m0", "master at m1": "m1", "the parent branch": "s1"}

WORKFLOW_FACTS = {
    "a retarget starts no round": "types: [opened, synchronize, reopened, ready_for_review]",
    "the reviewer runs unless the plan says stop": "if: steps.round.outputs.stop == 'false'\n        uses: anthropics/claude-code-action@",
    "a round is recorded only after the steps before it passed": "if: steps.round.outputs.rerun == 'false'\n        env:\n          ROUND:",
    "only these pull requests go without a round": "needs.lint.result == 'success' && needs.test.result == 'success' &&\n            github.event.pull_request.head.repo.full_name == github.repository &&\n            github.event.pull_request.user.login != 'dependabot[bot]' &&\n            !github.event.pull_request.draft }}",
    "the base is the merge base": 'git merge-base "origin/$GITHUB_BASE_REF" HEAD',
}

MUTANTS = {
    "trusts a marker anyone pasted": ('select(.user.login == \\"github-actions[bot]\\") | ', ""),
    "reads the other review's marker": ('marker="<!-- ci-review:$KIND"', 'marker="<!-- ci-review:"'),
    "stops when the last round is an ancestor": ("from=$last_sha\n", "from=$last_sha; rerun=true\n"),
    "keeps a range from before a force push": ('if git merge-base --is-ancestor "$last_sha" "$HEAD_SHA" 2>/dev/null; then', "if true; then"),
    "starts the range at the new head": ("from=$last_sha\n", "from=$HEAD_SHA\n"),
}

FAKE_GH = """#!/usr/bin/env bash
set -euo pipefail
jq_filter= body=
while [ $# -gt 0 ]; do
  case $1 in
    --jq) jq_filter=$2; shift ;;
    -f) body=${2#body=}; shift ;;
  esac
  shift
done
if [ -n "$body" ]; then printf %s "$body" >"$FAKE_POSTED"; else jq -r "$jq_filter" "$FAKE_COMMENTS"; fi
"""


class State(NamedTuple):
    head: str
    base: str
    recorded: str | None
    reviewed: frozenset
    green: bool


@cache
def ancestors(commit):
    return frozenset([commit]).union(*(ancestors(p) for p in PARENTS[commit]))


def brought_in(head, base):
    return ancestors(head) - ancestors(BASES[base])


class Sandbox:
    def __init__(self, folder, script):
        self.folder, self.script = Path(folder), script
        bin_dir = self.folder / "bin"
        bin_dir.mkdir()
        (bin_dir / "gh").write_text(FAKE_GH)
        (bin_dir / "gh").chmod(0o755)
        self.env = {
            "PATH": f"{bin_dir}:{os.environ['PATH']}", "HOME": folder, "GIT_CONFIG_NOSYSTEM": "1",
            "GIT_AUTHOR_NAME": "x", "GIT_AUTHOR_EMAIL": "x@example.invalid", "GIT_AUTHOR_DATE": "2026-01-01T00:00:00Z",
            "GIT_COMMITTER_NAME": "x", "GIT_COMMITTER_EMAIL": "x@example.invalid", "GIT_COMMITTER_DATE": "2026-01-01T00:00:00Z",
            "GITHUB_REPOSITORY": "o/r", "PR": "1",
        }
        self.git("init", "-q")
        tree = self.git("hash-object", "-t", "tree", "-w", "/dev/null")
        self.sha = {}
        for name, parents in PARENTS.items():
            flags = [x for p in parents for x in ("-p", self.sha[p])]
            self.sha[name] = self.git("commit-tree", tree, *flags, "-m", name)
        self.name = {sha: name for name, sha in self.sha.items()}

    def git(self, *args):
        return subprocess.run(["git", *args], cwd=self.folder, env=self.env, capture_output=True, text=True, check=True).stdout.strip()

    def round_sh(self, action, **env):
        subprocess.run(["bash", str(self.script), action], cwd=self.folder, env=self.env | env, check=True, capture_output=True, text=True)

    @cache
    def record(self, kind, head):
        posted = self.folder / "posted"
        self.round_sh("record", KIND=kind, HEAD_SHA=self.sha[head], FROM=self.sha["m0"], ROUND="1", COMMENT_ID="", FAKE_POSTED=str(posted))
        return posted.read_text()

    @cache
    def plan(self, kind, head, base, recorded):
        other = "security" if kind == "review" else "review"
        bot, stranger = {"login": "github-actions[bot]"}, {"login": "stranger"}
        comments = [{"id": 1, "user": bot, "body": self.record(kind, recorded)}] if recorded else []
        comments.append({"id": 2, "user": bot, "body": self.record(other, head)})
        comments.append({"id": 3, "user": stranger, "body": self.record(kind, head)})
        listed, output = self.folder / "comments.json", self.folder / "output"
        listed.write_text(json.dumps(comments))
        output.write_text("")
        base_sha = self.git("merge-base", self.sha[BASES[base]], self.sha[head])
        self.round_sh("plan", KIND=kind, HEAD_SHA=self.sha[head], BASE_SHA=base_sha, FAKE_COMMENTS=str(listed), GITHUB_OUTPUT=str(output))
        out = dict(line.split("=", 1) for line in output.read_text().splitlines())
        return out["stop"] == "true", self.name[out["from"]]


def steps(sandbox, kind, state, retargets):
    for head in HEADS:
        if head != state.head:
            yield f"push {head} as the new head", state._replace(head=head, green=False)
    if state.base == "master at m0":
        yield "master moves on to m1", state._replace(base="master at m1")
    if retargets and state.base == "the parent branch":
        yield "retarget the pull request to master", state._replace(base="master at m0")
    stop, start = sandbox.plan(kind, state.head, state.base, state.recorded)
    if stop:
        yield "CI runs, finds this head recorded and skips the review", state._replace(green=True)
        return
    covered = ancestors(state.head) - ancestors(start)
    done = state._replace(reviewed=state.reviewed | covered)
    yield f"CI reviews {start}..{state.head} and records it", done._replace(recorded=state.head, green=True)
    yield f"CI reviews {start}..{state.head} and dies before the record", done._replace(green=False)


def broken(sandbox, kind, state):
    start = sandbox.plan(kind, state.head, state.base, state.recorded)[1]
    if start not in ancestors(state.head):
        return f"the next round would start at {start}, which is not in the history of {state.head}"
    missed = brought_in(state.head, state.base) - state.reviewed
    if state.green and missed:
        return f"the check is green, but no round covered {', '.join(sorted(missed))}"
    return None


def explore(sandbox, kind, retargets):
    came_from = {State(h, b, None, frozenset(), False): None for h in HEADS for b in BASES}
    queue = deque(came_from)
    while queue:
        state = queue.popleft()
        if why := broken(sandbox, kind, state):
            return len(came_from), why, path_to(state, came_from)
        for step, after in steps(sandbox, kind, state, retargets):
            if after not in came_from:
                came_from[after] = (step, state)
                queue.append(after)
    return len(came_from), None, []


def path_to(state, came_from):
    path = []
    while came_from[state]:
        step, state = came_from[state]
        path.append(step)
    return [f"open a pull request with head {state.head} against {state.base}", *reversed(path)]


def check(script, retargets):
    with tempfile.TemporaryDirectory() as folder:
        sandbox = Sandbox(folder, script)
        total = 0
        for kind in ("review", "security"):
            count, why, path = explore(sandbox, kind, retargets)
            total += count
            if why:
                return total, why, path
        return total, None, []


def show(why, path):
    for number, step in enumerate(path, 1):
        print(f"      {number}. {step}")
    print(f"      => {why}")


def check_mutants():
    source, survived = SCRIPT.read_text(), 0
    for name, (old, new) in MUTANTS.items():
        if source.count(old) != 1:
            print(f"FAIL  mutant '{name}' no longer applies to round.sh: update MUTANTS")
            survived += 1
            continue
        with tempfile.NamedTemporaryFile("w", suffix=".sh") as variant:
            variant.write(source.replace(old, new))
            variant.flush()
            _, why, path = check(variant.name, retargets=False)
        print(f"{'ok  ' if why else 'FAIL'}  mutant '{name}' {'is caught' if why else 'survives'}")
        if why:
            show(why, path)
        survived += not why
    return survived


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--mutants", action="store_true", help="also show the check failing on broken variants of round.sh")
    options = parser.parse_args()
    failures = 0

    workflow = WORKFLOW.read_text()
    for fact, text in WORKFLOW_FACTS.items():
        if text not in workflow:
            print(f"FAIL  ci.yml no longer shows that {fact}: update the model in check.py")
            failures += 1

    count, why, path = check(SCRIPT, retargets=False)
    print(f"{'FAIL' if why else 'ok  '}  green means every commit was in a round ({count} states)")
    if why:
        show(why, path)
        failures += 1
    else:
        _, why, path = check(SCRIPT, retargets=True)
        print(f"{'known' if why else 'FAIL '} finding: a retargeted pull request {'stays green with unreviewed commits' if why else 'no longer breaks the promise; see Known finding in SKILL.md'}")
        if why:
            show(why, path)
        failures += not why

    if options.mutants:
        failures += check_mutants()
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
