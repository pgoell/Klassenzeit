---
name: verify-review-rounds
description: Check that CI's Review and Security checks cannot turn green on commits no review round covered. Use when a change touches .github/review/round.sh or the triggers or review job in .github/workflows/ci.yml, also after a Copier update.
---

# Verify the review rounds

Review and Security are required checks, and `round.sh` lets a round skip what an earlier round covered.

- **Promise**: for a pull request that gets rounds, a green check means that every commit it brings in was in a round that ran to its end. And a round's range always starts in the history of the head it reviews.
- **Who gets rounds**: a pull request from this repo, not a draft, not by Dependabot, with Lint and Test passed. For all others the `decide` step ends the job green with no round, on purpose.
- **Harm**: without it, code merges to `master` with a green Review that nobody reviewed.

## Run

```sh
mise exec -- python .claude/skills/verify-review-rounds/check.py            # about 5 seconds
mise exec -- python .claude/skills/verify-review-rounds/check.py --mutants  # about 20 seconds
```

The check runs the real `round.sh`, with real git and `jq`, on every state a small pull request can reach: each order of pushes, force pushes, merges of `master`, rounds, reruns, and rounds that die before the record. Only `gh` is a stand-in. `--mutants` also shows the check failing on five broken variants of `round.sh`.

Exit 0 means the promise holds and the one known finding is still there. Anything else exits 1.

## Read a failure

A failure prints the shortest history that breaks the promise, then what went wrong. Commit names are in `PARENTS` in `check.py`: `a`, `b` are a branch, `a2`, `b2` the same branch after a force push, `s1` the parent of a stacked branch, `p`, `q` the branch on top of it, and `x+m1` a merge of `master` into `x`.

1. Follow the history in `round.sh` by hand, step by step.
2. If the script does what the history says, the bug is real. Fix `round.sh`, not the check.
3. If GitHub or the workflow cannot do one of the steps, the model is wrong. Fix `steps` in `check.py`, and say in the pull request why the step cannot happen.
4. `ci.yml no longer shows that ...` means the workflow changed in a way the model assumes. Read the new workflow, update `steps` and `WORKFLOW_FACTS` together.
5. A Python traceback from `round_sh` means `round.sh` itself failed. Run it with the environment that `plan` in `check.py` sets.

Never drop a commit, a step or a mutant to make the check pass.

## Known finding

A round is tied to the head commit, not to the base. So this history ends green:

1. A pull request targets another branch, not `master`.
2. CI reviews its commits and records the head.
3. Someone retargets it to `master`. CI does not start on that event, and the check stays green.

The pull request now also brings in the other branch's commits, and no round here covered them. A later push does not repair it, because the next round starts at the recorded head. Until it is fixed, close such a pull request and open a new one against `master`.

`round.sh` comes from the template `pgoell/project-template`, so a fix belongs there. Once it is fixed, `check.py` fails with "no longer breaks the promise": then call `check` with `retargets=True` for the main check, remove the known finding there and here.

## What it covers

| Code | In the check |
| --- | --- |
| `plan` and `record` in `.github/review/round.sh` | the real script runs |
| triggers, the `decide` and `base` steps and the `if:` of the review and record steps in `.github/workflows/ci.yml` | modelled by hand in `steps`, with the lines it relies on in `WORKFLOW_FACTS` |

Last confirmed against commit `e3861c6`. Before you rely on the check, look for changes since then:

```sh
git diff e3861c6 -- .github/review/round.sh .github/workflows/ci.yml
```

Move that commit forward, in both places, only after you have read the diff and confirmed that `steps` still describes the workflow.

Bounds: the commits in `PARENTS`, one base move, one retarget, and one recorded comment per review. The round number is always 1, since it changes only the text.

Not covered: the pull requests that get no rounds. From reading `ci.yml`, not from a run: rerunning an old CI run from when a pull request was a draft should turn the check green with no round, because a rerun keeps the old event. Also not covered: whether a review finds anything, whether its threads get answered, what `context.sh` shows the reviewer, two rounds at the same time (the workflow cancels the older one), and a failing GitHub API.
