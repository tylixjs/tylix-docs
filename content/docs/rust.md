---
title: Rust backend
description: Write your app's API, auth, jobs, seeders, scheduled tasks and channels in Rust, with .tyx, React, Vue, Svelte or Angular pages, migrations and the Tylix CLI. One release binary serves the API and the pages.
---

With `backend: "rust"`, your app's server code is a Rust crate built on the `tylix` crate. Everything else stays the same: the pages (`.tyx`, or React, Vue, Svelte or Angular), the database and its migrations, `.env`, and the CLI (`npx tylix dev`, `build`, `start`, `migrate`, `test`, `tinker`). In production, one binary serves the API and the pages.

```stack
tylix rust | .tyx pages on Rust
tylix react rust | React on Rust
tylix vue rust | Vue on Rust
tylix svelte rust | Svelte on Rust
tylix angular rust | Angular on Rust
```

```rust title="server/src/routes/mod.rs"
use tylix::prelude::*;

#[derive(Serialize, Api)]
pub struct Hello {
    message: String,
}

async fn hello() -> Json<Hello> {
    Json(Hello { message: "Hello from Rust".into() })
}

pub fn all(r: &mut Router) {
    r.get("/api/hello", hello);
}
```

```tyx title="app/pages/Home.tyx"
page Home

state
  message: ""

onMount
  async {
    const result = await useApi("/api/hello")
    this.message = result.data.message
  }

template
  <h1>{{ message }}</h1>
```

The page doesn't know or care which backend answered. The route's Rust types become TypeScript types in `app/types/api.d.ts`, so the typed client knows `result.data.message` is a string.

## When to choose Rust

| | Node backend | Rust backend |
| --- | --- | --- |
| API code | TypeScript or JavaScript in `app/` | Rust in `server/` |
| Pages | `.tyx`, React, Vue, Svelte, Angular | The same: `.tyx`, React, Vue, Svelte, Angular (since 2.5.0) |
| Databases | SQLite, PostgreSQL, MySQL, MariaDB, CockroachDB, MongoDB | The same without MongoDB |
| Production | `npx tylix start --workers auto` (one process per core) | One multi-threaded binary with the pages inside |
| Migrations | TypeScript / JavaScript | TypeScript / JavaScript: `npx tylix migrate` runs them for both |
| First build | Seconds | A few minutes (Cargo compiles the dependencies once), then seconds |

Choose Rust when you want lower memory use and latency under load, a single file to deploy, or you simply prefer writing your server in Rust. Both backends answer the same way: the same auth tokens and cookies, the same `422 { errors }` validation answers, the same queue table and the same channel protocol. A user logged in through one can be served by the other.

## Requirements

- Node.js 22.13 or newer (the CLI, the page compiler and migrations run on Node).
- Rust 1.88 or newer. Install it with [rustup](https://rustup.rs):

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
rustc --version
```

- A C toolchain for linking:

```bash
sudo apt install build-essential     # Debian, Ubuntu
sudo dnf install gcc                 # Fedora
xcode-select --install               # macOS
```

`npx tylix doctor` checks for Cargo and tells you what's missing.

## Create a Rust app

```bash
npm create tylix@latest my-app -- --backend rust
```

Or run `npm create tylix@latest` and pick **Rust** when asked for the backend. The Rust backend works with every frontend and every database except MongoDB (the installer stops with a message if you pick MongoDB):

```bash
npm create tylix@latest my-app -- --backend rust --frontend vue     # or react, svelte, angular
```

![The Vue starter on the Rust backend, with Tylix, Vue and Rust in its "Built with" row.](/img/docs/starter-vue-rust.webp "Vue on Rust. The API is in server/, the pages in app/views.")

For React, Vue, Svelte and Angular on Rust (server rendering included), see [React, Vue, Svelte & Angular](/docs/frontends).

```bash
cd my-app
npm run dev
```

The first `npm run dev` builds the crate with Cargo, which takes a few minutes. Later builds only compile your own code.

> [!NOTE]
> The `tylix` crates aren't on crates.io yet. The generated `Cargo.toml` takes them from the Tylix GitHub repository, so the first build needs network access to GitHub.

## Project layout

```text
my-app/
├── app/
│   ├── pages/              .tyx pages and components, as in any Tylix app
│   └── types/api.d.ts      the typed client, written from your Rust routes
├── database/migrations/    migrations (TypeScript/JavaScript), run by npx tylix migrate
├── public/                 static files
├── resources/mail/         mail views (.html, .txt)
├── server/                 the Rust crate
│   ├── Cargo.toml
│   ├── build.rs            packs the pages and public/ into release builds
│   └── src/
│       ├── main.rs         the App: auth, routes, jobs, seeders, schedule
│       ├── tests.rs        API tests (npx tylix test)
│       ├── routes/         mod.rs, posts.rs, uploads.rs, ...
│       ├── jobs/           background jobs
│       ├── seeders/        db:seed
│       └── schedule.rs     scheduled tasks
├── .env
└── tylix.config.ts         backend: "rust"
```

Apps created with create-tylix 2.2.0 have the crate in `backend/` instead of `server/`. Both work.

A Rust app has no `app/routes`, `app/controllers`, `app/models`, `app/jobs`, `app/seeders`, `app/mail` or `app/schedule.ts`: that code is Rust.

`server/src/main.rs` wires everything together:

```rust title="server/src/main.rs"
mod jobs;
mod routes;
mod schedule;
mod seeders;
#[cfg(test)]
mod tests;

// The pages and public/ files `tylix build` compiled (empty in debug
// builds, where `tylix dev` serves them).
static PACK: &[u8] = tylix::include_pack!();

fn main() {
    app().run();
}

// main runs it; the tests in tests.rs build it too.
pub fn app() -> tylix::App {
    tylix::App::new()
        .pack(PACK)
        .auth()                       // sign-up, login, sessions, password reset, OAuth
        .routes(routes::all)          // your API
        .jobs(jobs::all)              // tylix queue:work
        .seeders(seeders::all)        // tylix db:seed
        .schedule(schedule::all)      // tylix schedule:work
}
```

Apps made before Tylix 2.5 build the `App` inside `main` and end with `.run();`. That still works; move the chain into `fn app()` to write tests.

| `App` method | |
| --- | --- |
| `.pack(PACK)` | Serves the pages and `public/` embedded by `tylix build` |
| `.auth()` | The built-in auth routes on the `users` and `auth_sessions` tables. `.auth_with(settings)` changes session lifetimes |
| `.routes(f)` | Your routes. Matched before pages and files |
| `.permission_rule(name, rule)` | A resource rule for `ctx.can_on` (see [Permissions](#roles-and-permissions)) |
| `.jobs(f)` | Background jobs |
| `.channels(f)` | Live channels |
| `.seeders(f)` | Seeders |
| `.schedule(f)` | Scheduled tasks |
| `.configure(f)` | Changes server settings (`ServerConfig`) in code |
| `.run()` | Starts the server, or runs a worker command (below) |

## Development

```bash
npm run dev          # npx tylix dev
```

`tylix dev` compiles the `.tyx` pages as usual, builds `server/` with Cargo, runs the binary on a private port and proxies `/api` to it. When you save a `.rs` file it rebuilds and restarts the binary, refreshes `app/types/api.d.ts` and reloads open tabs.

A compile error doesn't stop the dev server. It's shown:

- in the terminal, with Cargo's output;
- on every page, in the dev error page, with the Rust file, line and code frame;
- as a `502` answer, with the compiler output, to every API call until you fix it.

> [!TIP]
> Debug builds compile the password hashing crates with optimisations (see the `[profile.dev.package.*]` sections in `Cargo.toml`), so logging in takes milliseconds rather than seconds during development. Keep those lines.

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

`.auth()` answers `401` without a valid session. `.permission(...)` also answers `403 { error, required }` without the permission, with wildcards and denies as in [Roles & permissions](/docs/permissions). Taking `AuthUser` in the handler has the same effect as `.auth()`, and tells you who it is:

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

## Validation

`#[derive(Validate)]` with `Valid<T>` checks the body with the same rules and messages as the Node validators, and answers `422 { "errors": { field: [message] } }`, so forms show the same errors whichever backend runs.

```rust
#[derive(Deserialize, Validate, Api)]
pub struct NewPost {
    #[validate(max_length = 200, message = "Keep the title under 200 characters.")]
    pub title: String,                       // required: not an Option
    pub body: String,
    #[validate(one_of("draft", "published"))]
    pub status: Option<String>,              // optional
    #[validate(email)]
    pub contact: Option<String>,
    #[validate(min = 0, max = 100)]
    pub priority: Option<i64>,
}

async fn store(ctx: Ctx, user: AuthUser, Valid(input): Valid<NewPost>) -> Result<(StatusCode, Json<Post>), Error> {
    // input.title is a String that passed every rule
    ...
}
```

A field that isn't an `Option` (and has no `#[serde(default)]`) is required, and its type adds a type rule: `String` must be a string, integers whole numbers, `f64` any number, `bool` a boolean, `Vec` an array. Only declared fields reach the handler; anything else the client sends is dropped.

| Rule | |
| --- | --- |
| `required` / `optional` | Override what the type implies |
| `nullable` | `null` is accepted |
| `string`, `integer`, `number`, `boolean`, `array` | A type rule, for `Value` fields |
| `email`, `url`, `date` | Format checks |
| `min_length = n`, `max_length = n` | String length (counted as JavaScript does) |
| `min = n`, `max = n` | Number range |
| `one_of("a", "b")` | One of these values (strings, numbers or booleans) |
| `matches = "^[a-z0-9-]+$"` | A regular expression |
| `confirmed` | Equals `<field>_confirmation`. Or `confirmed = "other_field"` |
| `message = "..."` | Replaces every rule's message for this field |
| `required_message = "..."` | Replaces only the "required" message |

A route that takes `Valid<T>` lists `T`'s rules in its description, so a `.tyx` form can take its fields from it: [`form post from POST /api/posts`](/docs/forms#from-the-route). A pattern's leading `(?i)` becomes a JavaScript flag; a pattern JavaScript can't read is checked only on the server.

## Database

`ctx.db()?` is the app's database, configured from `.env` exactly as for Node (`DATABASE_DRIVER`, `DATABASE_URL`, ...). It speaks SQLite, PostgreSQL, MySQL, MariaDB and CockroachDB. Rows come back as JSON objects in column order.

### Query builder

```rust
let db = ctx.db()?;

// Read
let rows: Vec<Row> = db.table("posts").where_eq("published", true).get().await?;
let posts: Vec<Post> = db.table("posts").order_by("id", Direction::Desc).limit(10).get_as().await?;
let one: Option<Post> = db.table("posts").where_eq("id", 7).first_as().await?;
let count = db.table("posts").where_op("views", ">", 100).count().await?;
let any = db.table("users").where_eq("email", "a@b.com").exists().await?;
let titles = db.table("posts").pluck("title").await?;

// Write
let id = db.table("posts").insert(row! { "title" => "Hi", "body" => "…" }).await?;
let row = db.table("posts").create(row! { "title" => "Hi", "body" => "…" }).await?; // the new row
let changed = db.table("posts").where_eq("id", 7).update(row! { "title" => "New" }).await?;
db.table("posts").where_eq("id", 7).touch_update(row! { "title" => "New" }).await?;     // sets updated_at
let deleted = db.table("posts").where_eq("status", "spam").delete().await?;
```

| Method | |
| --- | --- |
| `where_eq(col, v)`, `where_ne(col, v)` | `=` and `<>` |
| `where_op(col, op, v)` | `>`, `<`, `>=`, `<=`, `like` (case-insensitive on every database) |
| `where_in(col, list)`, `where_not_in(col, list)` | `IN` / `NOT IN` |
| `where_null(col)`, `where_not_null(col)` | `IS NULL` / `IS NOT NULL` |
| `order_by(col, Direction::Asc \| Desc)`, `limit(n)`, `offset(n)` | Order and paging |
| `get()` / `get_as::<T>()` | Every row, as `Row` or deserialised into `T` |
| `first()` / `first_as::<T>()` | The first row, or `None` |
| `count()`, `exists()`, `pluck(col)` | Aggregates |
| `insert(row)` / `create(row)` | Insert; returns the id / the inserted row (with `created_at` and `updated_at` set) |
| `update(row)` / `touch_update(row)` | Update matching rows; `touch_update` also sets `updated_at` |
| `delete()` | Delete matching rows; returns how many |

`row! { "column" => value, ... }` builds a row from anything serde can serialise. `from_row::<T>(row)` turns a `Row` into a struct.

### Raw SQL

```rust
let rows = db.all("SELECT * FROM posts WHERE title LIKE ? LIMIT 100", &[json!(pattern)]).await?;
let row = db.get("SELECT COUNT(*) AS n FROM posts", &[]).await?;
db.run("UPDATE posts SET views = views + 1 WHERE id = ?", &[json!(id)]).await?;
```

Use `?` placeholders on every database; they're translated for PostgreSQL.

### Models

`#[derive(Model)]` adds model methods to a struct:

```rust
#[derive(Model, Serialize, Deserialize, Api)]
#[model(table = "posts", soft_deletes, fillable(title, body, user_id), has_many(comments = Comment))]
pub struct Post {
    pub id: i64,
    pub title: String,
    pub body: String,
    #[model(belongs_to = User)]
    pub user_id: i64,
    pub deleted_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}
```

```rust
let db = ctx.db()?;
let post = Post::find(db, 7).await?;                         // Option<Post>
let all = Post::all(db).await?;
let page = Post::query(db).where_eq("user_id", 1).latest().paginate(1, 20).await?; // page.data, page.meta
let created = Post::create(db, input).await?;                // fillable columns only
let updated = post.update(db, changes).await?;
post.delete(db).await?;                                      // soft delete with soft_deletes
post.restore(db).await?;
post.force_delete(db).await?;
let author = post.user(db).await?;                           // belongs_to
let comments = post.comments(db).get().await?;               // has_many
```

| `#[model(...)]` option | Default |
| --- | --- |
| `table = "..."` | The plural snake_case of the struct name |
| `key = "..."` | `id` |
| `timestamps = false` | Timestamps on |
| `soft_deletes` | Off. `delete` sets `deleted_at`; queries skip deleted rows (`Post::with_trashed(db)` includes them) |
| `fillable(a, b)` | Every field. Only these columns are written by `create` and `update` |
| `has_many(name = Type)` | With `foreign_key = "..."`, default `<model>_id` |
| field `#[model(belongs_to = Type)]` | A method named after the field without `_id` |

### Migrations

Migrations stay in TypeScript or JavaScript, in `database/migrations`, and `npx tylix migrate` runs them, as for a Node app. See [Migrations](/docs/migrations). After a migration adds a column, add the field to your structs.

## Authentication

`.auth()` on the `App` gives you every route `make:auth` writes for Node, on the same tables, cookies and tokens:

| Route | |
| --- | --- |
| `POST /api/register` | Sign up |
| `POST /api/login`, `POST /api/auth/logout` | Log in and out |
| `POST /api/auth/refresh` | A new access token from the refresh cookie |
| `GET /api/me` | The signed-in user, with `access` (roles and permissions) |
| Email verification, sessions, change, forgot and reset password | As in [Authentication](/docs/authentication) |
| Google and GitHub sign-in | With the same `.env` settings |

The access token lives `auth.tokenExpiresInSeconds` from `tylix.config` (15 minutes by default, at most an hour). The `.tyx` auth pages and `useAuth` work unchanged.

## Roles and permissions

After `npx tylix make:permissions`, check permissions in a handler or guard the route:

```rust
async fn publish(ctx: Ctx, user: AuthUser, Path(id): Path<i64>) -> Result<StatusCode, Error> {
    ctx.authorize(&user, "posts.publish").await?;   // 403 { error, required } when missing
    if ctx.can(&user, "posts.feature").await? { /* ... */ }
    let access = ctx.access(&user).await?;          // roles and permissions
    Ok(StatusCode::NO_CONTENT)
}
```

Resource rules, which decide per row, are registered on the `App`:

```rust
tylix::App::new()
    .permission_rule("posts.update", |c| c.granted || c.resource["user_id"] == c.user["id"])
```

```rust
let allowed = ctx.can_on(&user, "posts.update", &serde_json::to_value(&post)?).await?;
```

Rules written in JavaScript in `app/permissions` don't run in a Rust app: write them in Rust.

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

Pages join with `useChannel("chat")`, unchanged. See [Channels](/docs/channels) for handlers, the frontend side and nginx. `npx tylix make:channel chat` adds a channel to `server/src/channels.rs`.

## PDF and Excel

```rust title="server/src/pdfs/invoice.rs"
use tylix::documents::{Format, Pdf, column, table};

pub fn invoice(items: &[InvoiceItem]) -> Pdf {
    Pdf::new()
        .title("Invoice")
        .page_numbers()
        .h1("Invoice")
        .table(
            table(items)
                .col("Item", "name")
                .add(column("Price", "price").format(Format::Currency).align("right"))
                .zebra(),
        )
}
```

```rust
async fn download(ctx: Ctx) -> Result<Response, Error> {
    let items = /* ... */;
    ctx.download(&invoice(&items), "invoice.pdf").await
}

let book = Workbook::new().sheet(sheet("Orders").col("Order", "id").rows(&rows));
ctx.download(&book, "orders.xlsx").await
```

Mixed content goes in `items![...]`: `stack(items![h2("Acme"), "1 Main Street", qr(url, 72.0)])`. Anything without a method of its own is set with `.set(key, value)`, using the key the JavaScript description has.

The builders make the same description `@tylix/pdf` and `@tylix/excel` render in Node, so a document comes out the same from every backend. Rendering runs in a Node worker the binary starts on the first document and keeps (two at most, stopped after five idle minutes), so production needs Node next to the binary. `ctx.download_with(&doc, name, DownloadOptions { inline: true, ..Default::default() })` shows it in the browser instead, `ctx.attachment(&doc, name)` makes a mail attachment, and `ctx.documents().read_xlsx(&bytes, None)` reads a workbook back into rows. See [PDF documents](/docs/pdf) and [Excel & CSV](/docs/excel) for what a document can hold.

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

## Generators

The `make:*` commands write Rust in a Rust app:

| Command | Writes |
| --- | --- |
| `npx tylix make:feature Product name:string price:number` | `server/src/routes/products.rs` (a `Model`, a `Validate` input and CRUD routes answering like the Node feature controller) and a migration |
| `npx tylix make:api Report --method=get --path=/api/report` | `server/src/routes/report.rs` with one handler, registered in `routes/mod.rs` |
| `npx tylix make:service Billing` | `server/src/services/billing.rs` |
| `npx tylix make:job SendInvoice` | `server/src/jobs/send_invoice.rs`, registered in `jobs/mod.rs` |
| `npx tylix make:channel chat` | The channel in `server/src/channels.rs`, and a demo page |
| `npx tylix make:pdf Invoice` | `server/src/pdfs/invoice.rs`, a `Pdf` builder |
| `npx tylix make:export Orders` | `server/src/exports/orders.rs`, a `Workbook` builder |
| `npx tylix make:mail Welcome` | `resources/mail/welcome.html` |
| `npx tylix make:migration add_sku_to_products` | A migration, as for Node |
| `npx tylix make:page`, `make:component`, `make:capability` | `.tyx` files, as for Node |

Commands that only write Node code refuse to run and say what to do instead: `make:controller` (use `make:api` or `make:feature`), `make:validator` (`#[derive(Validate)]`), `make:model` (`#[derive(Model)]`), `make:observer` (put the work in the route, or queue a job), `make:trait` (`make:service`), `field:add` and `field:remove` (a migration, then edit the struct), and `remove:feature` (delete the file and its line in `routes/mod.rs`, then drop the table in a migration).

## Tinker

`npx tylix tinker` works in a Rust app. The first call to `request()` or `routes()` builds and starts the binary; after that they go through it:

```js
tylix> routes()
API routes:
  GET     /api/posts        🔒 login required  (server/)
  POST    /api/login        (server/)

tylix> request("GET", "/api/posts", { as: 1 })
{ status: 200, data: [ { id: 3, title: 'Hello', ... } ] }

tylix> db.all("SELECT id, email FROM users LIMIT 5")
tylix> seed()            // runs your Rust seeders (tylix db:seed)
```

There are no JavaScript models to load, so read tables with `db.all(sql)` and call your API with `request()`. See [Tinker](/docs/tinker).

## Building and deploying

```bash
npm run build          # npx tylix build
npx tylix migrate
npx tylix start
```

`tylix build` compiles the pages, writes `.tylix/config.json` (what `tylix.config` sets, without secrets), then runs `cargo build --release`. The build script packs the compiled pages, that config, `resources/mail` and `public/` into the binary:

```text
server/target/release/my-app       one file: API + pages + public/ + mail views
```

(The name is your crate's name from `server/Cargo.toml`; with `CARGO_TARGET_DIR` set, it's under that folder.)

`tylix start` runs that binary with `NODE_ENV=production`. It's a single multi-threaded process, so there's no `--workers`.

With a React, Vue, Svelte or Angular frontend the binary carries the built frontend (`dist/client`) too. Server rendering needs Node 22 and `dist/server` next to it, for the render workers the binary starts; with `ssr: false` the binary is all you deploy. See [Server rendering on Rust and Go](/docs/frontends#on-rust-and-go-render-workers).

`npx tylix deploy:init docker` (or `fly`, `render`, `railway`, `pm2`) writes the files for a host. The Dockerfile's build stage has Rust and a C compiler for `tylix build`, and only the release binary goes into the image, next to Node (which runs migrations and the documents worker).

`npx tylix check` runs `cargo check` on `server/` along with the `.tyx` checks, so one command gates CI (`--no-backend` skips the Rust part).

### Running the binary yourself

You can also run the binary directly, without Node. It reads `.env` (and `.env.production` when `NODE_ENV` or `APP_ENV` is `production`) from its working directory, layered over the embedded config, so run it from a folder with your `.env`, and the SQLite file if you use SQLite.

```bash
cd /srv/my-app
NODE_ENV=production ./server/target/release/my-app                  # the web server on PORT
NODE_ENV=production ./server/target/release/my-app queue:work        # jobs (--poll <ms>, default 2000)
NODE_ENV=production ./server/target/release/my-app schedule:work     # scheduled tasks
NODE_ENV=production ./server/target/release/my-app channels:work     # channels on CHANNELS_PORT
NODE_ENV=production ./server/target/release/my-app db:seed --class DatabaseSeeder
```

`npx tylix queue:work`, `schedule:work`, `channels:work` and `db:seed` do the same: in production they run the release binary, and in development they build a debug one first.

> [!NOTE]
> Migrations need Node: run `npx tylix migrate` on the server, or from CI against the production `DATABASE_URL`, before starting a new binary.

### systemd

```ini title="/etc/systemd/system/my-app.service"
[Unit]
Description=my-app (Tylix, Rust)
After=network.target

[Service]
User=www-data
WorkingDirectory=/srv/my-app
Environment=NODE_ENV=production
Environment=PORT=3000
ExecStart=/srv/my-app/server/target/release/my-app
Restart=always
RestartSec=2
KillSignal=SIGTERM
TimeoutStopSec=30

[Install]
WantedBy=multi-user.target
```

Make one unit per worker the same way, with `ExecStart=... queue:work`, `... schedule:work` or `... channels:work`. The binary stops gracefully on `SIGINT` and `SIGTERM`.

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now my-app my-app-queue my-app-schedule
journalctl -u my-app -f
```

Behind nginx, a Rust app is configured exactly like a Node app: see [Deployment](/docs/deployment#nginx). It serves `/health` and `/ready` for load balancers, sets the security headers and honours `TRUST_PROXY`.

### Building for another machine

Build on the same OS and CPU architecture as the server (or in CI on a matching image), then copy the binary, `.env` and, for SQLite, the database file. `public/` and the pages are inside the binary. Uploads written at runtime (the starter's `POST /api/uploads`) go to `public/uploads` in the working directory, so keep that folder between releases.

## Settings

The binary reads the same settings as Node: defaults, then `.tylix/config.json` (from `tylix.config`, written by `tylix build`), then `.env` files, then the environment. Change `tylix.config` and run `tylix build` again; change `.env` and restart. `npx tylix doctor` shows every value and where it came from.

## Not supported yet

- MongoDB.
- Permission rules written in JavaScript (`app/permissions`): write them with `App::permission_rule`.
- Model observers: they only run for writes made by Node code.
- Publishing the crates on crates.io: the scaffold depends on them through Git.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| `cargo: command not found` | Install Rust with rustup, then open a new terminal (or `source ~/.cargo/env`) |
| `linker 'cc' not found` | Install a C toolchain: `build-essential`, `gcc` or Xcode command line tools |
| The first `npm run dev` seems stuck | Cargo is compiling the dependencies, which takes a few minutes once. Watch the terminal |
| `failed to fetch` / Git errors on the first build | The crates come from GitHub: check network access to `github.com` |
| ``the trait `TsType` is not implemented`` / "has no TypeScript type" | Add `#[derive(Api)]` to the type, or register the route with `r.untyped()` |
| The binary stops at startup right after a change to `routes/` | Two routes may share a method and path. Rename one; the startup error names the route |
| `server/target/release/... doesn't exist yet. Run "tylix build" first.` | `tylix start` and production workers need a release build |
| Logging in takes seconds in development | The `[profile.dev.package.*]` lines in `Cargo.toml` were removed. Put them back |
| `roles and permissions aren't set up` | Run `npx tylix make:permissions` and migrate |
| `make:controller writes Node code, which this app doesn't run` | Use the Rust generator named in the message |
| API calls answer `502` in development | The crate doesn't compile. The error is in the terminal and on every page |
