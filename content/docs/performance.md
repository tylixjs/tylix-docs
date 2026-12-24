---
title: Performance & scaling
description: Keep rendered pages on the server, prerender the ones that never change, and stay up under load. The same on Node, Rust and Go.
---

> [!NOTE]
> The page cache, prerendering, page ETags, load shedding and draining are new in 3.2. To see where the time goes, use [traces](/docs/monitoring#traces).

## Pages rendered once

A [server-rendered](/docs/server-rendering) page is built for each request. When many visitors get the same page, keep it with a [route rule](/docs/routing#route-rules):

```ts title="tylix.config.ts"
export default defineConfig({
  ssr: true,
  router: {
    rules: [
      { path: "/posts/**", cache: { server: "30s", stale: "5m" } },
    ],
  },
});
```

The first request renders the page. For 30 seconds it is answered from the app's store. For up to 5 minutes more, visitors still get it at once, while the next one is rendered in the background. It works for `.tyx` pages and for React, Vue, Svelte and Angular with server rendering, in production.

- **Kept pages are rendered as nobody:** no cookies, no login, one per language. A request with a login is always rendered for its visitor. If your pages differ by a cookie of your own, don't put a rule on them.
- **A new build never answers an old page.** After a change in your data, drop pages yourself: `cache.clear("page:/posts")` clears `/posts` and everything below it.
- Each process keeps at most 256 MB of pages (since 3.3.1), so made-up query strings can't fill its memory.
- `Cache-Status` in the answer says `hit` or `fwd=miss`.
- `control: "public, max-age=60"` in the rule sets `Cache-Control` for browsers and CDNs. Without it they ask every time.

## Pages rendered at build time

A page that is the same for everybody is rendered by `npx tylix build`, and the server sends it as it is. Nothing to turn on: with `ssr: true`, Tylix does it for each page that loads no data and doesn't read the clock, random numbers or the visitor. To leave one out:

```tyx title="app/pages/About.tyx"
page About

meta
  prerender false
```

Pages aren't prerendered with [locale prefixes](/docs/translations#the-locale-in-the-url).

### How much it saves

One page with 100 rows, in requests per second on a 2-core laptop:

| | Rendered each time | Kept | Prerendered |
| --- | --- | --- | --- |
| Node | 56 | 3,684 | 6,687 |
| Rust | 101 | 10,152 | 12,348 |
| Go | 83 | 4,138 | 10,798 |

### Pages that are rendered each time

Since 3.3 a `.tyx` page is rendered once per visit instead of twice, unless one of its components loads data of its own or it uses a capability. A list of 100 rows takes 10 ms instead of 20, and one of 1,000 rows 88 ms instead of 181.

In React, Vue, Svelte and Angular apps on the Tylix router, the server remembers which API routes a page asked for last time, never the answers, and asks for them all at once the next time. Loads that wait for each other then take as long as the slowest one.

## What is sent only once

- **Pages** have an `ETag`. A browser that already has the page gets a `304` without a body.
- **Static files** in `public/` have one too. Text files are compressed with Brotli or gzip once and kept, and `Range` requests work, so video seeks and downloads resume. A stylesheet linked with `?v=` is cached for a year.
- **HTML and JSON** of 1 KB or more are compressed when the browser accepts it.

## Links fetched before the click

With [client navigation](/docs/routing#client-navigation), links that stay on screen are fetched ahead, so the click opens at once. See [Prefetching](/docs/routing#prefetching).

## Values computed once

```ts
import { cache } from "@tylix/core";

const stats = await cache.remember("stats", 60, computeStats, { stale: 300 });
```

When a value runs out, one process computes the next one, across all workers and servers. With `stale`, nobody waits: the old value is answered for up to 300 seconds more while the next one is computed. Go has `cache.RememberStale`, and Rust `cache.remember_stale`.

## Under too much load

A server that takes on more than it can do gets slow for everybody. Tylix can answer `503` with `Retry-After: 2` instead, before any work is done:

| Setting | Default | |
| --- | --- | --- |
| `MAX_IN_FLIGHT` | `0`, no limit | Requests answered at once, per process |
| `SHED_LOOP_DELAY_MS` | `1000` in production | Node only: refuse requests while the event loop is this far behind. `0` turns it off |

`/health`, `/ready` and `/metrics` are always answered. The number of refused requests is `http_requests_shed` in `/metrics`. To find a value for `MAX_IN_FLIGHT`, look at how many requests are open at your busiest hour, and double it.

## Restarts nobody notices

When the server gets `SIGTERM`, `/ready` answers `503` with `"status": "draining"`, open requests finish and connections are closed.

| Setting | Default | |
| --- | --- | --- |
| `SHUTDOWN_DELAY_MS` | `0` | Keep accepting requests this long, for a load balancer that needs time to notice |
| `SHUTDOWN_TIMEOUT_MS` | `10000` | The most to wait for open requests |

Behind Kubernetes or a load balancer that polls `/ready` every 5 seconds, `SHUTDOWN_DELAY_MS=6000` is a good start. Give systemd or Docker a stop timeout longer than both together.

## More processes and servers

- `npx tylix start --workers auto` runs one Node process per core. Rust and Go use every core with one.
- The store (`STORE_DRIVER`) shares the cache, rate limits and channel messages. `database` is the default; use `redis` when there are many workers or many messages.
- On PostgreSQL, processes hear of new [channel](/docs/js/channels) messages at once (`LISTEN/NOTIFY`) instead of asking for them. Behind PgBouncer in transaction mode they ask, as on other databases.
- [Read replicas](/docs/js/database#read-replicas) take reads off the database: `DATABASE_REPLICA_HOSTS` and `replica()`.
- `npx tylix queue:work --concurrency 10` runs that many [jobs](/docs/js/background-jobs#running-workers) at the same time.
- `DATABASE_POOL_MAX` limits each process's connections. Workers × pool must stay below your database's limit.

## How much JavaScript a page loads

`npx tylix build` prints the largest page's JavaScript, and warns about each page above 200 KB compressed, naming its largest modules. The build still passes. Change the limit, or turn it off with `0`:

```ts title="tylix.config.ts"
export default defineConfig({
  build: { budgetKb: 300 },
});
```
