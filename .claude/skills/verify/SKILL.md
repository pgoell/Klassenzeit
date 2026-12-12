---
name: verify
description: Run a change in the real klassenzeit and keep evidence that it works. Use before every commit that changes behaviour and before opening a pull request.
---

# Verify a change

Passing tests are not this. To verify is to run what you changed the way its user will, and to keep what you saw.

<!-- Fill in the five sections below for klassenzeit once it has
something to start, or let the pstack skill create-verification-skill write
them in place of this file, keeping Rules. Then run this skill three times
from a clean checkout: all three runs must give the same result in under a
minute. Then delete this comment and "Not filled in yet". -->

## Not filled in yet

Until the sections below are filled in: run `mise run test`, and write "verify skill not filled in" under "Not checked" in the pull request.

## Launch

<!-- The one command that starts the app from a clean checkout, on dev data
only, and how to tell it is up: a port, a log line, a health URL. -->

## Doctor

<!-- One read-only check that says whether a running instance is worth
driving: the process is up, it is this build, the port is ours. -->

## Drive

<!-- How to reach a change the way its user does: a CLI call, an HTTP request,
a browser flow, a script. Then the flows that must always work, one line each:
the steps and the result to expect. -->

## Evidence

<!-- What to keep from a run: the command and its output, a screenshot, a log
line. It goes under Testing in the pull request. -->

## Cleanup

<!-- How to stop what Launch started, and what to delete. Never the evidence. -->

## Rules

- Drive the flow your change touches, and the flows that must always work.
- When a check still fails after three attempts at a fix, stop and ask a person. Say what you tried.
- Never make a check pass by skipping it, running it again or adding a sleep. Fix the cause of a flaky check, or delete the check and write down why.
