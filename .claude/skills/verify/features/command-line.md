# Command line

The `klassenzeit` binary prints the name of the project.

## Sub-features

- `cli-name` prints `klassenzeit`.

## How to get to it (user POV)

- Run `cargo run`, or `target/debug/klassenzeit` after `cargo build`.

## Driving it with drive.ts

Preconditions: the Rust toolchain from `mise install`.

- **Name.** Run `target/debug/klassenzeit`. Stdout is `klassenzeit` and a newline, and the exit code is 0.

## Gotchas

- The binary ignores every argument and starts no server. The frontend does not talk to it.
