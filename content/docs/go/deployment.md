---
title: Building & deploying
description: One release binary: build it, run it and its settings.
---

## Building and deploying

```bash
npm run build          # npx tylix build
npx tylix migrate
npx tylix start
```

`tylix build` compiles the pages, packs them with `public/`, `resources/mail` and `.tylix/config.json` (what `tylix.config` sets, without secrets), then runs `go build -trimpath` with `CGO_ENABLED=0`:

```text
server/bin/release/my-app       one static file: API + pages + public/ + mail views
```

`tylix start` runs it with `NODE_ENV=production`. You can also run it yourself, from a folder with your `.env` (and the SQLite file, if you use SQLite):

```bash
NODE_ENV=production ./server/bin/release/my-app                  # the web server on PORT
NODE_ENV=production ./server/bin/release/my-app queue:work        # jobs (--poll <ms>, default 2000)
NODE_ENV=production ./server/bin/release/my-app schedule:work     # scheduled tasks
NODE_ENV=production ./server/bin/release/my-app channels:work     # channels on CHANNELS_PORT
NODE_ENV=production ./server/bin/release/my-app db:seed --class DatabaseSeeder
```

The binary stops gracefully on `SIGINT` and `SIGTERM`, serves `/health` and `/ready`, sets the security headers and honours `TRUST_PROXY`, so systemd units and nginx are set up as for the [Rust backend](/docs/rust/deployment#systemd) and [Node](/docs/js/deployment#nginx).

> [!NOTE]
> Migrations need Node: run `npx tylix migrate` before starting a new binary. So do PDF and Excel documents, which render in a Node worker.

With a React, Vue, Svelte or Angular frontend the binary carries the built frontend too. Server rendering needs Node 22 and `dist/server` next to it, for the render workers the binary starts; with `ssr: false` the binary is all you deploy. See [Server rendering on Rust and Go](/docs/frontends#on-rust-and-go-render-workers).

`npx tylix deploy:init docker` (or `fly`, `render`, `railway`, `pm2`) writes the files for a host. For a Go app the Dockerfile adds Go to the build stage; the image runs `tylix migrate` and `tylix start`, as for Node, and Render and Railway build from it. To build for another machine, set `GOOS` and `GOARCH`: the binary has no other dependencies.

## Settings

The binary reads the same settings as Node: defaults, then `.tylix/config.json` (from `tylix.config`, written by `tylix build`), then `.env` files, then the environment. `npx tylix doctor` shows every value and where it came from.
