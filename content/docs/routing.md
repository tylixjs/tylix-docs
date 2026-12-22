---
title: Routing & layouts
description: The file is the route. Dynamic segments, layouts and groups, a route table, the not-found page and the loading indicator.
---

## File-based routes

Every `.tyx` file in `app/pages` is a page, and its path is its URL:

| File | URL |
| --- | --- |
| `app/pages/Home.tyx` | `/` |
| `app/pages/About.tyx` | `/about` |
| `app/pages/posts/Index.tyx` | `/posts` |
| `app/pages/posts/[id].tyx` | `/posts/:id` |
| `app/pages/users/[id]/Profile.tyx` | `/users/:id/profile` |

Segments are lower-cased, `Index` maps to its folder, and `Home.tyx` also answers `/`. Static routes always win over dynamic ones, so `posts/create.tyx` is never captured by `posts/[id].tyx`.

```bash
npx tylix make:page Reports          # app/pages/Reports.tyx → /reports
npx tylix make:page Reports --auth   # only for signed-in users
```

## Route parameters

A dynamic segment arrives as a prop with the same name:

```tyx title="app/pages/posts/[id].tyx"
page PostDetail

props
  id: string

state
  post: null

onMount
  async {
    const result = await useApi(`/api/public/posts/${this.id}`)
    if result.ok {
      this.post = result.data
      document.title = result.data.title
    }
  }

template
{{#if post}}
  <h1>{{ post.title }}</h1>
{{/if}}
```

## Search params

A page can say what its query string holds, in a `search` section. It then gets typed values with defaults:

```tyx title="app/pages/posts/Index.tyx"
page Posts

search
  page: { type: 'integer', default: 1, min: 1 }
  status: ['active', 'draft']
  tags: 'string[]'

load
  posts: GET `/api/posts?page=${this.search.page}`

action
  next() {
    this.setSearch({ page: this.search.page + 1 })
  }

template
  <p>Page {{ search.page }}</p>
  <button onclick="{{ next }}">Next</button>
```

A rule is a type name (`string`, `integer`, `number`, `boolean`, each with `[]` for a list), a list of allowed strings, or `{ type, default, min, max, minLength, maxLength, oneOf }`. Rules are plain values, checked when the page compiles.

- `search` holds the values: `?page=2` gives the number `2`. A list is always there, empty when the URL has none.
- A value that breaks its rule (`?page=0`, `?status=gone`) gets the default instead, and `searchErrors` says why, with the [validation message](/docs/js/validation).
- `setSearch({ page: 2 })` merges into the current values and goes to the new URL. `null` removes a key, and defaults are left out of the URL. Pass `{ replace: true }` to replace the history entry.

The server render reads the same values from the request. Only pages have a `search` section: a component gets the values as props.

## Linking by route ID

Every page has a route ID (`tylix routes` lists them): `posts/[id].tyx` is `posts.$id`. Link and navigate by ID, and Tylix builds the URL:

```tyx
<a href="{{ href('posts.$id', { id: post.id }) }}">{{ post.title }}</a>
<a href="{{ href('posts.index', {}, { page: 2 }) }}">Page 2</a>
```

```js
navigateTo('dashboard')
navigateTo({ to: 'posts.$id', params: { id: 7 }, hash: 'comments' })
router.navigate({ to: 'posts.index', search: { page: 2 } }, { replace: true })
```

`href(id, params, search)` returns the URL as a string. A route ID that needs params throws without them. Search values go through the target page's rules, so defaults are left out. A path (`/posts/7`) still works anywhere a route ID does.

`app/types/router.d.ts` lists your pages as types. `tylix dev` keeps it up to date, and `tylix build` and `tylix routes:types` write it too. The type check then catches a wrong route ID, missing params or a search value of the wrong type, in pages and templates. `tylix check` reports the same in every `.tyx` file without a type check. Commit the file.

## Layouts

`_layout.tyx` wraps every page in its folder and below. The page renders where the layout puts `data-tylix-slot`:

```tyx title="app/pages/_layout.tyx"
component SiteLayout

import SiteHeader from "./components/SiteHeader"
import SiteFooter from "./components/SiteFooter"

template
  <div class="shell">
    <SiteHeader />
    <main data-tylix-slot="true"></main>
    <SiteFooter />
  </div>
```

The closest layout wins. A page in `app/pages/admin/` uses `app/pages/admin/_layout.tyx` if there is one, and not the root layout as well.

### Nested layouts

A layout with `nested true` in its `meta` section renders inside the layout above it, instead of replacing it:

```tyx title="app/pages/dashboard/_layout.tyx"
component DashboardLayout

meta
  nested true

template
  <section class="dashboard">
    <DashboardNav />
    <div data-tylix-slot="true"></div>
  </section>
```

A page in `app/pages/dashboard/` now renders in the root layout, then the dashboard layout. The chain keeps going up for as long as each layout says `nested true`. With client navigation, moving between two dashboard pages keeps both layouts mounted. Moving from a dashboard page to a page outside the folder keeps only the root layout.

Layouts without `nested` work as before, so existing apps don't change.

### Route groups

A folder whose name starts with `_` groups pages without adding to their URL. Use one to give some pages a layout without changing their paths:

| File | URL |
| --- | --- |
| `app/pages/_marketing/_layout.tyx` | (the layout for the group) |
| `app/pages/_marketing/Pricing.tyx` | `/pricing` |
| `app/pages/_marketing/Index.tyx` | `/` |
| `app/pages/_app/settings/Index.tyx` | `/settings` |

A group adds nothing to route IDs either: `_marketing/Pricing.tyx` is `pricing`. Two pages that end up at the same URL are reported by `tylix routes:check`.

Before 3.0, a `_name` folder was part of the URL (`/_name/...`). If you relied on that, rename the folder or send the old URLs on with [`router.redirects`](#redirects).

### A route table

Instead of letting folders name the routes, you can list them in `tylix.config`. The table decides each page's path, route ID, layouts and permissions:

```ts title="tylix.config.ts"
export default defineConfig({
  router: {
    routes: [
      { id: "home", path: "/", page: "Home" },
      {
        group: "dashboard",
        layout: ["_layout", "dashboard/_layout"],
        permissions: ["dashboard.view"],
        children: [
          { id: "dashboard", path: "/dashboard", page: "dashboard/Index" },
          {
            path: "/dashboard/products",
            children: [
              { id: "products.index", path: "", page: "dashboard/products/Index" },
              { id: "products.show", path: ":id", page: "dashboard/products/Show" },
            ],
          },
        ],
      },
    ],
  },
});
```

- `page` is a file under `app/pages`, with or without `.tyx`.
- `path` is the URL. Inside `children`, a path without a leading `/` is added to the parent's path, and `""` is the parent's own path.
- `id` is the route ID. Without it, the page file gives one, as with folders.
- `layout` is one layout file, a list of them (outermost first, all nested), or `null` for none. Without it, the folders decide.
- `group` with `children` shares a `layout`, `meta` and `permissions` with every child, without adding to the path.
- `meta` and `permissions` add to the page's own sections.

A long table can live in its own file. Import it at the top of `tylix.config.ts` with its extension, `import routes from "./app/routes.ts"`, then write `router: { routes }`.

The routes are matched in the table's order: the first one that fits wins. Pages the table doesn't list are not routes. Not-found and error pages still come from the folders.

`tylix routes:check`, `tylix check` and `tylix build` report mistakes in the table, such as a page file that doesn't exist. To move an app with folder routes to a table without changing a URL, print the table its folders give:

```bash
npx tylix routes:export --table
```

## Moving between pages

Every page loads two shared files, the runtime and your app's components. Their names change only when their contents do, so the browser downloads them once and keeps them. `tylix build` compresses them with brotli and gzip ahead of time.

### Client navigation

Turn on client navigation and links stop reloading the page:

```ts title="tylix.config.ts"
export default defineConfig({
  navigation: "client",
});
```

A click on a link to another page fetches it and swaps it in. The current page stays on screen until the new page's `needs` and `prefetch` data is ready. Then the old page goes, and its `onDestroy` runs. A layout both pages use stays mounted, keeping its state, and so do your capabilities. The title, the address bar, back and forward, and the scroll position behave as on a normal load. Links on the page are fetched early, [before the click](#prefetching).

A link still loads normally when:

- it opens in a new tab or window: `target`, a modifier key, or `download`
- it has `data-tylix-reload` or `rel="external"`
- it points elsewhere: another site, `/api/...`, or a file such as `/report.pdf`
- the next page has a `permissions` block (unless you use the router engine, below), or answers with an error
- you deployed since the page loaded: the next page uses other shared files

To navigate from code, call `navigateTo("/posts/42")`, or give it a [route ID](#linking-by-route-id). Pass `{ replace: true }` to replace the current history entry. Without client navigation, it loads the page.

### Prefetching

A link that stays on screen for 200 ms is fetched ahead, so the click opens without waiting for the network. Two are fetched at a time and ten per page at most, and nothing is fetched for visitors with Save-Data on or a 2G connection. Hovering or touching a link fetches it too.

To prefetch on hover only, as before 3.2:

```ts title="tylix.config.ts"
export default defineConfig({
  navigation: { mode: "client", prefetch: "hover" },
});
```

### Animating page changes

Add `viewTransitions` and the swap runs in a [View Transition](https://developer.mozilla.org/docs/Web/API/View_Transition_API). The browser cross-fades by default; style it with `::view-transition-*` CSS. Browsers without the API, and visitors who prefer reduced motion, get the plain swap.

```ts title="tylix.config.ts"
export default defineConfig({
  navigation: { mode: "client", viewTransitions: true },
});
```

### Navigation events

Two events on `window` let your code follow page changes:

| Event | When | `event.detail` |
| --- | --- | --- |
| `tylix:beforenavigate` | Before the next page is fetched. Call `preventDefault()` to stay, e.g. with unsaved changes. Back and forward can't be cancelled. | `url`, `from`, `trigger` |
| `tylix:navigate` | The new page is up and its `onMount` has run | `url`, `from`, `trigger` |

`trigger` is `"link"`, `"back-forward"` or `"code"` (`navigateTo`). A full load fires neither; the browser's own `beforeunload` and page load cover it.

```tyx title="app/pages/_layout.tyx"
onMount {
  window.addEventListener("tylix:navigate", (event) => {
    analytics.page(event.detail.url)
  })
}
```

A layout stays mounted while visitors move between pages that use it, so its `onMount` runs once: the place for listeners like this one. A page's `onMount` runs every time the page is shown; return a function that removes what it added, or listeners pile up.

### The router engine

Since Tylix 3.0, client navigation runs on the Tylix router's engine, `@tylix/router/native`, the same router React, Vue, Svelte and Angular apps use. `navigation: "client"` is all it takes:

```ts title="tylix.config.ts"
export default defineConfig({
  navigation: { mode: "client", viewTransitions: true },
});
```

Everything above works the same, including the events. The engine adds:

- **A status.** `navigateTo()` returns a promise of `{ status, url }`. The status is one of:
  - `completed`, or `redirected` when the server answered for another URL;
  - `cancelled` (a `tylix:beforenavigate` listener) or `blocked` (a guard);
  - `superseded`: a newer navigation started, and this one's request was stopped;
  - `failed`: the page threw while mounting;
  - `reloaded`: the page was loaded normally (see the list above).
- **Leave guards.** `router.block()` holds the page while its function returns true. Links and `navigateTo` are blocked, back and forward are moved back, and the browser asks before the tab closes. It returns the function that removes the guard, so return it from `onMount`:

  ```tyx
  onMount {
    return router.block(() => this.dirty && !confirm("Leave without saving?"))
  }
  ```

- **Focus.** After a page change, focus moves to the new page: to its `autofocus` element, else its first heading, else its container. Keyboard and screen-reader users start there instead of on the link they left. The new title is still announced.
- **`tylix:navigateerror`.** Fired when a request or a page fails, with `url`, `from`, `trigger` and `error`.
- **Deploys, maintenance and offline.** After a deploy, the next page change loads in full from the new build, and `tylix:updateavailable` fires first. When the server answers 503 or the browser is offline, `tylix:navigateerror` carries `status`, `retryAfter` and `offline`. Call `preventDefault()` to keep the visitor on the page and show your own notice; otherwise the URL loads normally:

  ```tyx title="app/pages/_layout.tyx"
  onMount {
    window.addEventListener("tylix:navigateerror", (event) => {
      if (event.detail.offline || event.detail.status === 503) {
        event.preventDefault()
        this.notice = event.detail.offline ? "You're offline." : "Back in a few minutes."
      }
    })
  }
  ```

- **Lighter prefetch.** Hovering a link doesn't prefetch when the visitor has Save-Data on or a 2G connection.
- **Guarded pages without a reload.** A page with a `permissions` block no longer loads in full. The server checks the visitor first, on every backend:
  - a visitor who isn't signed in goes to `/login?next=…`, after one try to refresh the session;
  - a visitor without the permission sees the forbidden screen at the page's address; `navigateTo()` resolves to `blocked`.

  The data stays protected by your API routes, as always. A normal page load works as before.
- **Data with the page.** With `ssr: true`, a page change also asks the server for the next page's data (`/_tylix/nav`). The server renders the page for the visitor while the page itself downloads. Its `needs`, `prefetch` and `load` calls are then answered at once instead of going back to the server. The answer's `Server-Timing` header says how long the server took (see [Editor & DevTools](/docs/editor-and-devtools#server-timing)).
- **`router` in pages and templates:**
  - `router.navigate("/posts/7", { replace, transition })` is `navigateTo` (a route ID or `{ to, params, search }` works too), and `transition: false` skips the View Transition;
  - `router.back()`, `router.forward()`, `router.go(n)` and `router.prefetch(href)`;
  - `router.state` is `{ status, to, from }`, with status `"idle"` or `"loading"`.

  ```tyx
  {{#if router.state.status === "loading"}}<p>Loading…</p>{{/if}}
  ```

### The classic engine

Tylix 2.x apps navigated with the classic engine, which has none of the additions above. It is kept through 3.x, so an app can upgrade first and move later:

```ts title="tylix.config.ts"
export default defineConfig({
  navigation: { mode: "client", engine: "classic" },
});
```

The runtime file carries one engine or the other. The router engine's is about 5 KB larger gzipped (63.9 KB against 58.7 KB). Run `npx tylix router:compat` to see which pages behave differently, then remove the `engine` line. See [Upgrading](/docs/upgrading#from-2x-to-30).

## Redirects

Send old URLs on, before any page renders, with `router.redirects`. They work the same with the Node, Rust and Go backends:

```ts title="tylix.config.ts"
export default defineConfig({
  router: {
    redirects: [
      { from: "/old-posts/:id", to: "posts.$id", status: 301 },
      { from: "/legacy", to: "/about" },
      { from: "/go/:page", to: "/:page", status: 308 },
    ],
  },
});
```

- `to` is a path on your site, or a page's [route ID](/docs/cli#tylix-routes) (`posts.$id` becomes `/posts/:id`).
- Params carry over by name, as they were written in the URL, and the query string is kept: `/old-posts/7?ref=mail` goes to `/posts/7?ref=mail`.
- The status is `302` unless you give `301`, `303`, `307` or `308`. Use `301` or `308` once a move is final: browsers and search engines remember them.
- Redirects answer `GET` and `HEAD`. API routes come first, then redirects, then pages, so a redirect never hides an API route. A redirect does hide a page with the same URL.
- A redirect can't send visitors to another site. Characters that could, such as `\`, are escaped.

`npx tylix make:redirect /old /new --status=301` adds one for you, after checking it. `tylix routes` lists redirects, and `tylix routes:check` and `tylix build` report problems:
- errors: a `to` that uses a param `from` doesn't have, an unknown route ID, a loop;
- warnings: a redirect to another redirect, and a redirect that an API route or an earlier redirect hides.

Redirects work the same for React, Vue, Svelte and Angular apps on the Tylix router.

## Route rules

Give routes a cache header, a rate limit or a body limit with `router.rules`. Node, Rust and Go apply them the same way, to API routes and pages alike:

```ts title="tylix.config.ts"
export default defineConfig({
  router: {
    rules: [
      { path: "/api/uploads", methods: ["POST"], bodyLimit: "20mb", rateLimit: "10/m" },
      { path: "/api/auth/**", rateLimit: { max: 20, window: "1m" } },
      { path: "/docs/**", cache: "public, max-age=300" },
    ],
  },
});
```

- `path` is a pattern or a list of them: `/x` exactly, `/x/:id`, `/x/*` for one segment below `/x`, and `/x/**` for `/x` and everything below it. `*` and `**` go last. `methods` limits a rule to some methods.
- `cache` is the `Cache-Control` header for successful `GET` and `HEAD` answers (`2xx` and `304`).
- `cache: { server: "30s", stale: "5m" }` keeps a [server-rendered page on the server](/docs/performance#pages-rendered-once): rendered once, answered for 30 seconds, then for 5 minutes more while the next one is rendered. Add `control: "..."` for the `Cache-Control` header.
- `rateLimit` counts requests per client: `"20/m"`, `"5/10s"` or `{ max, window }`. Over the limit, the answer is `429` with a `Retry-After` header. All workers and servers that share a store count together; with `STORE_DRIVER=memory` each process counts on its own.
- `bodyLimit` replaces `MAX_BODY_BYTES` for the routes it covers: `"20mb"` or a number of bytes. A bigger body gets `413`.
- For each setting, the first rule that covers the request wins. So put specific rules before broad ones.

`npx tylix routes:explain /docs/intro` lists the rules that apply to a URL. `tylix routes:check` and `tylix build` report mistakes, including a public cache on a page that needs a signed-in visitor, which a shared cache could hand to someone else.

## Sitemap

`sitemap: true` makes `sitemap.xml` and `robots.txt` from your public pages. Pages that need a signed-in visitor are left out:

```ts title="tylix.config.ts"
export default defineConfig({
  app: { url: "https://acme.example" },
  sitemap: { exclude: ["/drafts"], robots: true },
  export: {
    paths: {
      "posts.$id": async () => (await Post.all()).map((post) => ({ id: post.id })),
    },
  },
});
```

- The URLs start with `app.url`, or with `sitemap.baseUrl` when you give one.
- A page with params is listed once for each entry `export.paths` gives its [route ID](#linking-by-route-id). `tylix export` exports the same pages.
- Past 50,000 URLs, `sitemap.xml` becomes an index of several files.
- With [locale prefixes](/docs/translations#the-locale-in-the-url), each page is listed once per locale.

`npx tylix build` writes the files to `.tylix/public`, which every backend serves after `public/`. A `sitemap.xml` or `robots.txt` of your own in `public/` wins.

## Not found

`app/pages/_not-found.tyx` renders, with a 404 status, for any URL that matches no page. It's never a route itself.

## Loading indicator

`app/loading.tyx` shows while a page makes requests (`useApi`, capabilities, `prefetch`). Tylix gives it one prop, `loading`:

| Field | |
| --- | --- |
| `loading.active` | Requests in flight |
| `loading.progress` | 0 to 100 |
| `loading.visible` | `true` while something is loading |

A `_loading.tyx` in a page folder takes its place for the pages in that folder and below, the nearest one winning. It gets the same `loading` prop. With client navigation, pages that share a loading page keep it mounted, and moving to a page with another one swaps it.

Pages also get a branded loading screen while they start. It waits 150ms before showing, so fast loads never flash it.
