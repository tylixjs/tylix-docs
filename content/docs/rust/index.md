---
title: Tylix Rust
description: Write your app's API, auth, jobs, seeders, scheduled tasks and channels in Rust, with .tyx, React, Vue, Svelte or Angular pages, migrations and the Tylix CLI. One release binary serves the API and the pages.
---

With `backend: "rust"`, your app's server code is a Rust crate built on the `tylix` crate. Everything else stays the same: the pages (`.tyx`, or React, Vue, Svelte or Angular), the database and its migrations, `.env`, and the CLI (`npx tylix dev`, `build`, `start`, `migrate`, `test`, `tinker`). In production, one binary serves the API and the pages.

```stack
tylix rust | .tyx pages on Rust
tylix react rust | React on Rust
tylix vue rust | Vue on Rust
tylix svelte rust | Svelte on Rust
tylix angular rust | Angular on Rust
```

```rust title="server/src/routes/mod.rs"
use tylix::prelude::*;

#[derive(Serialize, Api)]
pub struct Hello {
    message: String,
}

async fn hello() -> Json<Hello> {
    Json(Hello { message: "Hello from Rust".into() })
}

pub fn all(r: &mut Router) {
    r.get("/api/hello", hello);
}
```

```tyx title="app/pages/Home.tyx"
page Home

state
  message: ""

onMount
  async {
    const result = await useApi("/api/hello")
    this.message = result.data.message
  }

template
  <h1>{{ message }}</h1>
```

The page doesn't know or care which backend answered. The route's Rust types become TypeScript types in `app/types/api.d.ts`, so the typed client knows `result.data.message` is a string.

## When to choose Rust

| | Node backend | Rust backend |
| --- | --- | --- |
| API code | TypeScript or JavaScript in `app/` | Rust in `server/` |
| Pages | `.tyx`, React, Vue, Svelte, Angular | The same: `.tyx`, React, Vue, Svelte, Angular (since 2.5.0) |
| Databases | SQLite, PostgreSQL, MySQL, MariaDB, CockroachDB, MongoDB | The same without MongoDB |
| Production | `npx tylix start --workers auto` (one process per core) | One multi-threaded binary with the pages inside |
| Migrations | TypeScript / JavaScript | TypeScript / JavaScript: `npx tylix migrate` runs them for both |
| First build | Seconds | A few minutes (Cargo compiles the dependencies once), then seconds |

Choose Rust when you want lower memory use and latency under load, a single file to deploy, or you simply prefer writing your server in Rust. Both backends answer the same way: the same auth tokens and cookies, the same `422 { errors }` validation answers, the same queue table and the same channel protocol. A user logged in through one can be served by the other.

## Requirements

- Node.js 22.13 or newer (the CLI, the page compiler and migrations run on Node).
- Rust 1.88 or newer. Install it with [rustup](https://rustup.rs):

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
rustc --version
```

- A C toolchain for linking:

```bash
sudo apt install build-essential     # Debian, Ubuntu
sudo dnf install gcc                 # Fedora
xcode-select --install               # macOS
```

`npx tylix doctor` checks for Cargo and tells you what's missing.

## Create a Rust app

```bash
npm create tylix@latest my-app -- --backend rust
```

Or run `npm create tylix@latest` and pick **Rust** when asked for the backend. The Rust backend works with every frontend and every database except MongoDB (the installer stops with a message if you pick MongoDB):

```bash
npm create tylix@latest my-app -- --backend rust --frontend vue     # or react, svelte, angular
```

![The Vue starter on the Rust backend, with Tylix, Vue and Rust in its "Built with" row.](/img/docs/starter-vue-rust.webp "Vue on Rust. The API is in server/, the pages in app/views.")

For React, Vue, Svelte and Angular on Rust (server rendering included), see [React, Vue, Svelte & Angular](/docs/frontends).

```bash
cd my-app
npm run dev
```

The first `npm run dev` builds the crate with Cargo, which takes a few minutes. Later builds only compile your own code.

> [!NOTE]
> The `tylix` crates aren't on crates.io yet. The generated `Cargo.toml` takes them from the Tylix GitHub repository, so the first build needs network access to GitHub.
