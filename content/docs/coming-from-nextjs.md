---
title: Coming from Next.js
description: How Next.js file routing, layouts, groups, private folders, loading and not-found files map to the Tylix router. One folder rule is different.
---

Tylix routes by files, as Next.js does: every file in `app/views/pages` is a page (`app/pages` for `.tyx` pages), and its path is its URL. Most of what you know carries over. The two differences you'll hit first: layouts nest only when they say so, and a folder starting with `_` is a route group, not a private folder.

## Files

| Next.js (App Router) | Tylix |
| --- | --- |
| `app/page.tsx` | `pages/Index.tsx` |
| `app/about/page.tsx` | `pages/about.tsx` |
| `app/blog/[slug]/page.tsx` | `pages/blog/[slug].tsx` |
| `app/blog/page.tsx` | `pages/blog/Index.tsx` |
| `app/layout.tsx` | `pages/_layout.tsx` |
| `app/dashboard/layout.tsx` | `pages/dashboard/_layout.tsx` with `meta = { nested: true }` |
| `app/(marketing)/pricing/page.tsx` | `pages/_marketing/pricing.tsx` |
| `app/_components/Button.tsx` (private) | `pages/components/Button.tsx`, or anywhere outside `pages` |
| `app/not-found.tsx` | `pages/_not-found.tsx` |
| `app/error.tsx` | `pages/errors/404.tsx`, `4xx.tsx`, `5xx.tsx` |
| `app/loading.tsx` | `_loading.tyx` per folder, for `.tyx` pages |
| `app/api/posts/route.ts` | an API route on your backend, in `app/routes` |

Each page is one file, not a folder holding a `page.tsx`. URLs are lowercase, so name files in kebab-case. `Index` is the folder's own page. Catch-all segments (`[...slug]`) and optional ones (`[[...slug]]`) have no form yet. Use a search param, or a page per depth.

## `_folder` is a group, not a private folder

In Next.js, `_components/` keeps a folder out of routing, and `(marketing)/` groups pages without changing their URLs. Tylix has one rule for both: a folder whose name starts with `_` is a **group**. Its pages are routes, and the folder adds nothing to their URLs or route IDs:

| File | URL |
| --- | --- |
| `pages/_marketing/_layout.tsx` | (the layout for the group) |
| `pages/_marketing/pricing.tsx` | `/pricing` |
| `pages/_app/settings/Index.tsx` | `/settings` |

Files that aren't pages go in a `components/` folder (`pages/components/` or `pages/blog/components/`), which never holds routes. If you copy a Next.js `_components/` folder as it is, its files become pages. `tylix routes` shows them, and `tylix routes:check` reports two pages with the same URL.

Groups use `_name` because `(name)` has to be quoted in most shells.

## Layouts nest only when they say so

Next.js nests every layout inside its parent. In Tylix, the nearest `_layout` wraps a page on its own, unless it exports `meta = { nested: true }`:

```tsx title="app/views/pages/dashboard/_layout.tsx"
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

Each layout renders `<Outlet />` where Next.js puts `{children}`. Vue uses `<RouterView />`, Svelte `{@render children()}`, Angular `injectOutlet()`. Moving between two pages that share layouts keeps those layouts mounted, as in Next.js. In `.tyx`, write `meta` / `nested true` in the layout, and the page renders where the layout has `data-tylix-slot`. See [nested layouts](/docs/routing#nested-layouts).

## Navigation

| Next.js | Tylix (`@tylix/router/react`) |
| --- | --- |
| `<Link href>` from `next/link` | `<Link to>`. `to` takes a path or a route ID: `<Link to="blog.$slug" params={{ slug }}>` |
| `useRouter().push()` | `useNavigate()` |
| `usePathname()` | `useLocation().pathname` |
| `useParams()` | `useParams()`, typed per page |
| `useSearchParams()` | `useSearch()`: typed values with defaults, and `setSearch()` |
| `redirect()` in a component | `<Navigate to>` |
| `redirects` in `next.config.js` | `router.redirects` in `tylix.config` |
| `middleware.ts` for sign-in checks | `export const meta = { auth: true }` or `{ permissions: [...] }` in the page |

Links prefetch on hover. Back restores the scroll position. `app/views/router.generated.ts` types every route ID and its params, so a broken link is a type error.

## Data

There are no server components. A page reads the API with `useApi` from your framework's Tylix package. With server rendering on, the server runs those calls for the visitor and sends the HTML with the data already in it. The browser doesn't ask again. To load data before the page shows, export `needs` and read it with `useRouteData()`. See [loading data](/docs/frontends#loading-data).

The API lives in your backend (Node, Rust or Go), not next to the pages. Its routes are typed for the frontend: `tylix dev` writes the types on every save. See the [typed API client](/docs/js/typed-api-client).

## What else you get

- `npx tylix routes` lists every page and API route, in match order. `routes:explain <url>` says which page answers a URL and why.
- Guests are redirected before any HTML is sent, on every backend.
- The **Tylix** DevTools panel shows the route table, the current page's route and layouts, and each navigation's timings. See [Editor & DevTools](/docs/editor-and-devtools#tylix-devtools).
