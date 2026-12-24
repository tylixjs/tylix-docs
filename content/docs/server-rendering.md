---
title: Server rendering
description: Send .tyx pages as finished HTML, so they show before the scripts run and search engines see the content. The browser takes the HTML over instead of building the page again.
---

By default a `.tyx` page arrives as an empty shell, and its scripts build it in the browser. Turn on server rendering and the server sends the page already built:

```ts title="tylix.config.ts"
export default defineConfig({
  ssr: true,
});
```

The visitor sees the page before any script has run, without waiting for its API calls. Search engines and link previews see the content. When the scripts load, the browser takes over the HTML it got: the same elements get their event handlers, so a field someone already typed in keeps its text. The browser doesn't call the API again for data the server already loaded.

It works on the Node, [Rust](/docs/rust) and [Go](/docs/go) backends, with or without [client navigation](/docs/routing#client-navigation).

## What the server renders

The server runs your page as the browser would, up to its first paint:

- capabilities in `needs`, with their `init`
- `prefetch` entries
- components, layouts, `{{#each}}`, `{{#if}}` and `{{@html}}`
- `{{#await}}` blocks, which come in later: see below

`onMount` runs only in the browser. Data a page loads in `onMount` shows up after the scripts run, as it does without server rendering. To get it into the server's HTML, load it in a capability the page `needs`:

```tyx title="app/capabilities/Posts.tyx"
capability Posts

state
  latest: []

init
  async {
    const res = await useApi("/api/posts?limit=10")
    if (res.ok) this.latest = res.data
  }
```

```tyx title="app/pages/Home.tyx"
page Home

needs
  Posts

template
  <ul>
{{#each post in Posts.latest key post.id}}
    <li>{{ post.title }}</li>
{{/each}}
  </ul>
```

The server answers `useApi` and `fetch` calls to your own `/api/...` routes in-process, as the visitor: with their cookie, so `Auth.user` and anything the visitor may see render as they would in their browser. Calls to other sites aren't made on the server.

## The page starts loading at once

The server doesn't wait for the render before it answers. The top of the page goes out at once: the `<head>` with your stylesheets and `app/head.html`, and a hint to fetch the page's scripts. The page follows when its data is in, then each `{{#await}}` block as it settles. The browser downloads the stylesheets and scripts while the server waits for your API, so the page is ready to take over the moment its HTML arrives.

A page with a [title or head tags that follow its data](/docs/pages#title-and-head-tags) sends the top only up to `<title>`, with hints to fetch the stylesheets and scripts. The title, the tags and the rest of the head go out with the page, as the server rendered them.

A page with a [`required` load](/docs/pages#when-the-page-cant-do-without-it) sends nothing until its data is in, because a failed load turns the whole answer into an error page with that status. A [`stream` load](/docs/pages#data-that-can-come-later) is the opposite: the page goes out without it, and its answer follows like an `{{#await}}` block's.

If the render fails or times out after the top was sent, the rest of the plain page follows it, and the page builds in the browser as it would without server rendering.

These pages are sent with `X-Accel-Buffering: no`, so nginx passes the top on instead of holding it until the page is complete. A proxy or CDN that buffers whole responses some other way holds it back. The page still works, it just loses the head start.

## Slow data: `{{#await}}`

The page waits for `needs` and `prefetch` before it is sent. Data in an `{{#await}}` block doesn't hold it up: the page goes out with the block's loading branch, and the block's content follows on the same response as soon as its promise settles. Use it for the parts of a page that are slow and not needed first:

```tyx title="app/pages/Dashboard.tyx"
page Dashboard

needs
  Auth

action
  stats() {
    return useApi("/api/stats")
  }

template
  <h1>Hello {{ Auth.user.name }}</h1>
{{#await stats()}}
  <p>Loading the numbers…</p>
{{#then res}}
  <p>{{ res.data.orders }} orders this week</p>
{{#catch error}}
  <p>The numbers aren't available.</p>
{{/await}}
```

The visitor sees the greeting and "Loading the numbers…" right away, then the numbers as soon as `/api/stats` answers, all before any script has run. When the scripts start, the block keeps what it shows: the browser takes the server's result and doesn't call `/api/stats` again.

Blocks get until a little before `TYLIX_RENDER_TIMEOUT_MS`. One that's still waiting then stays on its loading branch and finishes in the browser. The page becomes interactive once the last block is in or that time is up.

A block's result has to survive the trip to the browser: plain objects and arrays, strings, numbers, dates, `Map`, `Set` and errors do. When it doesn't (a class instance), the block starts over in the browser.

## Lazy components

A [`lazy` component](/docs/components#lazy-components) is rendered by the server like any other, so its content is in the HTML. In the browser it stays plain HTML when the page starts: its buttons and inputs do nothing, and its `onMount` doesn't run. When it comes within 200 pixels of the screen, the browser takes over the HTML the server sent, the same way it does the page. A page with a heavy component far down becomes interactive sooner, because that component isn't hydrated until someone scrolls to it.

Its `{{#await}}` blocks stream in like the page's.

## Values only the browser has

On the server, `localStorage` and `sessionStorage` are empty, `matchMedia` matches nothing and the window is 1280 by 800 pixels. `navigator.language` and `navigator.userAgent` are the visitor's.

A capability's `init` runs again in the browser once the page is on screen. So a `Theme` that reads `localStorage` renders light on the server, then switches to the saved mode in the browser, like any other state change.

Don't read the clock, `Math.random()` or browser-only values directly in the template or in `state`. If the browser builds a different page than the server sent, it throws the server's HTML away and renders the page again. The page still works; it only loses the head start. In development the console says what differed, and [Tylix DevTools](/docs/editor-and-devtools) shows for each page whether the server's HTML was kept.

## When pages aren't rendered on the server

The plain page is sent when:

- the page is opened by client navigation (it's built in the browser, as before)
- the request is a `fetch`, not a browser loading the page
- the render throws, redirects (assigns `location`), or takes longer than `TYLIX_RENDER_TIMEOUT_MS` (2000 ms by default). The error is logged. The top of the page has already gone out by then, so the rest of the plain page follows it.

A server-rendered page is sent with `Cache-Control: private, no-cache`, because it can hold the visitor's own data. A shared cache or CDN won't keep it.

## Rendering less often

Two ways to answer a page without rendering it for each visitor:

- **Kept on the server.** A route rule `cache: { server: "30s", stale: "5m" }` renders a page once and answers everybody who isn't signed in from the app's store.
- **Prerendered.** Pages that load nothing and are the same for everybody are rendered by `npx tylix build`. `meta` / `prerender false` turns that off for a page.

In production, both send an `ETag`, so a browser that has the page gets a `304`. [Performance & scaling](/docs/performance#pages-rendered-once) has the rules and the numbers.

Each render runs in its own isolated context, so nothing from one visitor's render reaches another's. A render can make at most 32 API calls.

## On Rust and Go

The Rust and Go backends render pages with Node, in a pool of worker processes they start and supervise, as they do for [React, Vue, Svelte and Angular](/docs/frontends). The settings are the same:

| Variable | Default | |
| --- | --- | --- |
| `TYLIX_NODE` | `node` | Node 22 or newer |
| `TYLIX_RENDER_WORKERS` | half the CPUs | Workers in the pool |
| `TYLIX_RENDER_TIMEOUT_MS` | `2000` | Per render |
| `TYLIX_RENDER_MAX_RENDERS` | `10000` | Renders before a worker is replaced |
| `TYLIX_RENDER_MAX_RSS` | none | Memory above which a worker is replaced, e.g. `512M` |

Pages render in a [sandbox](/docs/security#the-render-sandbox) there. A page that reads files of the app while it renders, such as `content/`, needs `TYLIX_RENDER_ALLOW_READ=content`.

The workers need `node_modules` on the server, with the same `@tylix/compiler` version that built the pages. If no worker is ready, pages are sent plain and still work. `tylix doctor` checks Node, the build and the worker.
