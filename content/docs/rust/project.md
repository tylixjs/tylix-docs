---
title: Project layout
description: The folders of a Rust app, and what tylix dev does with them.
---

## Project layout

```text
my-app/
├── app/
│   ├── pages/              .tyx pages and components, as in any Tylix app
│   └── types/api.d.ts      the typed client, written from your Rust routes
├── database/migrations/    migrations (TypeScript/JavaScript), run by npx tylix migrate
├── public/                 static files
├── resources/mail/         mail views (.html, .txt)
├── server/                 the Rust crate
│   ├── Cargo.toml
│   ├── build.rs            packs the pages and public/ into release builds
│   └── src/
│       ├── main.rs         the App: auth, routes, jobs, seeders, schedule
│       ├── tests.rs        API tests (npx tylix test)
│       ├── routes/         mod.rs, posts.rs, uploads.rs, ...
│       ├── jobs/           background jobs
│       ├── seeders/        db:seed
│       └── schedule.rs     scheduled tasks
├── .env
└── tylix.config.ts         backend: "rust"
```

Apps created with create-tylix 2.2.0 have the crate in `backend/` instead of `server/`. Both work.

A Rust app has no `app/routes`, `app/controllers`, `app/models`, `app/jobs`, `app/seeders`, `app/mail` or `app/schedule.ts`: that code is Rust.

`server/src/main.rs` wires everything together:

```rust title="server/src/main.rs"
mod jobs;
mod routes;
mod schedule;
mod seeders;
#[cfg(test)]
mod tests;

// The pages and public/ files `tylix build` compiled (empty in debug
// builds, where `tylix dev` serves them).
static PACK: &[u8] = tylix::include_pack!();

fn main() {
    app().run();
}

// main runs it; the tests in tests.rs build it too.
pub fn app() -> tylix::App {
    tylix::App::new()
        .pack(PACK)
        .auth()                       // sign-up, login, sessions, password reset, OAuth
        .routes(routes::all)          // your API
        .jobs(jobs::all)              // tylix queue:work
        .seeders(seeders::all)        // tylix db:seed
        .schedule(schedule::all)      // tylix schedule:work
}
```

### The Tylix version

`server/Cargo.toml` takes the crates at one release. They have the same version as the npm packages, so change both together:

```toml title="server/Cargo.toml"
tylix = { git = "https://github.com/tylixjs/tylix", tag = "v3.3.2" }
```

Apps made before 3.3 have `branch = "main"` there, which follows every change. Write the tag instead, also for `tylix-pages`. `npx tylix doctor` says which one belongs to your packages.

### Apps made before 2.5

Apps made before Tylix 2.5 build the `App` inside `main` and end with `.run();`. That still works; move the chain into `fn app()` to write tests.

| `App` method | |
| --- | --- |
| `.pack(PACK)` | Serves the pages and `public/` embedded by `tylix build` |
| `.auth()` | The built-in auth routes on the `users` and `auth_sessions` tables. `.auth_with(settings)` changes session lifetimes |
| `.routes(f)` | Your routes. Matched before pages and files |
| `.permission_rule(name, rule)` | A resource rule for `ctx.can_on` (see [Permissions](/docs/rust/auth#roles-and-permissions)) |
| `.jobs(f)` | Background jobs |
| `.channels(f)` | Live channels |
| `.seeders(f)` | Seeders |
| `.schedule(f)` | Scheduled tasks |
| `.configure(f)` | Changes server settings (`ServerConfig`) in code |
| `.run()` | Starts the server, or runs a worker command (below) |

## Development

```bash
npm run dev          # npx tylix dev
```

`tylix dev` compiles the `.tyx` pages as usual, builds `server/` with Cargo, runs the binary on a private port and proxies `/api` to it. When you save a `.rs` file it rebuilds and restarts the binary, refreshes `app/types/api.d.ts` and reloads open tabs.

A compile error doesn't stop the dev server. It's shown:

- in the terminal, with Cargo's output;
- on every page, in the dev error page, with the Rust file, line and code frame;
- as a `502` answer, with the compiler output, to every API call until you fix it.

> [!TIP]
> Debug builds compile the password hashing crates with optimisations (see the `[profile.dev.package.*]` sections in `Cargo.toml`), so logging in takes milliseconds rather than seconds during development. Keep those lines.
