---
title: Upgrading
description: Moving an app to Tylix 3.0 from 2.x, or to 2.x from 1.x. A few commands, and nothing you have to rewrite.
---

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
