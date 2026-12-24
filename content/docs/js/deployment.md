---
title: Deployment
description: Build, migrate and start. Run your own server with nginx, TLS and systemd, or let adapters generate the files for Docker, Fly, Render, Railway, PM2 and static hosts.
---

## Running in production

```bash
npm run build
npx tylix migrate
npx tylix start --workers auto
```

- One process per CPU core, sharing the port. A worker that crashes is replaced.
- `STORE_DRIVER=database` (the default) or `redis` shares the cache, rate limits and channel messages between workers and servers.
- On SIGTERM, `/ready` answers `503` while open requests finish, for up to 10 seconds. See [Restarts nobody notices](/docs/performance#restarts-nobody-notices).
- `/health` and `/ready` for load balancers, and `/metrics` for Prometheus with `METRICS=true`.
- JSON logs carrying each request's `X-Request-Id`, and warnings for slow requests and slow queries.

Every setting is documented in the generated `.env`, and `npx tylix doctor` shows each value and where it came from.

> [!WARNING]
> Set `AUTH_SECRET` to 32+ random characters, keep `APP_DEBUG=false`, and set `APP_URL` to your public URL. Turn on `TRUST_PROXY` only behind a proxy you control. [Security](/docs/security#before-you-go-live) has the full list.

## On your own server

This section sets up a Linux server (Ubuntu or Debian; other distributions differ only in package names) with nginx in front, TLS from Let's Encrypt, and systemd keeping every process running. The app lives in `/srv/my-app` and its domain is `example.com`: replace both.

```text
                    ┌──────────────── nginx ────────────────┐
 https://example.com:443  ──────────▶  127.0.0.1:3000   npx tylix start --workers auto
 wss://example.com:6001   ──────────▶  127.0.0.1:6002   npx tylix channels:work   (if you use channels)
                    └───────────────────────────────────────┘
                                        npx tylix queue:work      (if you use jobs)
                                        npx tylix schedule:work   (if you use scheduled tasks)
```

### Install and build

```bash
sudo apt install nginx certbot python3-certbot-nginx
cd /srv/my-app
npm ci
npm run build
npx tylix migrate
```

### Production `.env`

```dotenv title="/srv/my-app/.env.production"
NODE_ENV=production
APP_URL=https://example.com
APP_DEBUG=false
AUTH_SECRET=...32+ random characters...
PORT=3000
TRUST_PROXY=true
CHANNELS_PORT=6001
MAX_BODY_BYTES=1048576
```

`TRUST_PROXY=true` makes the app believe nginx's `X-Forwarded-For` and `X-Forwarded-Proto`, so it sees the visitor's IP (for rate limits and logs) and knows the request was `https` (for secure cookies). Set it only when nginx is the only way in: keep port 3000 closed to the outside.

Generate a secret with `openssl rand -base64 48`.

### nginx

```nginx title="/etc/nginx/sites-available/example.com"
# The app, with a few idle connections kept open between nginx and Node.
upstream tylix_app {
    server 127.0.0.1:3000;
    keepalive 32;
}

# Upgrade only when the client asks for a WebSocket.
map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
}

# http:// → https://
server {
    listen 80;
    listen [::]:80;
    server_name example.com www.example.com;
    return 301 https://example.com$request_uri;
}

# www → bare domain
server {
    listen 443 ssl;
    listen [::]:443 ssl;
    http2 on;
    server_name www.example.com;
    ssl_certificate     /etc/letsencrypt/live/example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/example.com/privkey.pem;
    return 301 https://example.com$request_uri;
}

# The app
server {
    listen 443 ssl;
    listen [::]:443 ssl;
    http2 on;
    server_name example.com;

    ssl_certificate     /etc/letsencrypt/live/example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/example.com/privkey.pem;

    # Above MAX_BODY_BYTES and the largest upload a route takes, so the app
    # answers 413 itself.
    client_max_body_size 5m;

    location / {
        proxy_pass http://tylix_app;
        proxy_http_version 1.1;
        proxy_set_header Connection "";               # reuse upstream connections
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-Host $host;
        proxy_read_timeout 60s;
    }

}

# Channels: wss://example.com:6001/<channel> → the channel server on 6002.
# Leave this block out if the app has no app/channels file.
server {
    listen 6001 ssl;
    listen [::]:6001 ssl;
    server_name example.com;

    ssl_certificate     /etc/letsencrypt/live/example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/example.com/privkey.pem;

    location / {
        proxy_pass http://127.0.0.1:6002;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 3600s;                     # keep quiet sockets open
        proxy_send_timeout 3600s;
    }
}
```

> [!NOTE]
> `http2 on;` needs nginx 1.25.1 or newer. On older versions, remove that line and write `listen 443 ssl http2;` instead.

The app keeps idle connections open for 65 seconds (`KEEP_ALIVE_TIMEOUT_MS`), longer than nginx's 60, so nginx always closes them first and never reuses one the app has just closed. If you change one, keep the app's value the larger.

Get the certificate, enable the site and reload:

```bash
# The first time, before the ssl lines can work: let certbot get the certificate
sudo certbot certonly --nginx -d example.com -d www.example.com

sudo ln -s /etc/nginx/sites-available/example.com /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

Certbot renews the certificate on its own. Open the firewall for the public ports only:

```bash
sudo ufw allow 'Nginx Full'     # 80 and 443
sudo ufw allow 6001/tcp         # channels, if you use them
# 3000 and 6002 stay closed
```

Why the channel server needs its own port, and how `CHANNELS_PORT` differs between the two processes, is explained in [Channels](/docs/js/channels#behind-nginx-tls).

### Running the processes with systemd

One unit per process. They all run from the app folder, as an unprivileged user, and restart when they stop. Find Node's path with `which node`.

```ini title="/etc/systemd/system/my-app.service"
[Unit]
Description=my-app web
After=network.target

[Service]
User=www-data
WorkingDirectory=/srv/my-app
Environment=NODE_ENV=production
ExecStart=/usr/bin/node node_modules/@tylix/cli/src/index.js start --workers auto
Restart=always
RestartSec=2
TimeoutStopSec=30

[Install]
WantedBy=multi-user.target
```

```ini title="/etc/systemd/system/my-app-channels.service"
[Unit]
Description=my-app channels
After=network.target

[Service]
User=www-data
WorkingDirectory=/srv/my-app
Environment=NODE_ENV=production
# The private port nginx forwards to. The web process keeps 6001 from .env.
Environment=CHANNELS_PORT=6002
ExecStart=/usr/bin/node node_modules/@tylix/cli/src/index.js channels:work
Restart=always
RestartSec=2

[Install]
WantedBy=multi-user.target
```

```ini title="/etc/systemd/system/my-app-queue.service"
[Unit]
Description=my-app queue worker
After=network.target

[Service]
User=www-data
WorkingDirectory=/srv/my-app
Environment=NODE_ENV=production
ExecStart=/usr/bin/node node_modules/@tylix/cli/src/index.js queue:work
Restart=always
RestartSec=2
# Give a running job time to finish: queue:work stops gracefully on SIGTERM.
TimeoutStopSec=90

[Install]
WantedBy=multi-user.target
```

```ini title="/etc/systemd/system/my-app-schedule.service"
[Unit]
Description=my-app scheduler
After=network.target

[Service]
User=www-data
WorkingDirectory=/srv/my-app
Environment=NODE_ENV=production
ExecStart=/usr/bin/node node_modules/@tylix/cli/src/index.js schedule:work
Restart=always
RestartSec=2

[Install]
WantedBy=multi-user.target
```

Run only one scheduler, or every task runs once per scheduler. Queue workers and channel servers can run on several machines.

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now my-app my-app-channels my-app-queue my-app-schedule
systemctl status my-app
journalctl -u my-app -f          # follow the logs (also in storage/logs)
```

The user in `User=` must be able to write `storage/` (logs) and, with SQLite, the database file and its folder: `sudo chown -R www-data: /srv/my-app/storage`.

### Releasing a new version

```bash
cd /srv/my-app
git pull
npm ci
npm run build
npx tylix migrate
sudo systemctl restart my-app my-app-channels my-app-queue my-app-schedule
```

To show visitors a "Down for maintenance" page while the database changes, wrap the migration in `npx tylix off` and `npx tylix on`. See [Maintenance mode](/docs/maintenance#a-release-with-maintenance-mode).

### Checking it

```bash
curl -I https://example.com                 # 200, with security headers
curl https://example.com/health             # the process is up
curl https://example.com/ready              # every readiness check passes (503 if not)
npx tylix doctor                            # every setting and where it came from
```

| Symptom | Fix |
| --- | --- |
| `502 Bad Gateway` | The app isn't running on port 3000: `systemctl status my-app` and `journalctl -u my-app -n 50` |
| Logged out on every page, or login doesn't stick | `TRUST_PROXY` isn't `true`, so the app doesn't know the request was `https`, or `APP_URL` doesn't match the address in the browser |
| Every visitor has the same IP in the logs and rate limits | `TRUST_PROXY=true` is missing, or nginx doesn't send `X-Forwarded-For` |
| `413 Request Entity Too Large` from nginx (an HTML page, not JSON) | Raise `client_max_body_size` above `MAX_BODY_BYTES`, and above the largest [upload](/docs/uploads) your routes take |
| Writes from the browser answer `403` | The page's origin isn't `APP_URL`. Fix `APP_URL`, or add the other origin to `TRUSTED_ORIGINS` |
| Another site or subdomain can't show your images | Set `CROSS_ORIGIN_RESOURCE_POLICY` to `same-site` or `cross-origin` ([Security](/docs/security#response-headers)) |
| Channels connect on the server but not from browsers | See the troubleshooting table in [Channels](/docs/js/channels#troubleshooting) |

## Rust and Go apps

An app with `backend: "rust"` or `backend: "go"` builds to a single binary that serves the API and the pages. nginx is configured the same way; the systemd units run the binary instead of Node. See [Rust backend](/docs/rust/deployment#building-and-deploying) and [Go backend](/docs/go/deployment#building-and-deploying).

| Backend | Release binary | Built by `tylix build` with |
| --- | --- | --- |
| ![Rust](logo:rust) Rust | `server/target/release/<crate>` | `cargo build --release` |
| ![Go](logo:go) Go | `server/bin/release/<module>` | `go build -trimpath`, `CGO_ENABLED=0` |

Node is still needed on the server for `npx tylix migrate` and for PDF and Excel documents. With a React, Vue, Svelte or Angular frontend and server rendering on, it is also where the render workers run:

| Frontend | What goes on the server |
| --- | --- |
| `.tyx` pages | The binary (the pages are inside it) |
| React, Vue, Svelte, Angular with `ssr: false` | The binary (`dist/client` is inside it) |
| React, Vue, Svelte, Angular with `ssr: true` | The binary, `dist/server`, Node 22 or newer. `npm start` (`tylix start`) runs the binary and points it at Node |

A systemd unit for an app with server rendering runs `npm start` from the app's folder, so the binary finds Node and the render workers:

```ini title="/etc/systemd/system/my-app.service"
[Unit]
Description=my-app
After=network.target

[Service]
User=myapp
WorkingDirectory=/srv/my-app
Environment=NODE_ENV=production
ExecStart=/usr/bin/npm start
Restart=always
KillSignal=SIGTERM

[Install]
WantedBy=multi-user.target
```

Check it after a deploy: `/ready` answers `"status": "degraded"` while no render worker is up (pages still work, client-rendered), and `npx tylix doctor` says why. See [Server rendering on Rust and Go](/docs/frontends#on-rust-and-go-render-workers).

## Deployment adapters

```bash
npx tylix deploy:init              # list the adapters
npx tylix deploy:init fly          # Dockerfile + fly.toml (web and queue processes)
```

| Kind | Adapters | Runs |
| --- | --- | --- |
| Server | `docker`, `fly`, `render`, `railway`, `pm2` | `npx tylix start` |
| Static | `netlify`, `vercel`, `github-pages`, `cloudflare-pages` | publishes `npx tylix export` |

Existing files are kept unless you pass `--force`. Plugins can add adapters.

## Static sites

```bash
npx tylix build && npx tylix export     # → dist/static
```

`npx tylix export` runs the production app on a private port and renders `/`, every page without parameters, and every page linked from them. It then writes the HTML, the scripts, styles and images they use, `public/`, and a `404.html`.

Pages with parameters go in `export.paths`:

```ts title="tylix.config.ts"
export: {
  paths: async () => (await Post.all()).map((post) => `/posts/${post.id}`),
  exclude: ["/dashboard"],
}
```

> [!NOTE]
> API routes aren't exported, so a page that loads data in the browser still needs the backend.
