---
title: Jobs, seeders & schedules
description: Background jobs, seeders and scheduled tasks written in Rust.
---

## Background jobs

Register job handlers by name in `server/src/jobs/mod.rs`:

```rust title="server/src/jobs/mod.rs"
mod send_invoice;

use tylix::prelude::*;
use tylix::queue::Jobs;

pub fn all(q: &mut Jobs) {
    q.job("SendInvoice", send_invoice::handle)
        .tries(5)
        .backoff(Backoff::List(vec![10.0, 60.0, 300.0]))
        .timeout(120.0)
        .failed(|job, error| async move {
            eprintln!("SendInvoice {} failed: {}", job.payload, error.message);
        });
}
```

```rust title="server/src/jobs/send_invoice.rs"
use tylix::prelude::*;

pub async fn handle(job: Job) -> Result<(), JobError> {
    let id = job.payload["invoiceId"].as_i64().ok_or_else(|| JobError::permanent("no invoiceId"))?;
    let db = job.ctx.db()?;
    let Some(invoice) = db.table("invoices").where_eq("id", id).first().await? else {
        return Ok(()); // deleted since: nothing to do
    };
    job.ctx.mail().send(
        Message::new()
            .to(invoice["email"].as_str().unwrap_or_default())
            .subject("Your invoice")
            .view("invoice", json!({ "invoice": invoice })),
    ).await?;
    Ok(())
}
```

Queue a job from a route:

```rust
ctx.dispatch("SendInvoice", json!({ "invoiceId": 7 })).await?;

// With a delay
tylix::queue::dispatch(ctx.db()?, "SendInvoice", json!({ "invoiceId": 7 }), Delay::seconds(60)).await?;
```

| Job API | |
| --- | --- |
| `job.payload` | What was dispatched (`serde_json::Value`) |
| `job.attempt`, `job.tries` | This attempt (from 1) and the total |
| `job.ctx` | A `Ctx`: database, store, cache, mail, broadcast |
| `Err(anything)` | Retries after the backoff; the last failure marks the job failed |
| `Err(JobError::permanent("..."))` | Fails at once, without the remaining attempts |
| `Backoff::Fixed(30.0)`, `Backoff::List(vec![...])`, `Backoff::Exponential` | The wait between attempts |

Defaults come from `QUEUE_TRIES`, `QUEUE_BACKOFF` and `QUEUE_TIMEOUT`, as in Node. Jobs use the same `jobs` table, so `npx tylix queue:failed`, `queue:retry` and `queue:flush` work as usual. A Rust worker only claims jobs it has a handler for, so Node and Rust workers can share one queue.

`npx tylix queue:work --concurrency 10`, or `QUEUE_CONCURRENCY`, runs that many jobs at the same time (default 1).

`npx tylix make:job SendInvoice` writes the file and registers it.

## Seeders and scheduled tasks

```rust title="server/src/seeders/mod.rs"
use tylix::prelude::*;

pub fn all(s: &mut Seeders) {
    s.seeder("DatabaseSeeder", database_seeder);
    s.seeder("DemoPosts", demo_posts);
}

async fn database_seeder(ctx: Ctx) -> Result<(), TaskError> {
    let db = ctx.db()?;
    if !db.table("roles").where_eq("name", "admin").exists().await? {
        db.table("roles").insert(row! { "name" => "admin" }).await?;
    }
    Ok(())
}
```

```bash
npx tylix db:seed                       # every seeder, in order
npx tylix db:seed --class DemoPosts     # one
```

```rust title="server/src/schedule.rs"
use tylix::prelude::*;

pub fn all(s: &mut Schedule) {
    s.daily("03:00", "cleanup", cleanup);     // server local time, 24-hour
    s.every("5m", "sync", sync);              // "30s", "5m", "1h"
}

async fn cleanup(ctx: Ctx) -> Result<(), TaskError> {
    ctx.db()?.table("posts").where_eq("status", "draft").delete().await?;
    Ok(())
}

async fn sync(ctx: Ctx) -> Result<(), TaskError> {
    let _ = ctx;
    Ok(())
}
```

```bash
npx tylix schedule:work
```

An interval or time that can't be read stops the binary at startup, so a typo never silently disables a task. A failing task is logged and the others keep running.
