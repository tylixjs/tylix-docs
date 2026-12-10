---
title: Routing & layouts
description: The file is the route. Dynamic segments, layouts, the not-found page and the loading indicator.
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

The closest layout wins. A page in `app/pages/admin/` uses `app/pages/admin/_layout.tyx` if there is one, never that and the root layout together.

## Moving between pages

Every page loads two shared files, the runtime and your app's components. Their names change only when their contents do, so the browser downloads them once and keeps them. `tylix build` compresses them with brotli and gzip ahead of time.

### Client navigation

Turn on client navigation and links stop reloading the page:

```ts title="tylix.config.ts"
export default defineConfig({
  navigation: "client",
});
```

A click on a link to another page fetches it and swaps it in. The current page stays on screen until the new page's `needs` and `prefetch` data is ready. Then the old page goes, and its `onDestroy` runs. A layout both pages use stays mounted, keeping its state, and so do your capabilities. The title, the address bar, back and forward, and the scroll position behave as on a normal load. Hovering a link fetches the page early.

A link still loads normally when:

- it opens in a new tab or window: `target`, a modifier key, or `download`
- it has `data-tylix-reload` or `rel="external"`
- it points elsewhere: another site, `/api/...`, or a file such as `/report.pdf`
- the next page has a `permissions` block, or answers with an error
- you deployed since the page loaded: the next page uses other shared files

To navigate from code, call `navigateTo("/posts/42")`. Pass `{ replace: true }` to replace the current history entry. Without client navigation, it loads the page.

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

## Not found

`app/pages/_not-found.tyx` renders, with a 404 status, for any URL that matches no page. It's never a route itself.

## Loading indicator

`app/loading.tyx` shows while a page makes requests (`useApi`, capabilities, `prefetch`). Tylix gives it one prop, `loading`:

| Field | |
| --- | --- |
| `loading.active` | Requests in flight |
| `loading.progress` | 0 to 100 |
| `loading.visible` | `true` while something is loading |

Pages also get a branded loading screen while they start. It waits 150ms before showing, so fast loads never flash it.
