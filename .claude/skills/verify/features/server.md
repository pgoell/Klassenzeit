# Server

The `klassenzeit` binary serves the page and the API on one address.

## Sub-features

- `server-health` answers `ok` at `/api/health`.
- `server-page` gives the page at every path outside `/api` and `/assets`.
- `server-stop` exits 0 on SIGTERM.

## How to get to it (user POV)

- Run `mise run serve` and open the address it prints.

## Driving it with drive.ts

Preconditions: the Rust and bun toolchains from `mise install`.

- **Health.** Fetch `/api/health`. The answer is 200 and `ok`.
- **Unknown API route.** Fetch `/api/gone`. The answer is 404.
- **Page route.** Fetch `/some/route`. The answer is the page.
- **Stop.** Send SIGTERM. The exit code is 0.

## Gotchas

- The server reads `frontend/dist`, so a frontend change shows only after `mise run fe:build`.
