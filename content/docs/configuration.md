---
title: Configuration
description: Settings live in .env and tylix.config. Every value is documented in the generated .env, and npx tylix doctor shows where each one came from.
---

Tylix reads settings from two places:

- **`.env`** for values that change per environment (ports, credentials, secrets).
- **`tylix.config.ts`** for how the app behaves (logging channels, queue defaults, plugins, PWA, export).

```bash
npx tylix doctor
```

`doctor` prints every setting along with its source: `.env`, `tylix.config`, or the built-in default.

## tylix.config

```ts title="tylix.config.ts"
import { defineConfig } from "@tylix/shared";

export default defineConfig({
  backend: "go",            // "node" (the default), "rust" or "go": where the API runs
  frontend: {
    driver: "react",        // "tylix" (.tyx pages, the default), "react", "vue", "svelte", "angular"
    ssr: true,              // server rendering (React, Vue, Svelte, Angular)
    protected: ["/dashboard/**"], // guests are redirected to /login?next=...
  },
  auth: {
    tokenExpiresInSeconds: 15 * 60,
    checkBreachedPasswords: false,
  },
  logging: {
    channels: {
      payments: { driver: "daily", path: "storage/logs/payments.log", level: "warning" },
    },
  },
  queue: { tries: 3, backoff: "exponential" },
  server: {
    csp: { mode: "enforce" }, // see Security
  },
  build: { budgetKb: 200 }, // warn about pages with more JavaScript than this
  navigation: "client",     // .tyx pages: links swap the page without a reload
  ssr: true,                // .tyx pages: send them rendered (see Server rendering)
  i18n: { default: "en", locales: ["en", "fr"] }, // app/lang (see Translations)
  plugins: [],
});
```

## Common environment variables

### App

| Variable | Default | |
| --- | --- | --- |
| `PORT` | `3000` | Port to listen on |
| `APP_ENV` | `production` | `local`, `staging` or `production` |
| `APP_URL` | | Public URL. Used for email links and redirects, and trusted for browser writes |
| `APP_DEBUG` | `false` | Shows error details in responses. Never turn it on in production |
| `AUTO_PORT` | `false` | Move to the next free port when `PORT` is taken |
| `TRUST_PROXY` | `false` | Only behind a reverse proxy you control |
| `MAX_BODY_BYTES` | `1048576` | Largest request body (bigger requests get a 413). [Uploads](/docs/uploads) have their own limits |
| `BODY_TIMEOUT_MS` | `60000` | Longest time a request body may take to arrive (then a 408) |
| `MAX_HEADER_BYTES` | `16384` | Largest request line and headers together (then a 431) |
| `KEEP_ALIVE_TIMEOUT_MS` | `65000` | Close a connection idle this long. Keep it above your proxy's |

### Database

| Variable | |
| --- | --- |
| `DATABASE_DRIVER` | `sqlite`, `postgres`, `mysql`, `mariadb`, `cockroach`, `mongodb` |
| `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_NAME` | Where the database is |
| `DATABASE_USER`, `DATABASE_PASSWORD` | Credentials |
| `DATABASE_URL`, `DATABASE_SSL=true` | Connect PostgreSQL or CockroachDB to a hosted cluster |
| `DATABASE_POOL_MAX` | The most connections each process opens |
| `DATABASE_REPLICA_HOSTS` | [Read replicas](/docs/js/database#read-replicas): `db2,db3:5433` |
| `DATABASE_QUERY_TIMEOUT_MS` | The database stops a statement that runs longer. Off by default |
| `DATABASE_PREPARE=false` | Go: no [prepared statements](/docs/go/database#prepared-statements) |
| `TYLIX_DB_READ_ONLY=1` | Start the server with a connection that [refuses writes](/docs/security#a-database-that-cant-be-changed) |
| `TINKER_DATABASE_URL` | The database [Tinker](/docs/tinker) opens instead |

### Security

| Variable | |
| --- | --- |
| `AUTH_SECRET` | 32+ random characters. `openssl rand -base64 48` |
| `TRUSTED_ORIGINS` | Extra origins allowed to send browser writes, comma separated |
| `CSP_MODE` | `off`, `report-only` or `enforce`. Empty: off in development, report-only in production |
| `CSP_STRICT` | `report` only reports the policy that blocks inline scripts, `off` doesn't send it |
| `CSP_POLICY` | A policy of your own, sent as it is |
| `CSP_TRUSTED_TYPES` | `true`: the browser refuses plain strings as markup |
| `CROSS_ORIGIN_RESOURCE_POLICY` | `same-origin` (the default), `same-site`, `cross-origin` or `off`: which sites may load your images and scripts |
| `HSTS_INCLUDE_SUBDOMAINS`, `HSTS_PRELOAD` | `true`: HTTPS only on every subdomain, and in browsers' built-in list |

[Security](/docs/security) explains each of them.

### Signing in

| Variable | |
| --- | --- |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | GitHub |
| `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, `OIDC_NAME`, `OIDC_TRUST_EMAIL` | [Any OpenID Connect provider](/docs/js/authentication#openid-connect) |
| `APPLE_CLIENT_ID`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` | [Apple](/docs/js/authentication#apple) |
| `PASSKEY_RP_ID` | The host name [passkeys](/docs/js/authentication#passkeys) belong to. Default: the one in `APP_URL` |

### Files

| Variable | Default | |
| --- | --- | --- |
| `STORAGE_DRIVER` | `local` | `local`, or `s3` for a bucket |
| `STORAGE_PATH`, `STORAGE_URL` | `public/uploads`, `/uploads` | Where uploaded files are kept and served |
| `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | | The bucket. See [File uploads](/docs/uploads#where-files-go) |

### Scaling and observability

| Variable | Default | |
| --- | --- | --- |
| `WORKERS` | `auto` | Processes `npx tylix start` runs, sharing the port |
| `STORE_DRIVER` | `database` | `database`, `redis` or `memory`: where cache, rate limits and channel messages live |
| `REDIS_URL` | | When `STORE_DRIVER=redis` |
| `LOG_LEVEL`, `LOG_FORMAT` | `info`, auto | `json` in production, `pretty` in development |
| `SLOW_REQUEST_MS` / `SLOW_QUERY_MS` | `1000` / `200` | Log a warning above these. `0` turns it off |
| `METRICS`, `METRICS_TOKEN` | `false` | [Prometheus](/docs/monitoring#metrics) at `/metrics` |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | | Send [traces](/docs/monitoring#traces) to this collector |
| `OTEL_SERVICE_NAME`, `OTEL_EXPORTER_OTLP_HEADERS`, `OTEL_TRACES_SAMPLER_ARG` | | The app's name in traces, headers for the collector, and which part of the requests |
| `QUEUE_CONCURRENCY` | `1` | Jobs one `queue:work` runs at the same time |
| `MAX_IN_FLIGHT` | `0` (no limit) | Requests answered at once, per process. Over it: 503 |
| `SHED_LOOP_DELAY_MS` | `1000` in production | Node: refuse requests while the event loop is this far behind. `0` turns it off |
| `SHUTDOWN_DELAY_MS` | `0` | Keep accepting requests this long after SIGTERM |
| `SHUTDOWN_TIMEOUT_MS` | `10000` | The most to wait for open requests when stopping |
| `CHANNELS_MAX_PAYLOAD` | `65536` | Largest message a browser may send on a [channel](/docs/js/channels) |

What these do is in [Performance & scaling](/docs/performance).

### Server rendering

For `.tyx` pages with `ssr: true` on any backend, and React, Vue, Svelte and Angular with `frontend.ssr: true` on Rust or Go. See [Server rendering](/docs/server-rendering) and [React, Vue, Svelte & Angular](/docs/frontends#on-rust-and-go-render-workers). Only `TYLIX_RENDER_TIMEOUT_MS` applies on Node; the others are for the workers of the Rust and Go backends.

| Variable | Default | |
| --- | --- | --- |
| `TYLIX_RENDER_WORKERS` | half the CPUs, at least 1 | Node render workers the binary starts |
| `TYLIX_RENDER_TIMEOUT_MS` | `2000` | Longest render before the page is sent plain, to render in the browser |
| `TYLIX_RENDER_MAX_RENDERS` | `10000` | Renders before a worker is recycled |
| `TYLIX_RENDER_MAX_RSS` | off | Memory before a worker is recycled: `512M`, `1G` |
| `TYLIX_NODE` | `node` on the `PATH` | The Node binary for render workers and the documents worker |
| `TYLIX_RENDER_ALLOW_READ` | | More files and folders pages may read while they render. See [The render sandbox](/docs/security#the-render-sandbox) |
| `TYLIX_RENDER_PERMISSIONS` | on | `off`: no sandbox |

### Mail

| Variable | |
| --- | --- |
| `MAIL_DRIVER` | `log`, `smtp`, `resend`, `sendgrid`, `postmark`, `mailgun`, `ses` |
| `MAIL_FROM` | Sender address |
| `MAIL_HOST`, `MAIL_PORT`, `MAIL_USER`, `MAIL_PASSWORD`, `MAIL_SECURE` | SMTP |
| `MAIL_API_KEY`, `MAIL_DOMAIN`, `MAIL_REGION` | API drivers |

> [!WARNING]
> Keep `.env` out of version control. The generated `.gitignore` already excludes it. Commit `.env.example` instead.
