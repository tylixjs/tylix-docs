---
title: Routes & handlers
description: API routes in Rust: handlers, errors, guards and the typed client made from your Rust types.
---

## Routes

Routes are registered on a `Router` in `server/src/routes/`. Paths use `:name` for parameters, as in Node.

```rust title="server/src/routes/mod.rs"
mod posts;

use tylix::prelude::*;

pub fn all(r: &mut Router) {
    r.get("/api/health/db", db_health);
    posts::routes(r);
}
```

```rust title="server/src/routes/posts.rs"
use tylix::prelude::*;

pub fn routes(r: &mut Router) {
    r.get("/api/posts", index);
    r.post("/api/posts", store).auth();
    r.get("/api/posts/:id", show);
    r.put("/api/posts/:id", update).auth();
    r.delete("/api/posts/:id", destroy).permission("posts.delete");
}
```

The router has `get`, `post`, `put`, `patch` and `delete`. Two routes with the same method and path stop the binary at startup with an error, so a typo can't silently shadow a route.

### Handlers

A handler is an `async fn`. What it takes decides what it receives; what it returns decides the response. Arguments can come in any order.

| Argument | Gives you |
| --- | --- |
| `ctx: Ctx` | The database, store, cache, mail, permissions and request info |
| `user: AuthUser` | The signed-in user. Taking it makes the route answer `401` without a valid session |
| `Path(id): Path<i64>` | One path parameter. Several: `Path((a, b)): Path<(String, i64)>` |
| `Query(q): Query<Search>` | The query string, read into a `#[derive(Deserialize)]` struct |
| `Valid(input): Valid<T>` | The JSON body, validated by `T`'s rules. Bad input answers `422` before your code runs |
| `body: Body<T>` | The JSON body as a `serde_json::Value` (`body["title"]`), documented as `T` for the client. `body.parse()` reads it into `T` |
| `Json(input): Json<T>` | The JSON body read into `T` with no validation rules |
| `info: RequestInfo` | The request id, method, path, URL, client IP, `secure` and whether a page was asked for. Also on `ctx.request` |

| Return | Response |
| --- | --- |
| `Json<T>` | `200` with `T` as JSON |
| `(StatusCode, Json<T>)` | That status with JSON: `(StatusCode::CREATED, Json(post))` |
| `StatusCode` | That status, no body: `StatusCode::NO_CONTENT` |
| `Result<_, Error>` | Any of the above, or the error's response |

```rust
#[derive(Deserialize)]
pub struct Search {
    q: Option<String>,
    page: Option<u64>,
}

async fn index(ctx: Ctx, Query(search): Query<Search>) -> Result<Json<Vec<Post>>, Error> {
    let mut query = ctx.db()?.table("posts").order_by("id", Direction::Desc);
    if let Some(q) = search.q.filter(|q| !q.is_empty()) {
        query = query.where_op("title", "like", format!("%{q}%"));
    }
    let page = search.page.unwrap_or(1).max(1);
    Ok(Json(query.limit(20).offset((page - 1) * 20).get_as().await?))
}
```

### Errors

`?` works on database errors, I/O errors and anything else that implements `std::error::Error`: they become a `500`, with details only when `APP_DEBUG=true`. For answers you choose:

```rust
// 404 { "error": "Post not found." } — the shape the Node controllers use
return Err(Error::json(404, json!({ "error": "Post not found." })));

// 422 { "errors": { "title": ["Give the post a title."] } }
return Err(Error::validation([("title", "Give the post a title.")]));

// abort! returns early with an HttpError: JSON for API calls,
// the app's error page (app/pages/errors/403.tyx) for browsers.
abort!(403, "This post isn't yours.");

// Option -> 404 in one step
let post = Post::find(db, id).await?.or_abort(404)?;

// Any status, with headers
return Err(HttpError::new(503).header("Retry-After", "120").into());
```

4xx messages are shown to the visitor, so keep secrets out of them. A 5xx message is only shown with `APP_DEBUG=true`.

With `APP_DEBUG=true` (`npx tylix dev` sets it), a 500 also says where it came from: the file and line of the `?` or `Error::internal` that returned the error, or of the line that panicked, with the stack. `tylix dev` shows it in the [error overlay](/docs/editor-and-devtools#server-errors) with the code around it.

### Guards: `.auth()` and `.permission()`

```rust
r.get("/api/me/posts", mine).auth();                       // signed in
r.delete("/api/posts/:id", destroy).permission("posts.delete"); // signed in + permission
```

`.auth()` answers `401` without a valid session. `.permission(...)` also answers `403 { error, required }` without the permission, with wildcards and denies as in [Roles & permissions](/docs/js/permissions). Taking `AuthUser` in the handler has the same effect as `.auth()`, and tells you who it is:

```rust
async fn mine(ctx: Ctx, user: AuthUser) -> Result<Json<Vec<Post>>, Error> {
    let posts = ctx.db()?.table("posts").where_eq("user_id", user.user_id.clone()).get_as().await?;
    Ok(Json(posts))
}
```

| `AuthUser` field | |
| --- | --- |
| `user_id` | The user's id, as a `serde_json::Value`. `user.user_id.as_i64()` for a number |
| `session_id` | The session's id, when the token has one |
| `claims` | Every claim of the access token |

### Files: `.upload()`

```rust
r.post("/api/covers", store).auth().upload(UploadRules::new().max_bytes(2 << 20).types(["image/png", "image/jpeg"]));
```

The handler takes `upload: Upload`, and `upload.file("cover")` is the file. See [File uploads](/docs/uploads).

## Typed client from Rust types

Every route describes itself from its handler's signature, and `app/types/api.d.ts` is written from that:

- an `AuthUser` argument marks the route as signed-in only;
- `Valid<T>`, `Body<T>` or `Json<T>` arguments are the request body;
- a `Json<T>` return (or `Result<Json<T>, _>`) is the response.

Add `#[derive(Api)]` to the structs and enums you use there. It follows serde's renames, `Option` fields and `skip_serializing_if`.

```rust
#[derive(Serialize, Deserialize, Api)]
pub struct Post {
    id: i64,
    title: String,
    cover_image: Option<String>,
    #[serde(rename = "createdAt")]
    created_at: String,
}
```

```ts title="app/types/api.d.ts (generated)"
export interface Post {
  id: number
  title: string
  cover_image: string | null
  createdAt: string
}
```

A type without `Api` is a compile error that tells you to add it. To register a route the client shouldn't describe (any axum handler), use `r.untyped()`; its data is `unknown` in the client.

`tylix dev` and `tylix build` refresh the file. To refresh it by hand: `npx tylix routes:types`.
