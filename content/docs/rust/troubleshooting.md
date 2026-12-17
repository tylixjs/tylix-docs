---
title: Troubleshooting
description: What the Rust backend does not do yet, and fixes for common problems.
---

## Not supported yet

- MongoDB.
- Permission rules written in JavaScript (`app/permissions`): write them with `App::permission_rule`.
- Model observers: they only run for writes made by Node code.
- Publishing the crates on crates.io: the scaffold depends on them through Git.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| `cargo: command not found` | Install Rust with rustup, then open a new terminal (or `source ~/.cargo/env`) |
| `linker 'cc' not found` | Install a C toolchain: `build-essential`, `gcc` or Xcode command line tools |
| The first `npm run dev` seems stuck | Cargo is compiling the dependencies, which takes a few minutes once. Watch the terminal |
| `failed to fetch` / Git errors on the first build | The crates come from GitHub: check network access to `github.com` |
| ``the trait `TsType` is not implemented`` / "has no TypeScript type" | Add `#[derive(Api)]` to the type, or register the route with `r.untyped()` |
| The binary stops at startup right after a change to `routes/` | Two routes may share a method and path. Rename one; the startup error names the route |
| `server/target/release/... doesn't exist yet. Run "tylix build" first.` | `tylix start` and production workers need a release build |
| Logging in takes seconds in development | The `[profile.dev.package.*]` lines in `Cargo.toml` were removed. Put them back |
| `roles and permissions aren't set up` | Run `npx tylix make:permissions` and migrate |
| `make:controller writes Node code, which this app doesn't run` | Use the Rust generator named in the message |
| API calls answer `502` in development | The crate doesn't compile. The error is in the terminal and on every page |
