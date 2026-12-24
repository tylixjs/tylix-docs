---
title: Editor & DevTools
description: A VS Code extension and language server for .tyx, error pages and an overlay that point at the exact line, and a browser panel to inspect live state.
---

## VS Code

Install **Tylix (.tyx)** (`tylix.tyx-language`) from the Extensions view. It adds:

- Highlighting and snippets for `.tyx` files.
- A language server with errors as you type, type checking, hover, go to definition and an outline.
- Completion that knows types: the members of any expression, also of a loop's items, and your capabilities and components, imported or not. A function shows its parameters while you type them.
- Find references and rename, across files, and quick fixes.
- API routes: `useApi("…")` and `load` complete your routes, and go to definition opens the route that answers, in Node, Rust and Go code.
- Warnings for a name in a template that nothing declares, and for a component tag that no component has.
- Formatting. It sets indentation and blank lines, and never joins or splits a line. `tylix.format.markup` chooses whether `{{#if}}` and `{{#each}}` tags are `nested` or `flush` with the margin; by default it follows the file.
- Errors of a Rust or Go backend when you open or save one of its files. They stay off next to rust-analyzer or the Go extension; `tylix.diagnostics.backend` changes that.
- Route IDs: inside `href("…")`, `navigateTo("…")`, `router.navigate("…")` and `{ to: "…" }`, it completes your pages' route IDs, or their paths after a `/`. Hover shows the route's path and file, and go to definition opens the page. An unknown ID says so on hover.
- The **Tylix Dark** and **Tylix Light** color themes. The code on this site uses them.
- A Tylix file icon, and an icon theme for files and folders: `pages`, `components`, `capabilities`, `controllers`, `models` and more, and those of 26 other languages and frameworks.

## Other editors

`@tylix/language-server` runs over stdio:

```bash
tylix-language-server --stdio
```

Its README covers Neovim and Helix setup. Files that don't start with `page`, `component` or `capability` are left alone.

## Error pages and the error overlay

Everything here is for development: under `npx tylix dev`, or with `APP_DEBUG=true`. In production, visitors only ever see your error pages (`app/pages/errors/*.tyx`) or `{ "error": ... }`, never a message, a file or a stack.

### Compile errors

A compile error opens a page showing:

- the failing file (the component or capability itself, not the page that used it);
- the line and column, underlined in the code around it;
- every other problem in that file;
- **Copy details** (Markdown, ready for an issue or a chat) and **Open in editor**.

It reloads by itself when you save a fix.

### Errors in the browser

When something throws while the page runs, an overlay opens at the top of the page. Your app keeps running under it. It shows:

- the message and the error type;
- **Where it happened**: the `.tyx`, `.tsx`, `.vue` or `.svelte` file and line, with the code around it and an **Open in editor** link;
- the stack, with your own code first (**Show all** adds framework frames).

This covers uncaught errors, unhandled rejections, and errors in templates, event handlers, actions, effects and `onMount`. For `.tyx` pages it points at the line in the `.tyx` file: the expression, handler or statement in the page or component that threw, not the compiled JavaScript. For React, Vue, Svelte and Angular apps it follows Vite's source maps to your source file.

An error caught by `{{#try}}` shows the fallback, and does not open the overlay.

Several errors are kept: step through them with **‹ ›**. A repeat of the same error counts up instead of adding another. **–** shrinks the overlay to a pill in the corner, and **✕** clears it. It follows your light or dark setting.

### Server errors

When an API call made with `useApi` or the typed client gets a 500, the overlay shows the server's error too: the request (`GET /api/stats`), the message, the line in your route or handler with its code, and the server stack. A page request that crashes on the server gets the same details as a full page.

This works the same on every backend:

| Backend | Where the error is placed |
|---|---|
| Node | the line that threw, in your route, controller or model |
| Rust | the line of the `?` or `Error::internal` that returned the error, or the line that panicked |
| Go | the line that panicked; for a returned error, the handler that returned it, or the line it was created on if the error carries a stack (`github.com/pkg/errors`, `cockroachdb/errors` and others with a `StackTrace()` method) |

Rust and Go servers add the details to the `500` only when `APP_DEBUG=true` (`npx tylix dev` sets it). `tylix dev` then adds the code around the line and the request.

## Tylix DevTools

A Chrome and Firefox extension (Chrome Web Store: *Tylix DevTools*). It adds a **Tylix** panel that shows the live page, layout, components and capabilities. You can:

- edit state and watch the page update;
- run actions;
- highlight a component on the page;
- follow client navigation: each page change with how long it took, the pages prefetched on hover, and why a link loaded the whole document instead (another deploy, an error).
- with [server rendering](/docs/server-rendering), see whether the browser kept the server's HTML or rendered the page again, and why.

The **Routes** section shows the router's view:

- the page on screen: its route ID, path and layout chain, outermost first;
- the prefetch hit rate: how many navigations found their page already fetched on hover;
- every route, in match order, with the current one marked.

With the router engine (and on React, Vue, Svelte and Angular apps on the Tylix router), each navigation also lists:

- its timings (fetch, prepare, show);
- its route ID;
- the guard's answer: allowed, forbidden, or sent to sign in.

A redirect shows where it went.

Two buttons help reproduce a bug:

- **Snapshot** copies the URL, the route and the page's state as JSON. **Restore** goes back to it, after a reload or from a snapshot someone sent you. State fields are set as they were; data from a `load` is fetched again.
- **Replay navigations** runs the page changes recorded so far again, through real link clicks, and times each one.

It works on pages served by `npx tylix dev`, `.tyx` pages and hosted frontends alike, and asks for no site permissions. Production pages don't install the hook it uses.

### Server timing

With server rendering, the server answers each page change's data request (`/_tylix/nav`) with a `Server-Timing` header, on Node, Rust and Go: `page` is building the page, `render` is running it with its API calls. Open the request in the browser's Network panel and look at its **Timing** tab.
