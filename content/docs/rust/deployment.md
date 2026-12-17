---
title: Building & deploying
description: One release binary: build it, run it, run it under systemd, and its settings.
---

## Building and deploying

```bash
npm run build          # npx tylix build
npx tylix migrate
npx tylix start
```

`tylix build` compiles the pages, writes `.tylix/config.json` (what `tylix.config` sets, without secrets), then runs `cargo build --release`. The build script packs the compiled pages, that config, `resources/mail` and `public/` into the binary:

```text
server/target/release/my-app       one file: API + pages + public/ + mail views
```

(The name is your crate's name from `server/Cargo.toml`; with `CARGO_TARGET_DIR` set, it's under that folder.)

`tylix start` runs that binary with `NODE_ENV=production`. It's a single multi-threaded process, so there's no `--workers`.

With a React, Vue, Svelte or Angular frontend the binary carries the built frontend (`dist/client`) too. Server rendering needs Node 22 and `dist/server` next to it, for the render workers the binary starts; with `ssr: false` the binary is all you deploy. See [Server rendering on Rust and Go](/docs/frontends#on-rust-and-go-render-workers).

`npx tylix deploy:init docker` (or `fly`, `render`, `railway`, `pm2`) writes the files for a host. The Dockerfile's build stage has Rust and a C compiler for `tylix build`, and only the release binary goes into the image, next to Node (which runs migrations and the documents worker).

`npx tylix check` runs `cargo check` on `server/` along with the `.tyx` checks, so one command gates CI (`--no-backend` skips the Rust part).

### Running the binary yourself

You can also run the binary directly, without Node. It reads `.env` (and `.env.production` when `NODE_ENV` or `APP_ENV` is `production`) from its working directory, layered over the embedded config, so run it from a folder with your `.env`, and the SQLite file if you use SQLite.

```bash
cd /srv/my-app
NODE_ENV=production ./server/target/release/my-app                  # the web server on PORT
NODE_ENV=production ./server/target/release/my-app queue:work        # jobs (--poll <ms>, default 2000)
NODE_ENV=production ./server/target/release/my-app schedule:work     # scheduled tasks
NODE_ENV=production ./server/target/release/my-app channels:work     # channels on CHANNELS_PORT
NODE_ENV=production ./server/target/release/my-app db:seed --class DatabaseSeeder
```

`npx tylix queue:work`, `schedule:work`, `channels:work` and `db:seed` do the same: in production they run the release binary, and in development they build a debug one first.

> [!NOTE]
> Migrations need Node: run `npx tylix migrate` on the server, or from CI against the production `DATABASE_URL`, before starting a new binary.

### systemd

```ini title="/etc/systemd/system/my-app.service"
[Unit]
Description=my-app (Tylix, Rust)
After=network.target

[Service]
User=www-data
WorkingDirectory=/srv/my-app
Environment=NODE_ENV=production
Environment=PORT=3000
ExecStart=/srv/my-app/server/target/release/my-app
Restart=always
RestartSec=2
KillSignal=SIGTERM
TimeoutStopSec=30

[Install]
WantedBy=multi-user.target
```

Make one unit per worker the same way, with `ExecStart=... queue:work`, `... schedule:work` or `... channels:work`. The binary stops gracefully on `SIGINT` and `SIGTERM`.

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now my-app my-app-queue my-app-schedule
journalctl -u my-app -f
```

Behind nginx, a Rust app is configured exactly like a Node app: see [Deployment](/docs/js/deployment#nginx). It serves `/health` and `/ready` for load balancers, sets the security headers and honours `TRUST_PROXY`.

### Building for another machine

Build on the same OS and CPU architecture as the server (or in CI on a matching image), then copy the binary, `.env` and, for SQLite, the database file. `public/` and the pages are inside the binary. Uploads written at runtime (the starter's `POST /api/uploads`) go to `public/uploads` in the working directory, so keep that folder between releases.

## Settings

The binary reads the same settings as Node: defaults, then `.tylix/config.json` (from `tylix.config`, written by `tylix build`), then `.env` files, then the environment. Change `tylix.config` and run `tylix build` again; change `.env` and restart. `npx tylix doctor` shows every value and where it came from.
