---
title: Choose a framework
description: Tylix JS, Tylix Rust and Tylix Go share the pages, the database, migrations and the CLI. They differ in the language you write the server in.
---

Tylix comes in three frameworks, one per backend language. All three use the same pages (`.tyx`, React, Vue, Svelte or Angular), the same database and migrations, the same `.env` and the same CLI. They also answer the same way. A user signed in through one is served by the others, and workers in all three can share one queue.

```stack
tylix node | Tylix JS
tylix rust | Tylix Rust
tylix go | Tylix Go
```

| | [Tylix JS](/docs/js) | [Tylix Rust](/docs/rust) | [Tylix Go](/docs/go) |
| --- | --- | --- | --- |
| Server code | TypeScript or JavaScript in `app/` | Rust in `server/` | Go in `server/` |
| Pages | `.tyx`, React, Vue, Svelte, Angular | The same | The same |
| Databases | SQLite, PostgreSQL, MySQL, MariaDB, CockroachDB, MongoDB | The same without MongoDB | The same without MongoDB |
| Migrations | TypeScript / JavaScript, `npx tylix migrate` | The same | The same |
| Builds | None | A few minutes the first time, then seconds | A second or two |
| Production | `npx tylix start --workers auto` | One multi-threaded binary with the pages inside | One static binary with the pages inside |
| Only here | MongoDB, plugins | | No C toolchain needed |

## Which one?

- **Tylix JS** if you want one language from the database to the browser and nothing to compile. It's the default. Start with the [overview](/docs/js).
- **Tylix Rust** if you want low memory use and latency under load, in a single file to deploy. Start with the [overview](/docs/rust).
- **Tylix Go** if you want low memory use with fast builds and a static binary. Coming from Gin, Echo or Fiber? Start with the [overview](/docs/go).

You choose when you create the app (`npm create tylix@latest`, then the backend question, or `--backend rust` / `--backend go`). The backend is the `backend` key in `tylix.config`, and the pages don't change when it does.

## What they share

These pages apply to every framework:

- [The .tyx language](/docs/pages), [routing & layouts](/docs/routing), [translations](/docs/translations) and [server rendering](/docs/server-rendering).
- [React, Vue, Svelte & Angular](/docs/frontends).
- [Migrations](/docs/migrations), [maintenance mode](/docs/maintenance) and [installable apps](/docs/pwa).
- The [CLI](/docs/cli), [testing](/docs/testing) and the [editor & DevTools](/docs/editor-and-devtools).
