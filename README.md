# klassenzeit

Timetabler for schools

## Setup

Needs [mise](https://mise.jdx.dev).

```sh
mise install      # rust, cargo-nextest, cargo-deny, cargo-machete, bun, lefthook, cocogitto, jq
mise run install  # git hooks + dependencies
mise run test     # nextest and doctests, vitest
mise run lint     # rustfmt, clippy, cargo-deny, cargo-machete, biome, tsc
mise run serve    # the whole app on http://127.0.0.1:3000
mise run fe:dev   # the frontend on Vite's dev server
```

The app needs Postgres and a mail server. For development and tests `mise run services` starts both in Docker from `compose.yaml`, and the tasks above do that by themselves. Mails go nowhere: read them at <http://127.0.0.1:58025>. For `mise run fe:dev`, run `mise run serve` beside it, because Vite passes `/api` on to port 3000.

The server reads its settings from the environment and does not start without them. `mise.toml` has the values for development.

| Setting | What it is |
| --- | --- |
| `DATABASE_URL` | the Postgres database; the server brings its tables up to date on start (`migrations/`) |
| `KLASSENZEIT_ADDR` | the address to listen on |
| `KLASSENZEIT_WEB` | the folder with the built frontend |
| `KLASSENZEIT_URL` | where users reach the app, no slash at the end; mailed links start with it |
| `KLASSENZEIT_SMTP` | the mail server, such as `smtp://user:password@host:587?tls=required` |
| `KLASSENZEIT_MAIL_FROM` | the sender of every mail |
| `KLASSENZEIT_ADMIN` | the email address of the account that creates schools and says who plans for them; `admin@example.com` in development |

The limits on mails and logins count by client, and take the client's address from the header `X-Real-Ip`. The reverse proxy in front must set that header itself and drop what a client sends.

## Deploy

The app runs at <https://klassenzeit.pgoell.com>. Each push to `master` builds an image, pushes it to `ghcr.io/pgoell/klassenzeit` and sends the commit SHA to the server over SSH (`.github/workflows/deploy.yml`). The server pulls that image and goes back to the one before when it does not come up. The compose file, the route and the server's side of the deploy live in the private repo `pgoell/server-infra`.

`frontend/` is an [Effect UI](https://github.com/Effect-TS/ui) app. Effect UI is a preview and not on npm: `frontend/package.json` takes `@effect/ui` from a pkg.pr.new URL that ends in a commit SHA, and Dependabot does not update it. To add `@effect/ui-kit` or `@effect/ui-devtools`, use the same URL form and the same SHA.

The Claude Code hook in `.claude/settings.json` needs `jq` on `PATH` or in mise's global config (`mise use -g jq`): it reads no project's mise config, so the `jq` above does not serve it.

`.claude/settings.json` also turns on [pstack](https://github.com/cursor/plugins/tree/main/pstack), a Claude Code plugin for planning, reviewing and proving changes. Once per machine, run `claude plugin marketplace add cursor/plugins` and, in this repo, `claude plugin install pstack@cursor-plugins --scope project`. Then run `/pstack:setup-pstack` in a session: it writes which model takes which role to `~/.claude/rules/pstack-models.md`, outside the repo. [Its guide](https://github.com/cursor/plugins/blob/main/pstack/docs/guide/README.md) starts with a first task.

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org); the `commit-msg` hook checks them with cocogitto.
