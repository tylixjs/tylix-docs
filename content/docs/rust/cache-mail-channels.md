---
title: Cache, mail & channels
description: The cache, sending mail and realtime channels from Rust.
---

## Cache

```rust
let cache = ctx.cache()?;
cache.set("stats:home", &json!({ "posts": 42 }), Some(60)).await?;   // ttl in seconds; None keeps it
let stats: Option<Value> = cache.get("stats:home").await?;
cache.forget("stats:home").await?;
cache.clear("user:").await?;                                        // every key with this prefix

let db = ctx.db()?;
let total: u64 = cache
    .remember("posts:count", Some(60), || db.table("posts").count())
    .await?;
```

When a value runs out, one process computes the next, across all servers. `remember_stale("posts:count", 60, 300, compute)` also answers the old value for up to 300 seconds more while that happens, so no request waits.

The cache lives in the app's store (`STORE_DRIVER`: `database`, `redis` or `memory`) with the same keys as Node, so a value cached by a Node process is read by the Rust one and the other way round.

## Mail

`ctx.mail()` sends through `MAIL_DRIVER` (`log`, `smtp`, `resend`, `sendgrid`, `postmark`, `mailgun`, `ses`), with views from `resources/mail`:

```rust
ctx.mail().send(
    Message::new()
        .to("ann@example.com")
        .subject("Welcome")
        .view("welcome", json!({ "name": "Ann" })),   // resources/mail/welcome.html (+ .txt)
).await?;

ctx.mail().send(Message::new().to("ops@example.com").subject("Ping").text("All good")).await?;
```

Sent messages are logged to `mail_logs`. With `MAIL_DRIVER=log` they're written to the log instead of being sent.

## Channels

```rust
tylix::App::new()
    .channels(|c| {
        c.channel("chat").relay();   // every message to everyone on "chat"
    })
```

```rust
ctx.broadcast("posts", &json!({ "type": "created", "id": 7 })).await?;
```

Pages join with `useChannel("chat")`, unchanged. See [Channels](/docs/js/channels) for handlers, the frontend side and nginx. `npx tylix make:channel chat` adds a channel to `server/src/channels.rs`.
