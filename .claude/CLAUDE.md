# klassenzeit: project instructions

Timetabler for schools

## Fresh start

- This `master` restarts the project from nothing. Do not read, port or cite the `archive/*` branches, any other pre-restart branch, or the issues and pull requests closed before the restart.
- No architecture decision records. A decision lives in the code and in the pull request that made it.

## Layout

- `src/`: the HTTP server, as the library (`lib.rs`) and the executable (`main.rs`) that reads its settings from the environment
- `src/accounts.rs`: signing up, logging in, recovering a password, and the limits against abuse
- `src/schools.rs`: schools, who plans for them, and what only the admin may do
- `migrations/`: the tables, applied when the server starts
- `tests/api/`: integration tests over HTTP against a real Postgres, run by nextest
- `frontend/`: the Effect UI app (bun, Vite); components and their tests sit side by side in `frontend/src/`
- `design/`: wireframes of screens to build, as plain HTML pages. A new screen takes its layout, colours and type from them; the colours and fonts are set in `frontend/src/style.css`

## Commands

mise owns every command. `mise tasks` lists them.

```sh
mise run services       # Postgres and a mailbox in Docker, for development and tests
mise run test           # cargo nextest, doctests, vitest
mise run lint           # cargo fmt --check, clippy, cargo deny, cargo machete, biome check, tsc --noEmit
mise run fmt            # cargo fmt, biome format
mise run serve          # the whole app on http://127.0.0.1:3000
mise run fe:dev         # Vite dev server
mise run fe:build       # build into frontend/dist
mise run check-commits  # cocogitto on unpushed commits
```

## Structure

- Build deep modules: a small interface over much hidden work. No pass-through wrappers, barrel files or `utils` grab bags.
- A module's public names are its `pub` items. Other modules use those and reach no deeper; keep the rest private or `pub(crate)`.
- Clippy warnings are errors. Turn a lint off under `[lints]` in `Cargo.toml`, with the reason, not with `#[allow]` in the code.
- `cargo deny` fails on a dependency whose licence is not in `deny.toml`, and `cargo machete` on one the code does not use.
- The frontend is Effect UI, a preview whose API still changes. Read `frontend/node_modules/@effect/ui/AGENTS.md` before writing a component: it is the guide for the installed version.
- At most about 7 entries per folder; above that, group by concept into a subfolder with one entry point. `scripts/check-fan-out` enforces it, with `.fan-out-baseline` for accepted overages and `.fan-out-excludes` for folders that are lists by design.
- No file passes 5000 tokens (bytes/4); `scripts/check-file-size` enforces it. A Claude Code hook in `.claude/settings.json` runs both checks on each edit.

## Comments and pull requests

- Names and structure explain the code. A comment says only what the code cannot: a limit from outside it (a spec, a hardware or library quirk) or a reason that would surprise a reader. No comment restates the code, narrates the change or tells its history.
- `scripts/check-comments` fails on a comment a change adds, on commit, push and in CI. It lets through license headers, tool directives (`noqa`, `biome-ignore`, `NOLINT` ...), doc comments (`/**`, `///`, `//!`), a Rust `SAFETY:` comment and a comment that links the spec, issue or vendor doc it follows. Turn a "do not change" comment into a type, lint rule or test instead. Generated or vendored code goes in `.comments-excludes`. In Claude Code, `/pstack:no-comments` (the pstack plugin) reviews a diff by the same rule.
- The pull request explains the change. Under "Changes" in its body, show each change that needs explaining as a short excerpt of the code, say why it looks that way, and link the docs, spec or issue it follows.

## Conventions

- Conventional Commits (`feat:`, `fix:`, `chore:` ...). The `commit-msg` hook rejects anything else.
- Default branch is `master`. With branch protection applied (`mise run repo:apply-settings`), changes land through PRs that pass Lint, Test, Commits, Review and Security.
- Before a commit that changes behaviour, run the `verify` skill (`.claude/skills/verify/SKILL.md`) and put what it shows under Testing in the pull request.
- `.claude/settings.json` turns on the pstack plugin. For a change that needs rigour, start the task with `/pstack:poteto-mode`. Before you open a pull request that changes behaviour, review the diff with pstack's `interrogate`: only a person can type `/pstack:interrogate`, so an agent reads `skills/interrogate/SKILL.md` in the installed plugin and follows it. Its reviewers are the `interrogate reviewers` line of `~/.claude/rules/pstack-models.md`; name under Testing each one that answered and each that did not.
- An issue says what shows it is finished under "Done when" (`.github/ISSUE_TEMPLATE/task.md`), also when you open it with `gh`. A pull request's body shows the command and output that prove it, says what no check covers, and lists what the change decided that the issue did not.
- Review and Security are Claude reviews in CI. They follow `REVIEW.md`; answer every Important thread before the merge. A PR that touches a path in `.github/CODEOWNERS` also needs a code owner's review.
- Every `uses:` in a workflow names a full commit SHA, with the version as a comment. The repo refuses an action on a tag, and any action whose owner is not in `.github/selected-actions.json`. Dependabot updates the SHAs.
- Update from the Copier template with `uvx copier update`.
