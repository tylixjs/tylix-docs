---
title: Database
description: The query builder, raw SQL, models and migrations from Rust.
---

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

### Read replicas

With `DATABASE_REPLICA_HOSTS=db2,db3:5433` in `.env`, `replica()` reads from one of them:

```rust
let posts: Vec<Post> = ctx.db()?.replica().table("posts").limit(20).get_as().await?;
```

See [Read replicas](/docs/js/database#read-replicas) for what happens when one is down.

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

### Relations of a list

`post.user(db)` in a loop is one query per post. For a list, load them together:

```rust
use tylix::db::eager::{belongs_to_in, has_many_in, key_of};

let users = belongs_to_in::<User>(db, posts.iter().map(|p| json!(p.user_id)).collect()).await?;
let comments = has_many_in::<Comment>(db, "post_id", posts.iter().map(|p| json!(p.id)).collect()).await?;

for post in &posts {
    let author = users.get(&key_of(&json!(post.user_id)));
    let replies = comments.get(&key_of(&json!(post.id)));
}
```

### Migrations

Migrations stay in TypeScript or JavaScript, in `database/migrations`, and `npx tylix migrate` runs them, as for a Node app. See [Migrations](/docs/migrations). After a migration adds a column, add the field to your structs.
