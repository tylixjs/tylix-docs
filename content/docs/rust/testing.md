---
title: Testing
description: Test Rust routes with the app running in memory.
---

## Testing

```rust title="server/src/tests.rs"
use tylix::db::row;
use tylix::prelude::json;
use tylix::testing::Client;

#[tokio::test]
async fn posts() {
    let c = Client::new(crate::app).await;
    c.get("/api/posts").await.assert_status(401);

    let user = c.db().table("users")
        .create(row! { "name" => "Ada", "email" => "ada@example.com", "password" => "x" })
        .await
        .unwrap();

    let res = c.post("/api/posts", json!({ "title": "Hello", "body": "..." }))
        .as_user(user["id"].clone())
        .await;
    res.assert_status(201);
    assert_eq!(res.get("title"), "Hello");
}
```

```bash
npx tylix test          # cargo test in server/ (and your Node tests, if any)
```

`Client::new(crate::app)` builds the app from its folder and sends requests to it in-process, through the same middleware and auth as real ones, on your real database. Each test runs in a transaction rolled back when the client is dropped, so tests leave nothing behind (MySQL can't roll back schema changes). In tests:

| | |
| --- | --- |
| `.as_user(id)` | Makes the request as that user (a short-lived access token signed with the app's keys) |
| `.header(name, value)`, `.json(body)`, `.bytes(body)` | The rest of the request; await it to send it |
| `res.status`, `res.get("data.title")`, `res.parse::<T>()`, `res.assert_status(201)` | The answer |
| `c.db()` | Queries of your own, inside the test's transaction |
| `c.mail()`, `c.mail_to(address)` | Mail is faked: the messages the app sent |
| `c.dispatched("SendInvoice")` | The jobs the app queued (nothing runs them) |
| `c.finish().await` | Rolls back now instead of when the client drops |

The mode is `test` (so `.env.test` is read) and the store `memory`, unless you set them; `Client::with(app, Options { env, dir, keep_data })` changes that. Clients in one test binary run one at a time, so tests never see each other's data.
