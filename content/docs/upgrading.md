---
title: Upgrading
description: Moving an app to the newest Tylix 3, to 3.0 from 2.x, or to 2.x from 1.x. A few commands, and nothing you have to rewrite.
---

## From 3.2 to 3.3

```bash
npm install @tylix/cli@^3.3.2 @tylix/core@^3.3.2 @tylix/compiler@^3.3.2 @tylix/orm@^3.3.2 @tylix/auth@^3.3.2 @tylix/shared@^3.3.2
npx tylix check
npx tylix make:auth && npx tylix migrate   # in an app with authentication, for two-factor sign-in
npx tylix build
```

Upgrade every other `@tylix/*` package you use too. As before, `make:auth` writes the auth controller again: commit first, and put your own changes back. Without the new table, two-factor sign-in is off and everything else works.

> [!WARNING]
> **3.3.1 fixes security problems** in most packages, on Node, Rust and Go. Some need no sign-in. Upgrade also if you skip the rest of 3.3 for now. 3.3.2 fixes one more, in the login page of new apps, and in an existing app [you make that change yourself](#the-login-page-in-332). See [Security releases](/docs/security#security-releases).

What may need a change in 3.3:

- **Blocks that were never closed.** `<div>{{#if a}}…</div>` without its `{{/if}}` used to build. Now it is an error that points at the block. Add the missing tag right before the element's closing tag, and the page renders as it did.
- **Misspelt fields of props.** With `post: { title: string }` in `props`, `{{ post.titel }}` is now a type error. So is a prop that can be `null` outside the `{{#if}}` that checks it.
- **Pages that read files, on Rust and Go.** Page code now renders in a sandbox. If a page reads `content/` while it renders, set `TYLIX_RENDER_ALLOW_READ=content`. See [The render sandbox](/docs/security#the-render-sandbox).
- **"Remember me".** The checkbox on the `.tyx` login page did nothing. New apps send it. In yours, let `login` in `app/capabilities/Auth.tyx` take a third value, `remember`, send it to `/api/login`, and pass `this.remember` in `app/pages/Login.tyx`. See [Remember me](/docs/js/authentication#remember-me).
- **Angular forms.** Remove `[readonly]="!hydrated()"` from the starter's fields. Text typed before the page is ready is kept now.

What may need a change in 3.3.1:

- **A permission check that asks for nothing** stops the app at startup, such as `permissions.middleware({ roles: "admin" })`. The key is `role`. Before, it let every signed-in user in.
- **`trustProxy` in `@tylix/auth`**, if you set it yourself: `true` takes the last address in `X-Forwarded-For`. Behind several proxies of your own, give their number, `2` for Cloudflare in front of nginx. Apps on Tylix's own server use `TRUST_PROXY` and need nothing.
- **MongoDB.** `find()`, `update()`, `delete()` and `updateWhere()` compare with the value you pass. Instead of `{ $gt: 18 }`, write `where("age", ">", 18)`.
- **Excel files with very wide, almost empty rows** are refused. Raise `maxCells` for files you trust. It now counts the cells of `.csv` files too.

What may need a change in 3.3.2:

- **Times in MySQL, MariaDB, PostgreSQL and CockroachDB**, when the server isn't in UTC. Tylix always wrote UTC, but read it back in the server's time zone. Now both are UTC, and models, sessions and links in emails come out right. Rows your app wrote with SQL of its own and a `Date` as the parameter were saved in local time, so they will read shifted. A `DATE` column is midnight UTC: format it with `timeZone: "UTC"`. See [Dates and times](/docs/js/database#dates-and-times).
- **`useApi` in `.tyx` pages** renews the session when the answer is a 401, and sends the request again. If a 401 of your API means something else, pass [`refresh: false`](/docs/pages#calling-the-api).

In a Rust app, take the crates by version instead of from `main` in `server/Cargo.toml`, run `cargo update` in `server/` and deploy again. `npx tylix doctor` says which version belongs to your packages:

```toml title="server/Cargo.toml"
[dependencies]
tylix = { git = "https://github.com/tylixjs/tylix", tag = "v3.3.2" }

[build-dependencies]
tylix-pages = { git = "https://github.com/tylixjs/tylix", tag = "v3.3.2" }
```

In a Go app, run `go get go.tylix.dev@main` in `server/` and deploy again.

New and worth a look: [two-factor sign-in](/docs/js/authentication#two-factor), [file uploads](/docs/uploads), [tracing](/docs/monitoring#traces), [read replicas](/docs/js/database#read-replicas) and an [OpenAPI document](/docs/js/typed-api-client#openapi) of your API.

### The login page in 3.3.2

`/login?next=/some/page` goes on to that page after logging in. The check that it is a page of your own site missed one case, a path with a tab in it, so a prepared link could send someone to another site. The login page is a file of your app, so the upgrade can't change it. Angular apps need nothing: there the check is in `@tylix/angular`.

In a React, Vue or Svelte app, change `nextPath()` in `app/views/router.js` (or `router.ts`):

```js title="app/views/router.js" {2,3}
const value = Array.isArray(next) ? next[0] : next
const path = typeof value === 'string' ? value.replace(/[\t\r\n]/g, '') : ''
if (path.startsWith('/') && !path.startsWith('//') && !path.startsWith('/\\')) return path
return '/dashboard'
```

In a `.tyx` app made with 3.3.0 or 3.3.1, change one line in `app/pages/Login.tyx`. Older ones don't read `next`:

```tyx title="app/pages/Login.tyx"
const next = (query.get("next") ?? "").replace(/[\t\r\n]/g, "")
```

## From 3.1 to 3.2

```bash
npm install @tylix/cli@^3.2 @tylix/core@^3.2 @tylix/compiler@^3.2 @tylix/orm@^3.2 @tylix/auth@^3.2 @tylix/shared@^3.2
npx tylix make:auth && npx tylix migrate   # in an app with authentication
npx tylix build
```

Upgrade every other `@tylix/*` package you use too. `make:auth` writes the auth controller again: commit first, and put your own changes back. It adds the tables for [passkeys, sign-in links and activity](/docs/js/authentication#passkeys). Without them signing in works as before.

What may need a change:

- **Inline scripts.** With `CSP_MODE=enforce`, an inline `<script>` in a page's or component's template is now blocked. Move it to `app/head.html` or a file. With `report-only`, the production default, the browser console names each one. To keep the old policy for now, set `CSP_STRICT=report`. See [Security](/docs/security#content-security-policy).
- **Images shown on other sites.** Other sites and your own subdomains can no longer load your images and scripts. Allow them with `CROSS_ORIGIN_RESOURCE_POLICY=same-site` or `cross-origin`.
- **Scripts that run Tinker on production.** `npx tylix tinker --eval` needs `--production` there, and `--write --yes` as well to delete. See [Tinker](/docs/tinker#on-production).
- **`{{@html}}` warnings.** `npx tylix check` warns where the value is in neither `sanitizeHtml()` nor `trusted()`. Nothing fails.
- **PDFs and workbooks with images from your internal network.** Only public addresses load, unless you set `remote: { allowPrivate: true }`. `<img>` in a PDF's `html` no longer reads files unless you set `htmlFiles: true`.
- **Requests that take longer than 10 seconds when a Go or Rust server stops.** Go waited 30 seconds before, and Rust had no limit. Set `SHUTDOWN_TIMEOUT_MS`.
- **Rate limits in route rules** now count across workers and servers together, so `WORKERS=4` no longer allows four times the limit.
- **Prefetching.** With client navigation, links on screen are fetched before the click. `navigation: { mode: "client", prefetch: "hover" }` goes back to hovering only.

In a Rust app, run `cargo update` in `server/` and deploy again, even if you change nothing else: it fixes a request body that could stop the server. In a Go app, run `go get go.tylix.dev@main`.

## From 2.x to 3.0

3.0 makes the Tylix router the default for client navigation. Most apps upgrade without a change:

```bash
npm install @tylix/cli@^3 @tylix/core@^3 @tylix/orm@^3 @tylix/shared@^3
npx tylix router:compat
npx tylix routes:check --compare && npx tylix build
```

Upgrade every other `@tylix/*` package you use to `^3` too: they are released together. `router:compat` lists each page that behaves differently now, and each URL that changed. `routes:check --compare` matches every route with the old matcher and the new one and must report no difference. `build` rebuilds the page bundle, since a 2.x bundle is out of date.

### Client navigation uses the router engine

Only apps with `navigation: "client"` notice. With `"document"`, the default, every link still loads the page. On the [router engine](/docs/routing#the-router-engine):

- `navigateTo()` resolves to `{ status, url }`, and a newer navigation stops one in flight;
- focus moves to the new page after a page change, and the title is still announced;
- a page with a `permissions` block navigates in place after the server checks the visitor, instead of reloading;
- with `ssr: true`, a page's data comes with the navigation from `/_tylix/nav`;
- hovering a link doesn't prefetch with Save-Data on or on 2G, and at most 20 pages are kept.

To upgrade now and check those pages later, keep the 2.x engine for a while. It is kept through 3.x:

```ts title="tylix.config.ts"
export default defineConfig({
  navigation: { mode: "client", engine: "classic" },
});
```

### Route groups

A page folder whose name starts with `_` is now a [route group](/docs/routing#route-groups): it adds nothing to the URL, so `app/pages/_marketing/Pricing.tyx` is `/pricing`, not `/_marketing/pricing`. Rename the folder, or send the old URLs on with [`router.redirects`](/docs/routing#redirects).

### Plugin routes

A plugin's `routes()` can no longer add a route that could answer for a guarded app route or page, or for Tylix's own paths (`/_tylix`, `/health`, `/api/auth/...`). Such a route is skipped with a warning, and `npx tylix routes:check` reports it.

### React, Vue, Svelte and Angular, Rust and Go

Hosted frontends keep their framework's router until you [move them to the Tylix router](#moving-to-the-tylix-router). Rust and Go servers read 2.x and 3.0 page bundles alike, so a fleet can upgrade one server at a time.

## From 1.x to 2.x

```bash
npm install @tylix/cli@^2 @tylix/core@^2 @tylix/orm@^2 @tylix/shared@^2
npx tylix make:queue-retries && npx tylix migrate
```

Upgrade any other `@tylix/*` package you use to `^2` as well. The second line runs once: it adds the `available_at` column that job delays need.

### `app/frontend` is now `app/views`

This applies to React, Vue, Svelte and Angular apps. Nothing has to move: when only `app/frontend` exists, every command uses it. To rename it, also change `app/frontend` in your `package.json` scripts and your Tailwind `content` globs.

### Logs also go to files

The default `stack` channel writes to the console **and** to `storage/logs/tylix-<date>.log`. Add `storage/logs/*.log` to `.gitignore`, or set `LOG_STACK=console` where files aren't wanted (containers, read-only disks).

### Jobs

Jobs keep running once each, as before, unless a job or `queue` in `tylix.config` sets `tries`. Until the `available_at` migration runs, retries happen immediately and `dispatch(..., { delay })` throws.

### Migrations

Migrations you already have run unchanged, and columns are still nullable unless you say `notNullable()`. The `migrations` table gets a `batch` column the first time `npx tylix migrate` runs.

### Typed API client

`npx tylix dev` now writes a typed client (`app/views/api.generated.ts`, or `app/types/api.d.ts` for native pages). Set `typedRoutes: false` in `tylix.config` to turn that off.

### create-tylix

There is no Blank template any more: `--template blank` creates the Starter App. Since 2.1 every app includes authentication and a database, so `--auth no` and `--database none` no longer apply.

## Moving to the Tylix router

Tylix 3.0 apps made with `npm create tylix` route with the Tylix router. Older React, Vue, Svelte and Angular apps keep their framework's router until you switch. `npx tylix router:compat` shows what would change, and `npx tylix upgrade --write` moves the routes to folder pages. See [the CLI](/docs/cli#moving-to-the-tylix-router), and the guides for [React Router](/docs/coming-from-react-router) and [Next.js](/docs/coming-from-nextjs).
