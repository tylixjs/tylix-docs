---
title: React, Vue, Svelte & Angular
description: Use React, Vue, Svelte or Angular for your pages, on the Node, Rust or Go backend. Server rendering, sessions, protected pages, error pages and the typed API client work the same on every backend.
---

Tylix pages don't have to be `.tyx`. Pick **React, Vue, Svelte or Angular** and Tylix runs it for you: Vite in development, a production build, the signed-in session on first paint, pages only members can open, your own error pages and server rendering. Since 2.5.0 all of that works on every backend, not only Node.

```stack
tylix react node | React on Node
tylix vue rust | Vue on Rust
tylix svelte go | Svelte on Go
tylix angular go | Angular on Go
```

Your frontend's code is the same whichever backend you pick. Moving an app from Node to Go changes `server/`, never `app/views/`.

![The React starter on the Go backend. The "Built with" row under the title shows Tylix, React and Go.](/img/docs/starter-react-go.webp "The React starter on Go. The row under the title says what the app is built with.")

## Every frontend on every backend

| | ![Node.js](logo:node) Node | ![Rust](logo:rust) Rust | ![Go](logo:go) Go |
|---|---|---|---|
| ![Tylix](logo:tylix) `.tyx` pages | yes | yes | yes |
| ![React](logo:react) React | yes | yes (2.5.0) | yes (2.5.0) |
| ![Vue](logo:vue) Vue | yes | yes (2.5.0) | yes (2.5.0) |
| ![Svelte](logo:svelte) Svelte | yes | yes (2.5.0) | yes (2.5.0) |
| ![Angular](logo:angular) Angular | yes | yes (2.5.0) | yes (2.5.0) |

Each cell is checked by the same tests: `contract/frontend` sends every page request to Node, Rust and Go and compares status, headers and HTML byte for byte, with and without server rendering. `e2e/frontends.mjs` builds a starter app for each frontend on each backend and drives it in development and production.

## Create an app

```bash
npm create tylix@latest
```

The installer asks for the frontend, then the backend, whatever frontend you chose. Or say both up front:

```bash
npx create-tylix my-app --frontend react --backend go
npx create-tylix my-app --frontend vue --backend rust
npx create-tylix my-app --frontend svelte          # Node backend
npx create-tylix my-app --frontend angular --backend go
```

| Option | Values |
|---|---|
| `--frontend` | `tylix` (the default), `react`, `vue`, `svelte`, `angular` |
| `--backend` | `node` (the default), `rust`, `go` |
| `--language` | `ts`, `js` (Angular is always TypeScript) |
| `--database` | `sqlite`, `postgres`, `mysql`, `mariadb`, `cockroach`; `mongodb` on Node only |

The starter is a working app: a home page, sign-up and sign-in, password reset, a dashboard only members can open, posts with image uploads and the development mail log. Its home page shows what it is built with:

![Starter home pages side by side: Vue on Rust, Svelte on Go and Angular on Go, each with its own logos.](/img/docs/starter-gallery.webp "Vue on Rust, Svelte on Go and Angular on Go. The logos follow the frontend and the backend you picked.")

The logos are in `public/logos/`, and the row is plain markup in the home page (look for `tylix:stack`), so you can change or remove it.

## What goes where

```text
my-app/
├── app/views/                  the frontend (React here)
│   ├── main.tsx                starts the app in the browser (hydrates when SSR is on)
│   ├── entry-server.tsx        server rendering: render({ url, session, load, error })
│   ├── router.ts               the router: the pages, and who may see them
│   ├── App.tsx                 what wraps every page (providers)
│   ├── pages/                  every file is a page; its path is its URL
│   │   ├── _layout.tsx         wraps the pages (navbar, footer)
│   │   ├── Index.tsx           /
│   │   ├── posts/[id].tsx      /posts/:id
│   │   ├── _not-found.tsx      a URL no page has
│   │   └── errors/             404, 4xx, 5xx: shown for error statuses
│   ├── components/             PageLoading, ErrorPage, ...
│   ├── providers/              data for the pages (useApi), shared through context
│   ├── services/               the API URLs and calls
│   └── api.generated.ts        the typed API client (Rust and Go backends)
├── server/                     the API: Rust (Cargo.toml) or Go (go.mod); absent on Node
├── app/routes, app/controllers the API on Node
├── database/migrations/        the schema, for every backend
├── public/                     static files, served as they are (logos/ included)
├── index.html                  the page shell, with <!--ssr-outlet-->
└── tylix.config.ts
```

The frontend block of `tylix.config.ts`:

```ts title="tylix.config.ts"
export default defineConfig({
  backend: "go",                // or "rust"; leave it out for Node
  frontend: {
    driver: "react",            // "vue", "svelte", "angular" (or "tylix" for .tyx pages)
    // Pages arrive as HTML with their data, then hydrate.
    ssr: true,
    // Pages are the files in app/views/pages (below).
    router: "tylix",
    // More paths guests are sent away from, besides pages with meta auth.
    // "/x/**" means /x and everything below it.
    protected: [],
  },
  router: {
    // A URL no page has answers with status 404.
    strictNotFound: true,
  },
});
```

## Pages and routing

New apps route with the Tylix router, by the same rules as `.tyx` pages: every file in `app/views/pages` is a page, and its path is its URL. `pages/Index.tsx` is `/`, `pages/forgot-password.tsx` is `/forgot-password`, `pages/posts/[id].tsx` is `/posts/:id`. URLs are lowercase, so name pages in kebab-case (`Index` is the one capitalized name: it is the folder's own page). `_layout` wraps the pages, `_not-found` shows for a URL no page has, and `errors/` and `components/` folders hold no pages.

```sh
npx tylix make:page admin/UserSettings --auth   # app/views/pages/admin/user-settings.tsx → /admin/user-settings
npx tylix routes                                # every page and API route, in match order
```

A page exports its component as `default`, and can export plain data next to it:

```tsx title="app/views/pages/Dashboard.tsx"
// auth: true → guests are sent to /login?next=/dashboard, by the server before any HTML is sent
export const meta = { auth: true };

export default function Dashboard() { /* ... */ }
```

`guest: true` is for login and register: a visitor who is already signed in goes on to `?next=` or the dashboard. A page can also export `needs`, the API URLs to load before it shows (`useRouteData()` reads them).

Each framework has the same router under its own names:

| | React | Vue | Svelte | Angular |
|---|---|---|---|---|
| From | `@tylix/router/react` | `@tylix/router/vue` | `@tylix/router/svelte` | `@tylix/router/angular` |
| Links | `<Link>`, `<NavLink>` | `<RouterLink>` | `<a href>` | `<a href>` |
| The URL | `useParams()`, `useSearch()`, `useLocation()` | `useRoute()`, `useParams()`, `useSearch()` | stores: `useParams()`, `useSearch()`, `useLocation()` | signals: `injectParams()`, `injectSearch()`, `injectLocation()` |
| Navigate | `useNavigate()` | `useRouter().navigate()` | `useRouter().navigate()` | `injectRouter().navigate()` |
| Leave guard | `useBlocker(dirty)` | `useBlocker(dirty)` | `useBlocker(() => dirty)` | `injectBlocker(this.dirty)` |

Links prefetch on hover, Back restores the scroll position, and focus moves to the new page. A page whose code is gone after a deploy reloads the app instead of breaking.

### Layouts and groups

The nearest `_layout` wraps a page. A layout that exports `meta = { nested: true }` renders inside the layout above it instead of replacing it, so `pages/dashboard/_layout.tsx` can sit inside `pages/_layout.tsx`. A folder named `_name` groups pages without adding to their URLs: `pages/_marketing/pricing.tsx` is `/pricing`, and `pages/_marketing/_layout.tsx` wraps only the group.

Each layout renders the next level where its children go:

| | Where the next level goes |
|---|---|
| React | `<Outlet />` in the app and in each layout |
| Vue | `<RouterView />` in the app and in each layout |
| Svelte | `{@render children()}` in each layout, with the app rendering `$view.layouts` (below) |
| Angular | `outlet = injectOutlet()` and `<ng-container *ngComponentOutlet="outlet.component(); injector: outlet.injector" />` in the app and in each layout |

```svelte title="app/views/App.svelte"
{#snippet nest(i)}
  {#if i < $view.layouts.length}
    {@const Layout = $view.layouts[i]}
    <Layout>{@render nest(i + 1)}</Layout>
  {:else if $view.page}
    {@const Page = $view.page}
    <Page />
  {/if}
{/snippet}
{@render nest(0)}
```

The router state's `layouts` lists them outermost first, and `matches` holds each layout's file and `meta`, then the page's. Angular apps use this router in place of `@angular/router`. They import the Tylix helpers from `@tylix/angular/core`, which doesn't need `@angular/router`.

### Search params

A page can say what its query string holds, and gets typed values with defaults:

```tsx title="app/views/pages/posts/Index.tsx"
export const search = {
  page: { type: 'integer', default: 1, min: 1 },
  status: ['active', 'draft'],
  tags: 'string[]',
};

export default function Posts() {
  const [search, setSearch] = useSearch<'posts.index'>(); // { page: number; status?: 'active' | 'draft'; tags: string[] }
  // ...
  setSearch({ page: search.page + 1 });
}
```

A rule is a type name (`string`, `integer`, `number`, `boolean`, each with `[]` for a list), a list of allowed strings, or `{ type, default, min, max, minLength, maxLength, oneOf }`. A value that breaks its rule (`?page=0`) gets the default instead, with the [validation message](/docs/js/validation) in the router state's `searchErrors`. `setSearch()` leaves defaults out of the URL. Keys without a rule stay strings.

### Typed routes

`app/views/router.generated.ts` (`.d.ts` in a JavaScript app) lists your pages as types. `tylix dev` keeps it up to date, and `tylix build` and `tylix routes:types` write it too. Your editor and `tsc` then check every link:

```tsx
router.href('posts.$id', { id: 7 });    // '/posts/7'
router.href('posts.$id');               // error: needs { id }
<Link to="post.index">Posts</Link>      // error: no page "post.index"
navigate(nextPath(search.next));        // fine: a string only known at run time
```

Commit the file. `tylix routes:types --check` fails in CI when it is out of date, and `tylix check` reports unknown route IDs, missing params and bad search values in JavaScript, `.vue` and `.svelte` files as well.

`router.redirects` (see [Routing](/docs/routing#redirects)) works for these apps too, on every backend.

Apps made before this keep their own router (React Router, vue-router, `@angular/router`, Svelte's built-in one): without `router: "tylix"`, nothing changes.

## Loading data

Every framework gets the same three things from its Tylix package (`@tylix/react`, `@tylix/vue`, `@tylix/svelte`, `@tylix/angular`): `useApi` (Angular: `injectApi`) to read from the API, `api` to write to it, and the session (`useAuth`, `injectAuth`). A `useApi` call is also how a page tells server rendering what to load: the server runs it before sending the HTML.

```tsx title="app/views/pages/Posts.tsx (React)"
import { useApi } from "@tylix/react";

type Post = { id: number; title: string };

export default function Posts() {
  const { data, loading, error } = useApi<Post[]>("/api/posts");
  if (loading) return <p>Loading…</p>;
  if (error) return <p>{error}</p>;
  return <ul>{data!.map((p) => <li key={p.id}>{p.title}</li>)}</ul>;
}
```

```vue title="app/views/pages/Posts.vue (Vue)"
<script setup lang="ts">
import { useApi } from "@tylix/vue";
const { data, loading, error } = useApi<{ id: number; title: string }[]>("/api/posts");
</script>

<template>
  <p v-if="loading">Loading…</p>
  <p v-else-if="error">{{ error }}</p>
  <ul v-else><li v-for="p in data" :key="p.id">{{ p.title }}</li></ul>
</template>
```

```svelte title="app/views/pages/Posts.svelte (Svelte)"
<script lang="ts">
  import { useApi } from "@tylix/svelte";
  const posts = useApi<{ id: number; title: string }[]>("/api/posts");
</script>

{#if $posts.loading}<p>Loading…</p>
{:else if $posts.error}<p>{$posts.error}</p>
{:else}<ul>{#each $posts.data ?? [] as p (p.id)}<li>{p.title}</li>{/each}</ul>{/if}
```

```ts title="app/views/pages/posts.page.ts (Angular)"
import { Component } from "@angular/core";
import { injectApi } from "@tylix/angular";

@Component({
  selector: "app-posts",
  template: `
    @if (posts.loading()) { <p>Loading…</p> }
    @else { <ul>@for (p of posts.data() ?? []; track p.id) { <li>{{ p.title }}</li> }</ul> }
  `,
})
export class PostsPage {
  posts = injectApi<{ id: number; title: string }[]>("/api/posts");
}
```

Writes go through `api`, which sends the session cookie, refreshes an expired access token once and retries:

```ts
import { api } from "@tylix/react"; // or vue, svelte, angular
const result = await api.post("/api/posts", { title, body });
if (!result.ok) showErrors(result.data.errors); // 422: { errors: { title: ["..."] } }
```

### The typed API client

The backend describes its routes, and `tylix dev` and `tylix build` turn that into TypeScript, so a typo in a URL or a field is a type error. On Node the types are in `app/types/api.d.ts`; with a hosted frontend on Rust or Go they go to `app/views/api.generated.ts`, inside the frontend's own TypeScript project. Rust's types come from `#[derive(Api)]` structs, Go's from each handler's return and body types. See [Typed API client](/docs/js/typed-api-client).

## Sessions and protected pages

The server knows who is signed in before any JavaScript runs. For every page request it checks the access-token cookie, runs the app's own `GET /api/me` (in the same process, as that visitor) and puts the answer in the page as `window.__TYLIX_SESSION__`. The first paint already has the user's name and permissions; nothing flickers from "signed out" to "signed in".

Pages whose meta says `auth: true` (or lists `permissions`), plus the paths in `frontend.protected`, are the pages a guest may not open. The server answers those with a redirect to `/login?next=/the/page` before sending any HTML, so private markup never reaches a guest. The router checks the same meta when the visitor moves between pages, and again when the session changes while a page is open. Inside a page, guard what you show with the session:

```tsx
import { useAuth } from "@tylix/react";

const { user, can } = useAuth();
{can("posts.create") && <NewPostButton />}
```

Vue has `useAuth()`, Svelte `useSession()`, Angular `injectAuth()`. The API stays protected on the backend either way (`requireAuth` on Node, `.auth()` in Rust, `Route.Auth()` in Go): the frontend's checks are for display.

## Error pages

When the server answers a page with an error status, the app shows its own page for it: `app/views/pages/errors/404`, then `4xx` or `5xx`. The error is in the page as `window.__TYLIX_ERROR__` (`status`, `message`, `retryAfter`), and every framework package has `useHttpError()` (Angular: `injectHttpError()`) to read it.

The status can come from anywhere: a path no route knows (404), `abort(403, "Members only")` in a Node controller, `ctx.abort(403, ...)` in Rust, `tylix.Abort(403, ...)` in Go, or maintenance mode (503 with `Retry-After`). The page the visitor sees is the same on every backend.

## Server rendering

With `frontend.ssr: true`, a page request gets HTML with the page's content and data already in it. The browser shows it at once, then the frontend hydrates it and takes over. Without SSR the browser gets the shell and renders the page itself (`ssr: false`, fine for apps behind a sign-in).

`app/views/entry-server` is where the frontend renders on the server. Tylix calls its `render()` for each page request:

```tsx title="app/views/entry-server.tsx (React)"
import { RouterProvider } from "@tylix/router/react";
import { renderWithData } from "@tylix/react/server";
import { createAppRouter } from "./router";
import App from "./App";

export async function render({ url, session, load, error }) {
  const router = createAppRouter({ url, load, session });
  await router.ready();                                   // the page's code, its needs, its meta
  if (router.redirect) return { html: "", redirect: router.redirect };
  const out = await renderWithData(
    () => <RouterProvider router={router}><App /></RouterProvider>,
    { session, load, error },
  );
  return { ...out, data: { ...router.serverData(), ...out.data } };
}
```

The router finds the page first (and answers with a redirect when its meta says the visitor may not see it). `renderWithData` then renders, loads every `useApi` URL the page asked for, and renders again until the page has its data, up to 10 times when each request waits for the one before. What it loaded goes into the page as `window.__TYLIX_DATA__`, so hydration doesn't fetch it a second time. A component can set the status or redirect through `useServerContext()` (the starter's not-found page answers 404 this way; with `router.strictNotFound`, so does the server, rendered or not).

`load()` calls are API calls made as the visitor, with their cookies: the route's auth, permissions, validation and rate limits apply exactly as for a call from the browser. Only `GET` requests to the app's own `/api/` URLs are allowed during a render.

### On Node

The Node backend renders in its own process: `tylix start` loads `dist/server/entry-server.js` next to the API.

### On Rust and Go: render workers

Rust and Go can't run your React, Vue, Svelte or Angular code themselves, so the binary starts a few **render workers**: small Node processes that load `dist/server/entry-server.js` and nothing else. They have no database connection, no `.env` secrets, and never see cookies or tokens.

```text
browser ──page request──► binary (Rust or Go)
                            │  session from its own /api/me, protected-page redirect
                            ├──render {url, session}──► render worker (Node)
                            │                             runs entry-server.js
                            ◄──load GET /api/posts/3────┘
                            │  runs the route as the visitor, answers the worker
                            ◄──html, head, status, data─┘
                            ▼
                         page with markup and __TYLIX_DATA__
```

Every `load()` comes back to the binary and runs through its own routes, so data access, auth and permissions stay in Rust or Go. The workers talk to the binary over stdin and stdout; nothing listens on a port.

When a render can't finish, the visitor still gets a working page: the client-rendered shell, which renders in the browser as with `ssr: false`. That happens when Node isn't installed, a worker crashed, a render took longer than 2 seconds, or the worker loaded a different build than the binary was made with (a half-finished deploy). The reason is logged with the request id.

The binary looks after its workers:

- It pings each worker every 10 seconds. A worker that stops answering (a page stuck in a loop blocks its event loop) is killed and replaced; its open renders go out client-rendered.
- A worker that exits is replaced at once. One that can't start (no Node, a broken build) is retried every 5 seconds.
- A worker is recycled after `TYLIX_RENDER_MAX_RENDERS` renders, or when its memory goes above `TYLIX_RENDER_MAX_RSS`. The new worker takes over at once and the old one finishes its open renders first, which contains memory leaks in page code.

| Setting (`.env`) | Default | What it does |
|---|---|---|
| `TYLIX_RENDER_WORKERS` | half the CPUs, at least 1 | How many workers |
| `TYLIX_RENDER_TIMEOUT_MS` | `2000` | Longest render before the page goes out client-rendered |
| `TYLIX_RENDER_MAX_RENDERS` | `10000` | Renders before a worker is recycled |
| `TYLIX_RENDER_MAX_RSS` | off | Memory before a worker is recycled, such as `512M` or `1G` |
| `TYLIX_NODE` | `node` on the `PATH` | The Node binary for the workers (set by `tylix start`) |

`tylix start` tells the binary where Node and the worker script are, so you only set these to tune them.

The workers run in a sandbox: page code can't write files, start programs, or read `.env`, `storage/` and the database file. If a page reads files of the app while it renders, list them in `TYLIX_RENDER_ALLOW_READ`. See [The render sandbox](/docs/security#the-render-sandbox).

### Health and metrics

`/ready` has an `ssr` check. While no worker is up it answers **200** with `"status": "degraded"`: pages still work client-rendered, so a load balancer keeps the app in rotation, and your monitoring can still alert on it.

```json
{
  "status": "degraded",
  "checks": {
    "database": { "ok": true, "ms": 0 },
    "ssr": {
      "ok": false,
      "ms": 0,
      "error": "no render worker is up (server rendering needs Node (\"/nonexistent/node\" can't be started: fork/exec /nonexistent/node: no such file or directory): install Node 22 or newer, or set TYLIX_NODE); pages are sent client-rendered"
    }
  }
}
```

When the workers are up, the same check says how many:

```json
{ "status": "ready", "checks": { "database": { "ok": true, "ms": 13 }, "ssr": { "ok": true, "ms": 0, "workers": 2 } } }
```

With `METRICS=true`, `/metrics` (loopback only, or with `METRICS_TOKEN` as a bearer token) has:

| Metric | Labels | Meaning |
|---|---|---|
| `tylix_ssr_renders_total` | `result="ok"`, `"fallback"`, `"redirect"` | Renders, and how they ended |
| `tylix_ssr_render_duration_seconds` | | How long renders take (histogram) |
| `tylix_ssr_workers_ready` | | Workers up now |
| `tylix_ssr_workers_replaced_total` | `reason="unresponsive"`, `"max_renders"`, `"max_rss"` | Workers replaced while running, and why |

A rising `fallback` count means visitors are getting client-rendered pages: check the logs for the reason.

### Checking it: `tylix doctor`

On a Rust or Go app with SSR on, `npx tylix doctor` checks that Node 22 or newer is there (`TYLIX_NODE` or `node`), that `.tylix/frontend/manifest.json` matches `dist/server`, that a render worker starts and loads the build, and that the release binary was built from the same build:

```text
Project
✔ tylix.config.ts               typescript, frontend: react with SSR
✔ server/                       server/go.mod (Go backend)
✔ Go build                      server/bin/release/react-go: 25 routes, 1 job, 1 seeder

Frontend (react)
✔ SSR entry                     entry-server.tsx
✔ SSR outlet                    <!--ssr-outlet-->
✔ production build              dist/client and dist/server
✔ SSR Node                      22.23.1
✔ SSR manifest                  matches dist/server (aca68c0837b4)
✔ render worker                 starts and loads dist/server (node_modules/@tylix/cli/src/frontend/renderWorker.js)
✔ binary SSR build              the release binary is pinned to dist/server (aca68c0837b4)
```

(An extract: `doctor` also checks your settings, the database and migrations.)

## Development

```bash
npx tylix dev
```

Vite serves the frontend with hot reload, as on Node. With a Rust or Go backend, `tylix dev` also builds `server/` and runs the binary behind the dev server: the session, SSR `load()` calls and the API go to it with the browser's cookies.

- Save a file in `app/views/` and Vite updates the page in place.
- Save a `.go` or `.rs` file in `server/` and the binary is rebuilt, then the open tabs reload.
- A compile error shows in the tab, with its file and line, until you fix it.
- A route you add to `server/` is served without restarting `tylix dev`.

![A Go compile error in the browser during tylix dev: the file, the line and the code around it.](/img/docs/dev-go-compile-error.webp "A compile error in server/ shows in the open tab until it's fixed.")

## Building and deploying

```bash
npx tylix build
npx tylix start
```

`tylix build` runs Vite (the client bundle, plus the server bundle when SSR is on), writes `.tylix/frontend/manifest.json` (where the page goes in the shell, which pages are protected, the error pages, a digest of `dist/server`), then builds the backend:

| Backend | What `tylix build` makes | What `tylix start` runs |
|---|---|---|
| ![Node.js](logo:node) Node | `dist/client`, `dist/server` | Node: the API, the pages and SSR in one process |
| ![Rust](logo:rust) Rust | `server/target/release/<app>` with `dist/client` and the manifest inside | The binary; with SSR, plus Node render workers from `dist/server` |
| ![Go](logo:go) Go | `server/bin/release/<app>` with `dist/client` and the manifest inside | The binary; with SSR, plus Node render workers from `dist/server` |

It also prints how much JavaScript the largest page loads, and [warns above 200 KB](/docs/performance#how-much-javascript-a-page-loads).

What the server needs:

- **SSR off:** the binary alone. No Node, no `node_modules`. Copy it, set `.env`, run it.
- **SSR on:** the binary, `dist/server`, and Node 22 or newer. `npm start` (`tylix start`) runs the binary and points it at Node and the workers.

`npx tylix deploy:init docker` (or `fly`, `render`, `railway`, `pm2`) writes the files for your backend. Its Docker image runs the binary through `tylix start` on Node, so the render workers have Node there; the Dockerfile says so when SSR is on. See [Deployment](/docs/js/deployment).

`tylix export` still writes a static site for hosts without a server: every page client-rendered, no session on first paint.

## Also the same on every backend

- **Channels.** `useChannel("chat")` connects to the backend's channel server; the page gets its port as `window.__TYLIX_CHANNELS_PORT__`. See [Channels](/docs/js/channels).
- **Permissions in the page.** `useAuth().can(...)` reads `access` from `/api/me`, which every backend answers in the same shape. See [Roles & permissions](/docs/js/permissions).
- **Installable apps.** `npx tylix make:pwa` works for every frontend; each backend serves the service worker and manifest with the same headers. See [PWA](/docs/pwa).
- **Maintenance mode.** `npx tylix off` shows the status page to new visitors, and open tabs follow it. See [Maintenance mode](/docs/maintenance).

## Troubleshooting

**Pages arrive without content even though `ssr: true`.** They are going out client-rendered. The log says why, for each page:

```text
ERROR Server rendering failed for /; sending the client-rendered page instead: server rendering needs Node ("/usr/local/bin/node" can't be started: ...): install Node 22 or newer, or set TYLIX_NODE
```

Run `npx tylix doctor` too. On Rust and Go the usual causes are Node missing on the server, or `dist/server` from a different build than the binary (deploy both together).

**`/ready` says "degraded".** No render worker is running. Pages still work. `tylix doctor` says why; often Node isn't on the `PATH` of the service, so set `TYLIX_NODE=/usr/bin/node` in `.env`.

**Hydration warnings about dates or numbers.** The server and the browser formatted something differently. Format dates with a fixed time zone and locale, as the starter does (`timeZone: "UTC"`), or format them after hydration (`useHydrated()`).

**A `load()` call fails during rendering but works in the browser.** Only `GET` requests to the app's own `/api/` URLs run during a render. Load other data in the browser after hydration.

**The typed client is missing routes.** It is written when the backend builds. A backend that doesn't compile keeps the last good client; fix the error shown in the terminal or the tab.
