# Review guide

The CI reviewer reads this file, `.claude/CLAUDE.md` and the pull request
before it reads the diff. Keep it short: every line costs a review.

## What counts as a failure here

- A person gets into an account that is not theirs, or is locked out of their own.
- The app mails people who did not ask for it, or so many that the provider blocks us.
- A migration loses data, or the version before it cannot run on the new tables: a failed deploy goes back to that version.

## Checks by trigger

Bugs that got past review once, as rows. Check only the rows whose trigger this
diff matches.

<!-- Add a row when a bug gets past review: what in a diff should have raised
the question, what to check, and the pull request or incident it comes from.
Delete a row that no longer fires. For example:

- **Trigger**: the diff changes a stored format or a message type.
  **Check**: does data written before the change still load?
  **From**: #12 -->

## Security model

- Anyone may open the site and sign up. An account exists only after its owner opened a mailed link.
- No answer, status or delay may say whether an address has an account.
- A route that sends a mail or checks a password must count against a limit in `src/accounts.rs` before it does the work.
- The app trusts `X-Real-Ip`: only Caddy can reach it, and Caddy overwrites the header.
- Link and session tokens are stored as SHA-256 hashes, passwords as argon2id. None of them may be logged.
- The session cookie is `HttpOnly`, `Secure` and `SameSite=Lax`, and routes that change something take JSON only. That is the whole defence against cross-site requests, so a `GET` must change nothing.
- The database URL and the mail key live in env files on the server, never in the repo. `compose.yaml` and `mise.toml` hold development values only.

## Design

Look at how the change is built as well as whether it works. The lints see one
function or one file; they miss these. Each point must name what would show
it, so the author can check it:

- A shallow module: a new file, function or component whose body only passes
  calls on. Name the caller it should fold into.
- One task spread thin: name the files this one change touched that always
  change together, and the one they should become.
- A list written out twice: name every copy of the list (kinds of page,
  routes, settings) that must now be kept the same by hand.
- Code in the wrong home: name the module the feature lives in and why the
  code belongs there.
- A file cut at a line count to fit the size limit: name the commit that cut it.
- A rule of `.claude/CLAUDE.md` broken. Quote the rule.
- An explanation in the wrong place: a comment that restates the code, narrates
  the change or tells its history (name the line, and say whether to delete it
  or move its reason to the PR body), or a change the code does not explain
  whose PR body gives no excerpt and reason (name the change).

Taste with no rule behind it is not a finding.

## What not to flag

- Formatting and the rules the linters in `mise run lint` already enforce.
- A missing test where the PR body names the test that covers the line.
- A design point about code the diff does not touch.

## How to report

Only an Important finding becomes a thread on its line, and every thread must be
answered before the merge. Everything else goes in the summary, where the
author reads it and nothing waits on it: an agent fixes whatever it is told, so a
blocking design point costs a commit and a CI run whether it mattered or not.

- **Important**: a bug this diff brings in, a gap against the linked issue, or
  a test the PR body names that would pass with the change reverted.
  A thread on the file and line, naming the class of bug so the author fixes
  every place it occurs. Important findings come first: never leave one out to
  make room for anything else.
- **Design**: a point from the list above, with the change you would make. At
  most 3, in the summary.
- **Pre-existing**: a bug the base branch already has. In the summary, as a
  line the author can turn into an issue.
- **Nit**: worth a look, safe to ignore. In the summary.

Every finding names a file and a line in the diff; do not guess a file name.
