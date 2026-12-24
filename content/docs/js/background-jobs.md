---
title: Queues, schedules & channels
description: Background jobs with retries and backoff, scheduled tasks, live channels over WebSockets, cache and mail.
---

```ts
import { dispatch, broadcast, cache } from "@tylix/core";

await dispatch("SendWelcomeEmail", { userId });       // run by npx tylix queue:work
await broadcast("chat", { text: "Deploy finished" }); // to clients of npx tylix channels:work
const stats = await cache.remember("stats", 60, computeStats);
```

## Jobs

```bash
npx tylix make:job SendInvoice
```

```js title="app/jobs/SendInvoice.js"
export const SendInvoice = {
  tries: 3,                       // attempts in total
  backoff: [10, 60, 300],         // seconds before each retry; or 30, or 'exponential'
  timeout: 120,                   // an attempt that takes longer counts as failed
  async handle(payload, job) {
    /* job.attempt is 1, 2, 3 */
  },
  async failed(payload, error) {
    /* once, after the last attempt */
  },
}
```

```ts
await dispatch("SendInvoice", { invoiceId }, { delay: 60 }); // run in a minute
```

`backoff` can be a number, a list, `"exponential"` or a function `(attempt) => seconds`. Throw a `PermanentJobError` to fail without retrying.

Defaults for every job go in `tylix.config` (`queue: { tries, backoff, timeout }`) or in `QUEUE_TRIES`, `QUEUE_BACKOFF` and `QUEUE_TIMEOUT`.

### Running workers

```bash
npx tylix queue:work          # stops gracefully on SIGTERM
npx tylix queue:failed        # list failed jobs
npx tylix queue:retry all     # or an id
npx tylix queue:flush         # delete failed jobs
```

Workers claim each job atomically, so several workers never run the same job.

One worker runs one job at a time. Jobs that mostly wait, for a mail server or another API, can run side by side:

```bash
npx tylix queue:work --concurrency 10
```

`QUEUE_CONCURRENCY=10` in `.env` does the same, on Node, Rust and Go. Jobs that calculate a lot, such as large PDFs, gain nothing from it on Node: start more workers instead.

## Scheduled tasks

Tasks live in `app/schedule.ts` and run under `npx tylix schedule:work`:

```ts title="app/schedule.ts"
import type { Scheduler } from "@tylix/core";
import { dispatch } from "@tylix/core";
import { AuthSession } from "./models/AuthSession.js";

export async function schedule(scheduler: Scheduler) {
  // Every day at 03:00, server local time (24-hour "HH:MM").
  scheduler.daily("03:00", async () => {
    await AuthSession.where("expires_at", "<", new Date().toISOString()).delete();
  });

  // Every five minutes: "30s", "5m", "1h".
  scheduler.every("5m", async () => {
    await dispatch("SyncInventory", {});
  });
}
```

Tasks can use the cache and `broadcast()` to [channels](/docs/js/channels): `schedule:work` opens the same store as the web server (since 2.4.1; before that, a task's cache writes and broadcasts stayed inside the scheduler process).

Keep a task short: for slow work, `dispatch()` a job from the task and let `queue:work` run it with retries. Run exactly one `schedule:work` per app, or each task runs once per scheduler. A Rust app registers its tasks in `server/src/schedule.rs` instead ([Rust backend](/docs/rust/jobs#seeders-and-scheduled-tasks)).

## Channels

```bash
npx tylix make:channel chat
npx tylix channels:work
```

`make:channel` writes a channel in `app/channels.ts` and a demo page. `broadcast()` from a route, job or observer relays through `npx tylix channels:work` to connected browsers, which join with `useChannel("chat")`.

[Channels (realtime)](/docs/js/channels) covers the backend handlers, `useChannel` in `.tyx`, React, Vue, Svelte and Angular, the store drivers, and running the channel server behind nginx with TLS.

## Cache and the shared store

```ts
const stats = await cache.remember("stats:home", 60, () => computeStats());
```

When the value runs out, one process computes the next, across all workers and servers, and the others wait for it. With `stale`, nobody waits: the old value is answered for a while longer, and the next one is computed in the background.

```ts
const stats = await cache.remember("stats:home", 60, computeStats, { stale: 300 });
```

The cache, rate limits and channel messages live in one store, so several workers or servers act as one. `STORE_DRIVER` picks it: `database` (default, the app's own database), `redis` (heavy traffic, `REDIS_URL`, `npm install redis`) or `memory` (a single process only).

## Mail

```bash
npx tylix make:mail Welcome
```

`MAIL_DRIVER` picks the transport: `log` (development), `smtp`, `resend`, `sendgrid`, `postmark`, `mailgun` or `ses`. `@tylix/mail` also works in any Node app.
