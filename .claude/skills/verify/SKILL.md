---
name: verify
description: Run a change in the real klassenzeit and keep evidence that it works. Use before every commit that changes behaviour and before opening a pull request.
---

# Verify a change

Passing tests are not this. To verify is to run what you changed the way its user will, and to keep what you saw.

The app today is an HTTP server with accounts: people sign up with a mailed link, log in, recover their password, and see their school and keep its subjects. The admin creates schools and says who plans for them. `features/README.md` lists what a user can reach and how to drive it.

## Launch

From the repo root, after `mise install` and `mise run install`:

```sh
mise exec -- bun .claude/skills/verify/drive.ts
```

This one command builds the frontend and the server, launches, checks, drives every flow in the feature map, keeps the evidence and cleans up. After the first build it takes a few seconds, exits 0 when every line says `ok`, and exits 1 with a `FAIL` line otherwise. It needs Google Chrome or Chromium on the machine, and Docker for the services of `compose.yaml`: Postgres and a mailbox that catches every mail. There is no data or login to set up.

Each run takes a free port, a database of its own and its own headless Chrome, so runs can go side by side, and none touches a dev server or browser that is already open. The app is ready when `#app a` is on the page. The server answers before that.

To look around by hand, run `mise run serve`, which takes port 3000. Mails show up at <http://127.0.0.1:58025>.

## Doctor

```sh
mise exec -- bun .claude/skills/verify/drive.ts --doctor
```

It builds and starts the server from this checkout, checks the page title and that the app renders with no console error, prints the commit (`-dirty` with uncommitted changes), and stops. Run it first when anything looks off. `server.log` and `server.err.log` in the evidence folder say why a server did not start.

## Drive

The flows that must always work are the functions in `flows/`, which `drive.ts` calls in turn:

- `/api/health` answers `ok`, an unknown path under `/api` answers 404, and any other path gets the page.
- The landing page opens the dialogs to register and to log in, and Escape closes them.
- A new address signs up with a mailed link, logs out, recovers the password with another link and logs in. A used link and the old password are refused.
- Every page and every dialog links to the Impressum and the privacy notice, which open without a login.
- After 20 wrong passwords from one client the next gets 429.
- The admin creates a school and adds a planner, who then sees it. An account without a school is told so.
- The admin renames a school and deletes it.
- The admin and the planner each open the school and add, rename and delete a subject. Someone else who opens its address does not see it.
- The planner takes the suggested lesson times, changes them and finds them after a reload.
- The planner adds teachers with hours and subjects, marks when one is away, and deletes one.
- The planner adds a classroom, a gym, and a pool that is free in two lessons.
- The planner adds a Stundentafel and a class, and cannot delete the room of that class.
- The planner writes and records feedback, and the admin reads, plays and deletes it.

When a change adds or alters something a user can reach, add its flow to `flows/` as a function that clicks and reads the page the way the user does, and its file to `features/`. Wait with `until` for the state you expect, never with a fixed sleep. Do not import the app's modules or set its model: that is what the tests in `frontend/src/` do.

## Evidence

Each run writes `target/verify/<time>/`, which git ignores:

- `transcript.txt`: the commit and each step with the value it read
- `admin.png`, `planner.png`, `no-school.png`: the start page for each of them, and with `-phone` at the width of a phone
- `subjects-*.png`, `rename-*.png`: the page of a school with its subjects, for the admin and the planner
- `times.png`: the lesson times
- `teachers.png`: the teachers, with one open
- `rooms.png`, `pool.png`: the rooms, with one open
- `curricula.png`, `classes.png`: the Stundentafeln and the classes, with one open
- `feedback-*.png`: the dialog while it records and after it, and the page where the admin reads it
- `delete-school.png`: the question before a school is deleted
- `landing.png`: what a visitor sees
- `sign-up.png`, `wrong-password.png`: two of the forms
- `forgot-logged-in.png`: the dialog of `/forgot` over the page of a logged-in person
- `landing-*.png`, `sign-up-*.png`, `impressum-*.png`, `datenschutz-*.png`: each at desktop and phone width
- `server.log`, `server.err.log`: the server

Put the command and the transcript under Testing in the pull request. Open the screenshot yourself before you claim how something looks.

## Cleanup

`drive.ts` stops the server and the Chrome it started and drops its database, also after a failure, and leaves the evidence. Delete `target/verify/` when you no longer need it. Never stop the server or Chrome by process name: another session may own it.

## Rules

- Drive the flow your change touches, and the flows that must always work.
- When a check still fails after three attempts at a fix, stop and ask a person. Say what you tried.
- Never make a check pass by skipping it, running it again or adding a sleep. Fix the cause of a flaky check, or delete the check and write down why.
