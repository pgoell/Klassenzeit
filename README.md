# klassenzeit

Timetabler for schools

## Setup

Needs [mise](https://mise.jdx.dev).

```sh
mise install      # rust, cargo-nextest, cargo-deny, cargo-machete, bun, lefthook, cocogitto, jq
mise run install  # git hooks + dependencies
mise run test     # nextest and doctests, vitest
mise run lint     # rustfmt, clippy, cargo-deny, cargo-machete, biome, tsc
mise run fe:dev   # the frontend on Vite's dev server
```

`frontend/` is an [Effect UI](https://github.com/Effect-TS/ui) app. Effect UI is a preview and not on npm: `frontend/package.json` takes `@effect/ui` from a pkg.pr.new URL that ends in a commit SHA, and Dependabot does not update it. To add `@effect/ui-kit` or `@effect/ui-devtools`, use the same URL form and the same SHA.

The Claude Code hook in `.claude/settings.json` needs `jq` on `PATH` or in mise's global config (`mise use -g jq`): it reads no project's mise config, so the `jq` above does not serve it.

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org); the `commit-msg` hook checks them with cocogitto.
