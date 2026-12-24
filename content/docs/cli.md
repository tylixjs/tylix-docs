---
title: CLI
description: The tylix command covers the dev and production servers, builds, migrations, generators, workers and diagnostics.
---

New apps from `create-tylix` already have the CLI. Run it with `npx tylix`, or through the scripts in `package.json`.

## Run

| Command | |
| --- | --- |
| `npx tylix dev [--port 3000]` | Development server with hot reload |
| `npx tylix build` | Production build: pages, TypeScript, the frontend bundle, and with a Rust or Go backend the release binary. Checks every `.tyx` file first |
| `npx tylix start [--port 3000] [--workers N\|auto]` | Production server. With workers: one process per core sharing the port, replaced when one crashes. Rust and Go: runs the release binary (and its render workers, with SSR) |
| `npx tylix test` | The app's tests with its backend's runner: `go test ./...` or `cargo test` on `server/`, then Node tests in `tests/` |
| `npx tylix check` | Parse and typecheck every `.tyx` file; `go vet` or `cargo check` on `server/` with a Go or Rust backend. `--backend` runs only that part |
| `npx tylix export [--out dir]` | Static site: every page and its assets in `dist/static` |
| `npx tylix doctor` | Check the project, settings (and where each comes from), database and frontend. With SSR on Rust or Go: Node, the manifest, a render worker and the binary's build |
| `npx tylix tinker [--eval "..."] [--file script.js]` | A prompt with your models, services and routes. `--read-only`, `--safe` and `--production` keep your data safe. See [Tinker](/docs/tinker) |

## Maintenance mode

| Command | |
| --- | --- |
| `npx tylix off [--message "..."] [--retry <s>] [--password[=<pw>]] [--allow <ip>]` | Take the site offline: pages get a 503 "Down for maintenance" page, the API 503 JSON. Alias `down` |
| `npx tylix on` | Bring it back. Alias `up` |

Running servers notice within a second; nothing restarts. See [Maintenance mode](/docs/maintenance).

## Database

| Command | |
| --- | --- |
| `npx tylix migrate` | Run new migrations, as one batch |
| `npx tylix migrate:status` | Which migrations have run, and in which batch |
| `npx tylix migrate:rollback [--step=N]` | Undo the last batch, or the last N migrations |
| `npx tylix migrate:reset` | Undo every migration |
| `npx tylix migrate:refresh [--seed]` | Undo and migrate again |
| `npx tylix migrate:fresh [--seed]` | Drop every table and migrate (`--force` in production) |
| `npx tylix db:seed` | Run `app/seeders` |

## Workers

| Command | |
| --- | --- |
| `npx tylix queue:work [--concurrency N]` | Run queued jobs with retries and backoff, N at the same time (default 1). Stops gracefully on SIGTERM |
| `npx tylix queue:failed` · `queue:retry <id\|all>` · `queue:flush` | List, retry or delete failed jobs |
| `npx tylix schedule:work` | Run `app/schedule` tasks |
| `npx tylix channels:work` | WebSocket channel server. Relays `broadcast()` from the app |
| `npx tylix log:tail [channel] [--level=error]` · `log:clear` | Follow or empty the log files |

## Make things

| Command | Creates |
| --- | --- |
| `npx tylix make:feature Invoice title:string total:number` | Model, migration, validator, CRUD API |
| `npx tylix make:migration add_status_to_posts_table status:string:index` | A migration, named for what it does |
| `npx tylix make:model` · `make:controller` · `make:validator` · `make:service` · `make:api` | One piece at a time |
| `npx tylix make:page Reports [--auth]` | A page in your frontend's own format. With the Tylix router (new apps) that is just the file in `pages/`, `--auth` putting `meta = { auth: true }` in it; older apps also get the route added to their route file |
| `npx tylix make:component StatCard` | A component for your frontend |
| `npx tylix make:job SendInvoice` | A background job |
| `npx tylix make:observer Audit --model User` | Model lifecycle hooks, enabled on the model |
| `npx tylix make:trait HasSlug` | Reusable model behaviour |
| `npx tylix make:channel chat` | A channel and a demo page |
| `npx tylix make:mail Welcome` · `make:auth` · `make:icon` | Mail, auth, icons |
| `npx tylix make:permissions` | [Roles and permissions](/docs/js/permissions) |
| `npx tylix make:pwa` | An [installable app](/docs/pwa) |
| `npx tylix make:queue-retries` | The `available_at` column retries need (apps made before 2.0) |
| `npx tylix make:queue-tracing` | The column that ties a job to the [trace](/docs/monitoring#traces) of its request (apps made before 3.3) |
| `npx tylix field:add` · `field:remove` | Change a feature's fields with a migration |

Fields take modifiers after their type: `slug:string:unique`, `status:string:index:required:default=draft`, `bio:text:nullable`.

## Routes, plugins and deploys

| Command | |
| --- | --- |
| `npx tylix routes [--pages \| --api] [--json]` | Every route, in the order it's matched. See [tylix routes](#tylix-routes) |
| `npx tylix routes:check [--compare] [--format=github]` | Route problems: duplicate route IDs, pages that can never be shown |
| `npx tylix routes:explain <url>` | Which route answers a URL, and why |
| `npx tylix routes:graph [--format=mermaid\|dot]` | The pages, grouped by layout |
| `npx tylix routes:export [--out <file>]` | The routes as JSON. `--table` prints the pages as a `router.routes` table instead |
| `npx tylix make:redirect <from> <to> [--status=301]` | Add a [redirect](/docs/routing#redirects) to tylix.config |
| `npx tylix routes:types [--check]` | Write the [typed API client](/docs/js/typed-api-client) and the page types: `app/types/router.d.ts` for [.tyx pages](/docs/routing#linking-by-route-id), or the [hosted frontend's](/docs/frontends#typed-routes) on the Tylix router. `--check` fails CI when either is stale |
| `npx tylix api:docs [--out <file>] [--check] [--stdout]` | Write `openapi.json`, an [OpenAPI document](/docs/js/typed-api-client#openapi) of your API. `--check` fails CI when it is out of date |
| `npx tylix router:compat [--json]` | What changes, page by page, when the app moves to the Tylix router. See [moving to the Tylix router](#moving-to-the-tylix-router) |
| `npx tylix upgrade [--write]` | Move a React, Vue, Svelte or Angular app's route list to folder pages |
| `npx tylix plugins` | The plugins loaded and what each adds |
| `npx tylix icons <word>` | Find [icons](/docs/icons#from-the-terminal) by name or meaning. `--sprite Bell,Trash` writes them to `public/icons.svg` |
| `npx tylix deploy:init <adapter> [--force]` | Deployment files. See [Deployment](/docs/js/deployment) |

Commands that plugins add run as `tylix <command>`.

## tylix routes

`npx tylix routes` lists every route: the API routes first, then your [redirects](/docs/routing#redirects), then your pages, in the order a request is matched. AUTH is what a visitor must have: a login, or the permissions a route or a page's `permissions` block requires. With a Rust or Go backend, the API routes come from your `server/` build.

```
$ npx tylix routes
TYPE  METHOD  PATH        ID           AUTH          SOURCE
api   GET     /api/posts  -            no            app/routes
api   POST    /api/posts  -            yes           app/routes
page  GET     /posts      posts.index  no            app/pages/posts/Index.tyx
page  GET     /posts/new  posts.new    posts.create  app/pages/posts/new.tyx
page  GET     /posts/:id  posts.$id    no            app/pages/posts/[id].tyx
page  GET     /           home         no            app/pages/Home.tyx (also /home)
```

Each page has a route ID, made from its file: `posts/Index.tyx` is `posts.index`, `posts/[id].tyx` is `posts.$id`. A page can choose its own in its `meta` section:

```
page PostShow
meta
    id "posts.show"
```

`routes:explain` tells you which route answers a URL:

```
$ npx tylix routes:explain /posts/new
Matched   page posts.new  /posts/new  (app/pages/posts/new.tyx)
Params    none
Layouts   _layout.tyx
Guards    permissions posts.create
Data      needs Auth
Beats     page posts.$id  /posts/:id  (app/pages/posts/[id].tyx), which also fits but comes later
```

`routes:check` reports two pages with the same route ID, a page that can never be shown because an earlier one takes all its URLs (`posts/[id].tyx` and `posts/[slug].tyx`), a page hidden by a `GET` API route, and problems with redirects. For a URL a redirect answers, `routes:explain` shows where it sends the visitor. `tylix check` reports the same page problems.

## Moving to the Tylix router

`router:compat` tells you what moving to the Tylix router would change, before you change anything.

- **For `.tyx` pages:** what the router engine (the default since 3.0) does differently from the 2.x classic engine on each page, such as a page with `permissions` now navigating in place. Also, pages whose URL changed when `_name` folders became [route groups](/docs/routing#route-groups) in 2.7.
- **For a React, Vue, Svelte or Angular app on its framework's router:** where `tylix upgrade` would move each routed page.

`upgrade` reads the route list of an app made before 3.0 (`AppRoutes.jsx`, Vue's `router.ts`, `app.routes.ts` or the Svelte starter's `App.svelte`). It moves each routed component to its page file, and turns auth wrappers and guards into each page's `meta`:

```
$ npx tylix upgrade
Would move the routes of app/views/AppRoutes.jsx (react) to folder pages:
  /                      app/views/pages/Home.jsx → app/views/pages/Index.jsx
  /posts/:id             app/views/pages/PostDetail.jsx → app/views/pages/posts/[id].jsx
  /dashboard             app/views/pages/Dashboard.jsx → app/views/pages/dashboard.jsx
  not found              app/views/pages/NotFound.jsx → app/views/pages/_not-found.jsx
  meta {"auth":true} in app/views/pages/dashboard.jsx
  layout: app/views/pages/_layout.jsx re-exports app/views/components/Layout.jsx

Nothing written yet: run "tylix upgrade --write" (commit first, so the moves are easy to review).
```

`--write` moves the files and updates every import, the route file's included, so the app keeps running on its current router. It then lists what's left for you:

- providers that wrapped one route;
- development-only routes;
- creating the Tylix router in your entry file, and `frontend: { router: "tylix" }` in `tylix.config`;
- every framework router import and what it becomes (`useSearchParams` → `useSearch()`).

Routes it can't express as files, such as optional or regex segments, are listed and left alone. See [Coming from React Router](/docs/coming-from-react-router).

## tylix check

`npx tylix check` reports every problem in your `.tyx` pages, components, layouts and capabilities with its file, line and column, and exits with code 1 when there are any.

```bash
npx tylix check                    # pretty output
npx tylix check --format=json      # for scripts
npx tylix check --format=github    # annotations on pull requests
npx tylix check --no-typecheck     # parse only
```

It also reports page route problems ([tylix routes](#tylix-routes)): a route ID used twice is an error, a page that can never be shown is a warning. Route IDs written in `.tyx` files (`href()`, `navigateTo()`, `router.navigate()`) must name a page, with its params and allowed search values ([linking by route ID](/docs/routing#linking-by-route-id)).

In a React, Vue, Svelte or Angular app on the Tylix router, it checks the route IDs written in `app/views`: one no page has, a page's params left out, or a search value its rules don't allow is an error ([typed routes](/docs/frontends#typed-routes)).

Some things are warnings, which don't fail the check:

- `{{@html value}}` without `sanitizeHtml()` or `trusted()`. See [HTML in a page](/docs/security#html-in-a-page);
- a name in a template that nothing declares, such as `{{ usre.name }}`;
- a component tag that no component has, such as `<StatCrad />`.

The last two build, and show nothing in the browser.

With [translations](/docs/translations), it also reports `t("...")` keys missing from the default locale, and warns about messages a locale lacks.

In TypeScript projects it typechecks too. In a Go app it runs `go vet` on `server/`, in a Rust app `cargo check`, and reports their errors in the same formats (`--no-backend` skips them).
