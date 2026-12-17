---
title: Coming from React Router
description: How React Router's routes, hooks, nested routes, loaders and protected routes map to the Tylix router, and how tylix upgrade moves an app over.
---

The Tylix router replaces a route list with a folder. Every file in `app/views/pages` is a page, and its path is its URL. The server reads the same folder, so it knows your pages before any JavaScript runs. It answers unknown URLs with a 404, redirects guests away from private pages before sending HTML, and renders the right page on the server. The rules are the same for every frontend and backend. See [React, Vue, Svelte & Angular](/docs/frontends#pages-and-routing) for the full picture.

## Move an app with `tylix upgrade`

Apps made before Tylix 3.0 route with React Router in `app/views/AppRoutes.jsx` (or `.tsx`). One command reads that file and moves each routed component to its page file:

```bash
npx tylix upgrade           # shows the plan, writes nothing
npx tylix upgrade --write   # moves the files and fixes every import
```

```
Would move the routes of app/views/AppRoutes.jsx (react) to folder pages:
  /                      app/views/pages/Home.jsx → app/views/pages/Index.jsx
  /posts/:id             app/views/pages/PostDetail.jsx → app/views/pages/posts/[id].jsx
  /dashboard             app/views/pages/Dashboard.jsx → app/views/pages/dashboard.jsx
  not found              app/views/pages/NotFound.jsx → app/views/pages/_not-found.jsx
  meta {"auth":true} in app/views/pages/dashboard.jsx
  layout: app/views/pages/_layout.jsx re-exports app/views/components/Layout.jsx
```

After `--write`, the app still runs on React Router: imports are updated, `AppRoutes.jsx` included. The command then lists what it couldn't do for you, such as a provider that wrapped one route, and the last two steps of the switch. You create the router in your entry file, then set `frontend: { router: "tylix" }` in `tylix.config`. It also lists every React Router import and what it becomes. Commit before `--write`, so the moves are easy to review. `npx tylix router:compat` prints the same plan page by page.

## Routes are files

| React Router | Tylix |
| --- | --- |
| `<Route path="/" element={<Home />} />` | `pages/Index.jsx` |
| `<Route path="/about" …>` | `pages/about.jsx` |
| `<Route path="/posts/:id" …>` | `pages/posts/[id].jsx` |
| `<Route index …>` inside `/posts` | `pages/posts/Index.jsx` |
| `<Route path="*" …>` | `pages/_not-found.jsx` |
| a layout route with `<Outlet />` | `pages/_layout.jsx` with `<Outlet />` |
| a pathless route that groups pages | a `_name` folder: `pages/_marketing/pricing.jsx` is `/pricing` |
| `lazy` / `React.lazy` per route | nothing to do: each page is its own chunk |

URLs are lowercase, so name files in kebab-case (`forgot-password.jsx`). `Index` is the folder's own page. A file starting with `_` is a layout, a not-found page or a group. Components that aren't pages go in `pages/components/` or outside `pages`. Optional segments (`:id?`), splats (`*` after a path), and regular expressions have no file form. Use two pages or a search param instead.

## Nested routes are nested layouts

React Router nests every child route in its parent's `<Outlet />`. With the Tylix router, the nearest `_layout` wraps a page, and a layout nests inside the one above only when it says so:

```jsx title="app/views/pages/dashboard/_layout.jsx"
import { Outlet } from "@tylix/router/react";

export const meta = { nested: true };

export default function DashboardLayout() {
  return (
    <section className="dashboard">
      <DashboardNav />
      <Outlet />
    </section>
  );
}
```

A page in `pages/dashboard/` renders in `pages/_layout.jsx`, then in this layout. Between two dashboard pages, both layouts stay mounted with their state.

## Hooks and components

Import them from `@tylix/router/react`:

| React Router | Tylix |
| --- | --- |
| `<Link to>`, `<NavLink>`, `<Navigate>` | the same names. `to` also takes a route ID: `<Link to="posts.$id" params={{ id: 7 }}>` |
| `useNavigate()` | `useNavigate()`, with paths or route IDs |
| `useParams()` | `useParams()`, typed per page: `useParams<'posts.$id'>()` |
| `useSearchParams()` | `useSearch()`: typed values with defaults from the page's `search` rules, and `setSearch()` |
| `useLocation()` | `useLocation()` |
| `useBlocker()` | `useBlocker(dirty)` |
| `<BrowserRouter>` / `createBrowserRouter` | `createRouter({ pages: pages(import.meta.glob('./pages/**/*')) })` and `<RouterProvider>` |
| `<StaticRouter>` on the server | `createRouter({ url })` |

Route IDs come from files: `posts/[id].jsx` is `posts.$id`. `app/views/router.generated.ts` types every link, so a typo in a route ID or a missing param is a type error. See [typed routes](/docs/frontends#typed-routes).

## Loaders and actions

A page loads its data with `useApi` from `@tylix/react`. With server rendering, the server runs those calls before it sends the HTML. To have data ready before the page shows, as with a loader, export `needs`:

```jsx title="app/views/pages/posts/[id].jsx"
import { useRouteData } from "@tylix/router/react";

export const needs = ({ params }) => ({ post: `/api/posts/${params.id}` });

export default function Post() {
  const { post } = useRouteData(); // { ok, status, data, error }
  if (!post.ok) return <p>{post.error}</p>;
  return <h1>{post.data.title}</h1>;
}
```

`needs` returns one URL, a list, or an object of them, and `useRouteData()` gives the results in the same shape.

Writes go through `api.post()` and the other methods, which send the session and refresh it when it expires. There is no form-action equivalent. See [loading data](/docs/frontends#loading-data).

## Protected routes

A `<RequireAuth>` wrapper becomes one line in the page:

```jsx
export const meta = { auth: true };           // guests go to /login?next=…
export const meta = { permissions: ["posts.create"] };
export const meta = { guest: true };          // login and register pages
```

The server checks `meta` before it sends any HTML, so private markup never reaches a guest. The router checks it again on every navigation. `tylix upgrade` turns `RequireAuth` and `GuestOnly` wrappers into this `meta` for you.

## What else you get

- `npx tylix routes` lists every page and API route in match order. `routes:explain /posts/7` says which page answers a URL and why.
- `router.redirects` in `tylix.config` sends old URLs on, on the server, before any page renders.
- Links prefetch on hover, Back restores the scroll position, and focus moves to the new page.
- The **Tylix** DevTools panel shows the route table, the page's route and layout chain, and each navigation's timings. See [Editor & DevTools](/docs/editor-and-devtools#tylix-devtools).
