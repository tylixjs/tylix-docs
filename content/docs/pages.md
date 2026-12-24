---
title: Pages
description: A .tyx page holds its state, derived values, actions, lifecycle and template in one file, compiled to direct DOM updates without a virtual DOM.
---

A page starts with `page <Name>`, then lists its sections. Only `template` is required.

```tyx title="app/pages/Todos.tyx"
page Todos

import TodoItem from "./components/TodoItem"

title "Todos"

uses
  Auth

state
  todos: []
  draft: ""

computed
  remaining() {
    return this.todos.filter(t => not t.done).length
  }

action
  async add() {
    const result = await postApi("todos", { title: this.draft })
    if result.ok {
      this.todos.push(result.data.data)
      this.draft = ""
    }
  }

onMount
  async {
    const result = await getApi("todos")
    this.todos = result.data.data
  }

template
  <form onsubmit.prevent="{{ add() }}">
    <input bind:value="{{ draft }}" placeholder="What needs doing?" />
  </form>
  <p>{{ remaining }} left, signed in as {{ Auth.user.name }}</p>
{{#each todo in todos}}
  <TodoItem todo="{{ todo }}" />
{{/each}}
```

## Sections

| Section | What it holds |
| --- | --- |
| `import` | Components from files (`./components/Card`) or packages (`{ IconPlus } from "tylix-icons"`) |
| `title` | The document title, e.g. `title "Dashboard"`, or one that follows the page: `title "{{ post.data.title }} · Blog"`. See [title and head tags](#title-and-head-tags) |
| `head` | `<meta>` and `<link>` tags for the document head, kept up to date. See [title and head tags](#title-and-head-tags) |
| `props` | Values passed in: route parameters on a page, attributes on a component |
| `uses` | [Capabilities](/docs/capabilities) the page reads, such as `Auth` or `Theme` |
| `needs` | Capabilities whose `init` must finish before `onMount` runs |
| `background` | Capabilities to start loading without waiting for them |
| `permissions` | Permission names the viewer must have, e.g. `posts.view` |
| `state` | Reactive fields with their initial values |
| `load` | Data from the API, loaded before the page renders. See [loading data](#loading-data) |
| `computed` | Getters derived from state, cached until what they read changes |
| `watch` | Code that runs when a value changes. See [watching values](#watching-values) |
| `provide` / `inject` | Values shared with the components below. See [components](/docs/components#provide-and-inject) |
| `form` | Fields with their rules, checked as the visitor types and sent with `submit`. See [forms](/docs/forms) |
| `action` | Methods, used by the template and by each other |
| `onMount` | Runs in the browser once the page is on screen. Never on the server, so with [server rendering](/docs/server-rendering) load first-paint data with `load` instead |
| `onDestroy` | Runs when a component is removed. See [components](/docs/components#cleaning-up) |
| `template` | The markup. See [template syntax](/docs/templates) |
| `style` | CSS for this page. `style scoped` applies it only to this page's own elements. See [scoped styles](/docs/components#scoped-styles) |

## State

Each line is `name: initial value`. Assigning to `this.name` in an action updates every place in the template that reads it, and nothing else.

```tyx
state
  count: 0
  user: null
  filters: { status: "open", tags: [] }
```

Objects and arrays are reactive too: `this.todos.push(todo)` and `this.filters.status = "done"` both update the page.

### Keeping state across reloads

End a line with `persist` to keep the value in the browser's `localStorage`, or with `persist session` to keep it in `sessionStorage` (until the tab closes):

```tyx
state
  draft: "" persist
  filters: { status: "open", tags: [] } persist session
  sidebarOpen: true persist
```

- The value is saved as JSON whenever it changes, including changes inside it (`this.filters.tags.push(tag)`). When the page or component is made again, it starts from the saved value instead of the initial one.
- The key is `tylix:<Name>.<field>`, for example `tylix:Notes.draft`. Every instance of a component shares it, so all rows of a list with a `persist` field show the same value.
- With [server rendering](/docs/server-rendering), the server renders the initial value, because it can't see the browser's storage. The browser takes that HTML over, then reads the saved value and updates the page. [Loads](#loading-data) whose URL reads the field load again.
- If the storage is blocked or full, or the saved text isn't JSON, the page keeps working with the initial value. If you change a field's shape, old saved values come back as they were, so rename the field to start fresh.
- Only a page's or component's own `state` can persist. A [capability](/docs/capabilities) keeps its state itself: save it from an action.
- Storage is readable by any script on your origin. Don't persist tokens or other secrets.

## Computed values

A computed value is a function that returns something derived from state. The template reads it like a field: `{{ remaining }}`, not `{{ remaining() }}`.

```tyx
computed
  visible() {
    return this.todos.filter(t => this.query is "" or t.title has this.query)
  }
```

A computed value is worked out the first time something reads it and kept until state it read changes, so a template that shows `{{ visible.length }}` and loops over `visible` filters once. It only follows reactive state: one that reads nothing reactive (`Date.now()`, say) is worked out on every read instead.

## Watching values

A `watch` entry runs code when a value changes. Name a state field, prop, computed value or capability, or a path into one:

```tyx
watch
  query(value, old) {
    this.results = (await getApi(`search?q=${value}`)).data
  }

  filters.status {
    this.page = 1
  }

  Auth.user {
    this.drafts = []
  }
```

- It doesn't run for the value the page starts with, only when it changes afterwards. The handler gets the new value and the old one; both are optional.
- It runs once per update: an action that changes `query` three times runs it once, with the last value, after the page has been updated.
- It runs in the browser only, from the moment the page or component is on screen, and stops when the component is removed. With [server rendering](/docs/server-rendering) the browser taking over the page doesn't run it.
- A change means a different value (`===`). Changing something inside an object or list you watch is not a change of the object itself: watch `filters.status`, not `filters`, and `todos.length` to hear about added or removed items.
- A capability listed in `uses` may still be loading when the page appears, so a watch on it also runs when it has loaded. List it in `needs` to start from the loaded value.
- Watches run in the order they're written. What a handler changes is one update too, and a handler that changes what another watch watches runs that one next.

## Actions

Actions are methods. They can be `async`, call each other through `this`, and be called from the template.

```tyx
action
  toggle(todo) {
    todo.done = not todo.done
  }

  async remove(todo) {
    await deleteApi(`todos/${todo.id}`)
    this.todos = this.todos.filter(t => t.id is not todo.id)
  }
```

## Readable operators

`.tyx` scripts are JavaScript or TypeScript, with a few words you can use in place of symbols:

| Write | Means |
| --- | --- |
| `a is b` / `a is not b` | `a === b` / `a !== b` |
| `not a` | `!a` |
| `a and b` / `a or b` | `a && b` / `a \|\| b` |
| `list has x` | the list or string contains `x` |
| `if cond { … }` | `if (cond) { … }`, with no parentheses needed |

The symbols work too, so you can use whichever reads better.

## Loading data

A `load` section names the data a page shows and where it comes from. Each entry is a GET of your API:

```tyx title="app/pages/posts/[id].tyx"
page Post

props
  id: string

state
  sort: "new"

load
  post(Post): GET `/api/posts/${this.id}`
  comments: GET `/api/posts/${this.id}/comments?sort=${this.sort}`

template
{{#if post.status is 404}}
  <h1>Post not found</h1>
{{#else if post.error}}
  <p role="alert">{{ post.error }} <button onclick="{{ post.refresh() }}">Try again</button></p>
{{#else}}
  <h1>{{ post.data.title }}</h1>
  <select bind:value="{{ sort }}"><option>new</option><option>top</option></select>
  <ul class="{{ comments.loading ? 'faded' : '' }}">
{{#each c in comments.data key c.id}}
    <li>{{ c.body }}</li>
{{/each}}
  </ul>
{{/if}}
```

Each name gives what the request answered, in the same shape as [`useApi`](#calling-the-api):

| Member | What it is |
| --- | --- |
| `data` | The answer's JSON. On a failure, what the server sent (often `null`) |
| `ok` | The answer was a 2xx |
| `status` | The HTTP status (`0` if the server couldn't be reached) |
| `error` | The failure's message, or `null` |
| `loading` | A load is under way. `data` keeps the last answer meanwhile |
| `refresh()` | Loads the URL again. Resolves when the answer is in |

How it loads:

- A page waits for its loads before it renders, after its `needs`, all at once. With [server rendering](/docs/server-rendering) they run on the server, the data is in the HTML, and the browser starts from the server's answers without fetching them again. During [client navigation](/docs/routing) the current page stays up until they're in.
- A component renders at once with `loading` true, then fills in. With server rendering it's rendered with its data too.
- The URL is any expression: a string, or a template literal reading props, state and capabilities with `this.`. In the browser, when something it reads changes, the data is loaded again. An answer to an older URL is dropped, so fast typing in a search box shows the last search.
- A URL of `null`, `undefined` or `false` loads nothing: `` GET this.id ? `/api/posts/${this.id}` : null ``.
- `GET` is optional. `load` only reads: send POST, PUT and DELETE from an action with `useApi`, then call `refresh()`.
- `post(Post)` types `data` for the [type checker](/docs/editor-and-devtools); without a type it is `any`.

```tyx
action
  async remove(c) {
    await deleteApi(`/api/comments/${c.id}`)
    await this.comments.refresh()
  }
```

### When the page can't do without it

Add `required` to a page's load when the page is meaningless without its data. A failed answer then becomes the page's answer, so the template only has to handle success:

```tyx
load
  post(Post): GET `/api/posts/${this.id}` required
  comments: GET `/api/posts/${this.id}/comments`

template
  <h1>{{ post.data.title }}</h1>
```

| The load answers | With server rendering | Without it |
| --- | --- | --- |
| 404 or 410 | The response is that status with your error page (`app/pages/errors/404.tyx`, ...), as if the route had called `abort(404, message)` | The [not-found page](/docs/routing#not-found) |
| Another 4xx or a 5xx | That status with your error page. A 4xx shows the API's `error` message; a 5xx shows only the reference, as for any server error | The page renders, and `post.error` and `post.status` say what happened |

- The server sends nothing until a required load is in, not even the top of the document, because the answer may be an error page. Pages without `required` still stream their top at once.
- During [client navigation](/docs/routing), a 404 or 410 shows the not-found page and any other error reloads the address, so the server can answer it.
- A load without `required` never changes the answer: `comments` above may fail, and the page shows the post anyway.
- `required` works only on a page's own loads. A component can't decide the page's status, so in a component it's a compile error: check `.error` or `.status` there instead.

### Data that can come later

Add `stream` to a load the page can show without, such as recommendations or a slow count. Nothing waits for it: the page renders with `loading` true, then fills in.

```tyx
load
  post(Post): GET `/api/posts/${this.id}`
  related: GET `/api/posts/${this.id}/related` stream

template
  <article>{{ post.data.body }}</article>
{{#if related.loading}}
  <p class="muted">Finding related posts…</p>
{{#else}}
  <ul>{{#each r in related.data key r.id}}<li>{{ r.title }}</li>{{/each}}</ul>
{{/if}}
```

- With [server rendering](/docs/server-rendering), the page goes out without waiting for the streamed load. The server loads it at the same time, sends the answer later in the same response, and the browser fills it in from there without asking the API again. If the answer isn't in before the render timeout, the browser loads it itself.
- The HTML has the loading state, so search engines and link previews don't see streamed data. Stream only what can wait.
- `stream` and `required` don't go together: `required` waits for the answer to decide the page's status.

### Keeping it fresh

`every` loads the data again on a schedule while the page is up:

```tyx
load
  orders: GET "/api/orders?status=open" every 30s
```

- It loads only while the tab is visible. When the visitor comes back to a tab after at least that long, it loads at once.
- A tick is skipped while a load is under way, or right after one (a `refresh()`, or a new URL).
- `loading` is true during each load and `data` keeps the last answer, so show a spinner only when there's no data yet: `{{#if orders.loading && !orders.data}}`.
- The time is a number with `ms`, `s`, `m` or `h`, at least `1s`. Options go in any order: `every 30s stream` works too.
- It stops when the page or component goes away.

## Title and head tags

A title with `{{ }}` parts follows the page, and a `head` section adds `<meta>` and `<link>` tags to the document:

```tyx title="app/pages/posts/[id].tyx"
page Post

title "{{ post.data.title }} · Blog"

head
  <meta name="description" content="{{ post.data.excerpt }}">
  <meta property="og:title" content="{{ post.data.title }}">
  <meta property="og:type" content="article">
{{#if post.data.cover}}
  <meta property="og:image" content="{{ post.data.cover }}">
{{/if}}
  <link rel="canonical" href="{{ `https://example.com/posts/${post.data.id}` }}">

props
  id: string

load
  post: GET `/api/posts/${this.id}`

template
  <h1>{{ post.data.title }}</h1>
```

- The `{{ }}` parts read the page like its template does: props, state, `load` data, capabilities, without `this.`.
- Both update when what they read changes, and are replaced when you [navigate](/docs/routing) to another page: a page without a `head` section leaves no tags behind.
- With [server rendering](/docs/server-rendering) the server puts the title and the tags in the HTML, so link previews and search engines see them. The top of the document still goes out before the page's data, up to `<title>`.
- Without server rendering, the document has the title's own text (`Blog` here; for `title "{{ post.ok ? post.data.title : 'Post' }}"`, `Post`) and the `head` tags that have no `{{ }}`, until the page renders.
- Only `<meta>` and `<link>` go in `head`, also inside `{{#if}}` and `{{#each}}`. Write `head` before `template`. Tags for every page (fonts, icons) belong in `app/head.html`.

## Calling the API

Pages have `useApi(url, options)` plus the shorthands `getApi`, `postApi`, `putApi` and `deleteApi`. Each returns `{ ok, status, data, error }` and never throws.

```tyx
const result = await useApi("/api/me")
if result.ok {
  this.user = result.data
} else if result.status is 401 {
  window.location.href = "/login"
}
```

A signed-in visitor stays signed in: when the access token has run out, `useApi` renews the session and sends the request again, so a 401 means there is no session left. (Before 3.3.2 it didn't, and people were signed out after 15 minutes.) If a 401 of your API means something else, turn that off:

```tyx
const result = await useApi("/api/vault/open", { method: "POST", body: { pin: this.pin }, refresh: false })
```

> [!TIP]
> In TypeScript projects, `npx tylix dev` writes `app/types/api.d.ts` from your routes, so these calls are typed. See [Typed API client](/docs/js/typed-api-client).
