---
title: Coming from Laravel
description: How Laravel's routes, route names, groups, middleware, Blade layouts and route:list map to Tylix pages and the Tylix router.
---

Tylix will feel familiar if you know Laravel. It has migrations, models, validators, jobs, mail, policies and an `artisan`-style CLI (`npx tylix make:…`). Routing is where it differs most. Web routes aren't listed in `routes/web.php`: every `.tyx` file in `app/pages` is a page, and its path is its URL. API routes stay in code, in `app/routes`. See [API routes & controllers](/docs/js/api-routes).

## Routes

| Laravel | Tylix |
| --- | --- |
| `Route::get('/', …)` | `app/pages/Home.tyx` |
| `Route::get('/about', …)` | `app/pages/About.tyx` |
| `Route::get('/posts/{post}', …)` | `app/pages/posts/[post].tyx`, with `post` as a prop |
| `Route::get('/posts', …)` | `app/pages/posts/Index.tyx` |
| `Route::fallback(…)` | `app/pages/_not-found.tyx` (answers with a 404) |
| `Route::redirect('/old', '/new', 301)` | `router.redirects` in `tylix.config`, or `npx tylix make:redirect /old /new --status=301` |
| `php artisan route:list` | `npx tylix routes` |
| `php artisan route:cache` | nothing to do: `tylix build` bundles the routes |

URLs are lowercase: `UserSettings.tyx` is `/usersettings`, so name a page `user-settings.tyx` if you want the dash. Optional parameters (`{post?}`) and `->where()` patterns have no file form. Use two pages, or check the value in the page and the API.

## Route names are route IDs

Every page has a route ID, made from its file: `posts/[post].tyx` is `posts.$post`. Use it where you'd use `route()`:

```tyx
<a href="{{ href('posts.$post', { post: post.id }) }}">{{ post.title }}</a>
```

```js
navigateTo({ to: 'posts.$post', params: { post: 7 } })   // in an action
navigateTo({ to: 'posts.index', search: { page: 2 } })
```

To keep the names you had, give a page its own ID in its `meta` section:

```tyx
page PostShow
meta
  id "posts.show"
```

`app/types/router.d.ts` lists every route ID with its params. Your editor completes route IDs inside `href()` and `navigateTo()`, and `tylix check` reports an unknown ID or a missing param, much like a missing route name in Laravel.

## Groups and prefixes

| Laravel | Tylix |
| --- | --- |
| `Route::prefix('admin')->group(…)` | an `app/pages/admin/` folder |
| `Route::middleware('auth')->group(…)` around pages that share a URL level | a `_name` folder (a group). Its pages keep their URLs, and its `_layout.tyx` wraps only them |
| `->name('admin.')` | the folder: `admin/Users.tyx` is `admin.users` |

If you'd rather list routes in one place, as in `web.php`, put a `router.routes` table in `tylix.config`. It sets each page's path, ID, layouts and permissions, groups included. `npx tylix routes:export --table` writes the table your folders give today. See [a route table](/docs/routing#a-route-table).

## Middleware and gates

A page lists the permissions a visitor needs, as `can:` middleware would:

```tyx
page AdminUsers

permissions
  users.manage
```

The server checks the permissions before the page shows. A guest is sent to `/login?next=…`. A signed-in visitor without the permission sees the forbidden screen. In a template, `{{#if can("posts.create")}}` works like `@can`, with `cannot()`, `canAny()` and `hasRole()` next to it. The API routes enforce access on their own, as your controllers did. See [Roles & permissions](/docs/js/permissions).

## Blade layouts

| Blade | Tylix |
| --- | --- |
| `@extends('layouts.app')` | `app/pages/_layout.tyx` wraps every page in its folder and below |
| `@yield('content')` / `{{ $slot }}` | `data-tylix-slot="true"` on the element that holds the page |
| a layout inside another layout | `meta` / `nested true` in the inner `_layout.tyx` |
| `@include('partials.nav')` | a component: `import Nav from "./components/Nav"` |
| `abort(404)` | the not-found page, or `abort(404)` in a controller |

## What's different

- Pages render in the browser, and on the server too with [server rendering](/docs/server-rendering). Data comes from your API with `load` and `useApi`, not from a controller passing variables to a view.
- With `navigation: "client"`, links swap pages without a full reload, keep the layout mounted and prefetch on hover. See [moving between pages](/docs/routing#moving-between-pages).
- `npx tylix routes:explain /posts/7` says which page answers a URL, and which other page also fits but comes later.
