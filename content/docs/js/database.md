---
title: Database & ORM
description: Models, a query builder, observers and traits, on SQLite, PostgreSQL, MySQL, MariaDB, CockroachDB and MongoDB.
---

## Drivers

Pick one with `DATABASE_DRIVER` in `.env`. The same models and queries work on every driver.

| Driver | Uses | Notes |
| --- | --- | --- |
| `sqlite` | `node:sqlite` | A file, with nothing to install |
| `postgres` | `pg` | `DATABASE_URL`, `DATABASE_SSL=true` for hosted clusters |
| `cockroach` | `pg` | Ids count 1, 2, 3 and come back as numbers, as on PostgreSQL |
| `mysql` | `mysql2` | |
| `mariadb` | `mysql2` | |
| `mongodb` | `mongodb` | SQL-shaped calls are translated |

## Models

```ts title="app/models/Post.ts"
import { Model } from "@tylix/orm";

export class Post extends Model {
  static table = "posts";
  static fillable = ["title", "body", "user_id"];
}
```

Only the `fillable` columns can be set through `create` and `update`.

## Queries

```ts
const post = await Post.create({ title: "Hello", body: "…", user_id: 1 });
const found = await Post.find(7);
const all = await Post.all();

const recent = await Post.where("user_id", 1).latest().limit(10).get();
const published = await Post.where("published", true)
  .orderBy("created_at", "DESC")
  .limit(10)
  .get();

const first = await Post.query().where("slug", "hello").first();

await Post.update(7, { title: "New title" });
await Post.delete(7);
```

### Dates and times

Pass a `Date`. It is saved in UTC, whatever the time zone of the server or the database, and a timestamp column gives you a `Date` back:

```ts
await Post.update(7, { published_at: new Date() });
const recent = await Post.where("published_at", ">", new Date(Date.now() - 86_400_000)).get();
```

A `DATE` column has no time, and reads as midnight UTC. Format it in UTC too, or people west of London see the day before:

```ts
post.day.toLocaleDateString("en-US", { timeZone: "UTC" });
```

SQLite has no date type and keeps text, so there you get a string back. Up to 3.3.1, times were read in the server's time zone: see [Upgrading](/docs/upgrading#from-32-to-33).

### A table row by row

`each()` goes through any number of rows without loading them all. It reads 1,000 at a time, or as many as you say:

```ts
for await (const order of Order.where("status", "paid").each()) {
  await archive(order);
}
```

### Pagination

```ts
const page = await Post.paginate({ page: 2, limit: 20, where: { user_id: 1 } });
// { data: [...], meta: { page: 2, total: 134, totalPages: 7, ... } }
```

### Atomic updates

`updateWhere` changes rows only if they still match, and returns how many it changed. It's ideal for claiming work exactly once:

```ts
const claimed = await Job.updateWhere({ id, status: "pending" }, { status: "processing" }); // 1 or 0
```

### Values are compared, nothing else

On every driver, `find()`, `where()`, `update()`, `delete()` and `updateWhere()` compare with the value you pass. An object from a JSON body such as `{ "$gt": 0 }` is never read as an operator, also on MongoDB (since 3.3.1). For a comparison, name the operator: `where("age", ">", 18)`.

Still check the types of what a request sends with [`validated()`](/docs/js/validation).

## Relations

Declare how models belong together, and load related rows with one query per relation instead of one per row:

```ts title="app/models/Post.ts"
import { Model, belongsTo, hasMany } from "@tylix/orm";
import { User } from "./User.js";
import { Comment } from "./Comment.js";

export class Post extends Model {
  static table = "posts";
  static relations = {
    author: belongsTo(() => User, "user_id"),
    comments: hasMany(() => Comment, "post_id"),
  };
}
```

```ts
const posts = await Post.query().with("author", "comments.author").latest().get();
posts[0].author.name;
posts[0].comments[0].author.name;

await Post.paginate({ page: 1, limit: 20, with: ["author"] });
await Post.load(rows, "comments"); // onto rows you already have
```

| | Each row gets |
| --- | --- |
| `belongsTo(() => User, "user_id")` | The user its `user_id` names, or `null` |
| `hasMany(() => Comment, "post_id")` | A list of the comments whose `post_id` is its `id` |
| `hasOne(() => Profile, "user_id")` | The first match, or `null` |

The model is given as a function so two models can name each other. A dot loads a relation of a relation.

## Observers

Observers run code when a model changes: `creating`/`created`, `updating`/`updated` and `deleting`/`deleted`.

```bash
npx tylix make:observer Audit --model Post
```

```ts
export class Post extends Model {
  static table = "posts";
  static observers = [AuditObserver];
}
```

## Traits

Traits are reusable model behaviour, mixed in with `use`:

```ts
import { Model, Searchable, use } from "@tylix/orm";

class Post extends use(Model, Searchable({ fields: ["title", "body"] })) {
  static table = "posts";
}

const results = await Post.search("tylix");
```

```bash
npx tylix make:trait HasSlug
```

## Read replicas

List the replicas in `.env`, and wrap the reads that may be a moment behind, such as a list, a report or a search:

```dotenv title=".env"
DATABASE_REPLICA_HOSTS=db2,db3:5433
```

```ts
import { replica } from "@tylix/orm";

const posts = await replica(() => Post.query().latest().limit(20).get());
```

Everything `replica()` runs reads from the replicas in turn. One that can't be reached rests for 10 seconds. With none left, or none listed, the database itself answers, so the same code works on your computer. Only read inside it: with replicas, writes fail. Inside a transaction, reads stay in the transaction.

Works on PostgreSQL, CockroachDB, MySQL and MariaDB. In Rust it is `db.replica()`, in Go `db.Replica()`.

## Query timing

```ts
import { onQuery } from "@tylix/orm";

onQuery(({ driver, sql, durationMs }) => {
  /* log, measure */
});
```

The CLI uses this for slow-query warnings (`SLOW_QUERY_MS`) and [metrics](/docs/monitoring). Nothing is timed while no one listens.

To stop a statement that takes too long, set `DATABASE_QUERY_TIMEOUT_MS=10000`. The database ends it after 10 seconds.

## Exploring data

```bash
npx tylix tinker
```

```js
> await Post.where("published", true).count()
42
```

[Tinker](/docs/tinker) is a prompt with your models, services and routes loaded: `show(Post)` prints rows as a table, `describe("posts")` its columns and `relations(Post)` what it declares. `--eval "..."` runs one expression and exits, and `--read-only` makes sure nothing changes.
