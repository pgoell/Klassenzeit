# Counter page

The home page shows a number and two buttons that change it.

## Sub-features

- `counter-start` shows 0 on load.
- `counter-up` adds one with `+`.
- `counter-down` takes one away with `-`, also below zero.

## How to get to it (user POV)

- Open the address that `mise run serve` prints, or <https://klassenzeit.pgoell.com>, and log in.

## Driving it with drive.ts

Preconditions: logged in, see [Accounts](./accounts.md). Each page load starts at 0.

- **Start.** Open the page. The number reads `0`, and the buttons read `-` and `+`.
- **Up.** Click `+` twice. The number reads `1`, then `2`.
- **Down.** Click `-` three times. The number reads `1`, `0`, `-1`.
- **Proof.** `counter.png` shows the page at `1`, and `transcript.txt` has each step.

## Gotchas

- The buttons have no accessible name beyond `-` and `+`, so `drive.ts` finds them by position and checks their labels first.
- The count lives in the page only. A reload sets it to 0, and that is not a bug.
