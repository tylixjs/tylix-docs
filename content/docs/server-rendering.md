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
- `{{#await}}` blocks whose data arrives in time
- components, layouts, `{{#each}}`, `{{#if}}` and `{{@html}}`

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

## Values only the browser has

On the server, `localStorage` and `sessionStorage` are empty, `matchMedia` matches nothing and the window is 1280 by 800 pixels. `navigator.language` and `navigator.userAgent` are the visitor's.

A capability's `init` runs again in the browser once the page is on screen. So a `Theme` that reads `localStorage` renders light on the server, then switches to the saved mode in the browser, like any other state change.

Don't read the clock, `Math.random()` or browser-only values directly in the template or in `state`. If the browser builds a different page than the server sent, it throws the server's HTML away and renders the page again. The page still works; it only loses the head start. In development the console says what differed, and [Tylix DevTools](/docs/editor-and-devtools) shows for each page whether the server's HTML was kept.

## When pages aren't rendered on the server

The plain page is sent when:

- the page is opened by client navigation (it's built in the browser, as before)
- the request is a `fetch`, not a browser loading the page
- the render throws, redirects (assigns `location`), or takes longer than `TYLIX_RENDER_TIMEOUT_MS` (2000 ms by default). The error is logged.

A server-rendered page is sent with `Cache-Control: private, no-cache`, because it can hold the visitor's own data. A shared cache or CDN won't keep it.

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

The workers need `node_modules` on the server, with the same `@tylix/compiler` version that built the pages. If no worker is ready, pages are sent plain and still work. `tylix doctor` checks Node, the build and the worker.
