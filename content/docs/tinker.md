---
title: Tinker
description: A prompt inside your app, with its models, services, database and API loaded. Query and change data, call routes as any user, look at jobs, run scripts, and open production safely. For Node, Rust and Go apps.
---

```bash
npx tylix tinker          # or: npm run tinker
```

```text
Tylix Tinker — type help() for commands.
Models loaded: Post, User
Services loaded: Billing

tylix> Post.where("published", true).count()
42
```

Tinker opens a Node REPL inside your project. Before the prompt appears it:

- builds your app's API the way `npx tylix dev` does, but without the frontend (no pages, no Vite), so every route and middleware is registered;
- connects the database from your config and `.env`;
- loads every file in `app/models` and `app/services` by name (in a [Rust or Go app](#rust-and-go-apps), it makes the models from your tables);
- adds a set of helpers: `request()`, `show()`, `jobs()`, `describe()`, `db` and more.

`help()` lists everything. `help("request")` explains one helper with examples, and `help(Post)` one model.

If the app can't be built (a broken routes file, say), Tinker still opens with a warning and connects the database directly, so you can use it to find the problem. `routes()` and `request()` work again after you fix the file and call `reload()`.

> [!NOTE]
> This page describes Tylix 3.2. The production guard, read-only mode, `--file`, `show()` for queries, `exportRows()`, the job and schedule helpers and the models of Rust and Go apps are new in it. An overview is on the [Tinker page](/tinker).

## Options

| Option | |
| --- | --- |
| `--eval "code"`, `-e` | Run code, print its value and exit |
| `--file script.js` | Run a file with everything Tinker knows in scope |
| `--read-only` | The database refuses every write |
| `--production` | Open the production database, read-only |
| `--production --write` | ... and allow changes. Deletes ask first |
| `--safe` | Ask before deletes and bulk updates |
| `--yes` | With `--eval` or `--file`: delete without a question |
| `--connection <url>` | Use another database, or another user on the same one. Also `TINKER_DATABASE_URL` |
| `--build` | Rust and Go: build the backend before the prompt opens |
| `--verbose` | With `--eval` or `--file`: print an error's stack |
| `--history`, `--no-history` | Save the lines you type, or don't. Also `TINKER_HISTORY=0` |

An option Tinker doesn't know is an error, so a mistyped `--read-only` never opens a session that can write.

## Working safely

### On production

With `APP_ENV=production` or `NODE_ENV=production`, Tinker doesn't open by itself:

```text
$ npx tylix tinker
Error: This is the production database (shop). Run `tylix tinker --production` to continue, or `--read-only` to inspect it safely.
```

- `--production` opens it **read-only**, after you type the app's name.
- `--production --write` allows changes, and asks before every delete, bulk update, `DROP`, `TRUNCATE` and `ALTER`.

A script needs the flags too: `npx tylix tinker --production -e 'User.count()'` only reads, and one that deletes needs `--production --write --yes`.

A production session doesn't save its history unless you add `--history`. Each `request()` with `as` is written to the app's log, with the user it ran as and who ran it.

### Read-only

`--read-only` works anywhere. The database itself enforces it: SQLite opens the file read-only, and PostgreSQL, CockroachDB, MySQL and MariaDB get a read-only session on every connection. (MongoDB has no such session, so Tinker refuses the writes itself.)

```text
tylix> Post.create({ title: "Hi" })
DatabaseError: attempt to write a readonly database
```

`request()` with `POST`, `PUT`, `PATCH` or `DELETE`, `dispatch()`, `migrate()`, `seed()` and cache writes are refused with a message. `exportRows()` still works.

To be sure for good, give Tinker a database user that can only read:

```bash
TINKER_DATABASE_URL=postgres://reader:...@db.internal/shop npx tylix tinker --production
```

### A question before anything is lost

With `--safe`, and always with `--production --write`, Tinker counts the rows first:

```text
tylix> Post.where("status", "spam").delete()
About to DELETE 318 rows
  Model:       Post (posts)
  Condition:   where status = 'spam'
  Environment: production (shop)
Continue? [y/N]
```

Any answer but yes stops the line, so nothing after it runs either. It asks about what you type. It doesn't ask about what a service or a route you call does.

### History

The lines you type are kept in `.tylix_tinker_history` in the project, so `↑` finds them next time. Lines that hold a password, token or key are never saved. `history.clear()` empties the file. New apps have it in `.gitignore`, and `npx tylix doctor` tells you when an older app doesn't.

## No `await` needed

Every result is awaited before it's printed, so you see rows instead of `Promise { <pending> }`:

```js
tylix> User.find(1)
User { id: 1, name: 'Ann', email: 'ann@example.com', ... }
```

Assign with `await` when you want to keep a value for later lines:

```js
tylix> const user = await User.first()
tylix> user.email
'ann@example.com'
```

Results are printed in color, four levels deep and up to 50 array items. To see rows as a table, use [`show()`](#rows-as-tables).

## Models

Each file in `app/models` is imported, and its export named like the file becomes a global: `app/models/Post.ts` gives you `Post`. The whole ORM is available. See [Database & ORM](/docs/js/database).

```js
Post.all()
Post.find(1)
Post.create({ title: "Hello", body: "…" })     // fillable fields only
Post.update(1, { title: "Hi" })
Post.delete(1)
Post.where("views", ">", 100).latest().limit(5).get()
Post.whereIn("id", [1, 2, 3]).get()
Post.pluck("title", "id")                      // { 1: "Hello", ... }
Post.paginate({ page: 2, limit: 10 })
User.firstOrCreate({ email: "a@b.com" }, { name: "Ann" })
```

Some helpers tell you about a model:

| Helper | |
| --- | --- |
| `models()` | Every loaded model and its table |
| `help(Post)`, `info(Post)` | Table, fillable fields, timestamps and row count |
| `methods(Post)` | Static and instance methods, including inherited ORM methods |
| `relations(Post)` | The relations it declares, and how to load them |
| `observers(Post)` | The observers that run when a row is written here |
| `globals()` | Every name Tinker put in scope |

### After you edit a file

```text
reload()             models, services and routes
reload.models()      app/models
reload.services()    app/services
reload.routes()      builds the API again
```

Edited files are read again, and so are the files they import. Rows and classes you kept in a variable stay as they were, so fetch them again. A file that can't be loaded is reported with its line, and its name keeps the version from before.

## Rows as tables

`show()` prints a table that fits your terminal. More rows than fit are shown a screen at a time:

```js
show(Post)                                  // every row
show(Post.where("status", "published"))     // a query, without .get()
show(Post.find(1))                          // one row, a line per column
show(Post.paginate({ page: 2 }))            // a page, then its totals
show(db.all("SELECT ..."))
```

## The tables themselves

```text
tylix> describe("posts")
column       type     nullable  default  key
───────────  ───────  ────────  ───────  ───────
id           integer                     primary
title        text     yes
body         text     yes
user_id      integer  yes                index
created_at   text     yes
```

`indexes("posts")` and `foreignKeys("posts")` print the rest, and `tables()` lists the tables. They work on every database Tylix supports.

## Query expressions in depth

Everything below works at the prompt and in `--eval`. Every expression returns plain objects (rows), arrays or numbers, so you can keep chaining in JavaScript.

### Reading rows

| Expression | Returns |
| --- | --- |
| `Post.all()` | Every row |
| `Post.find(1)` | One row by id, or `null` |
| `Post.findOrFail(1)` | One row; throws `Post with id 1 not found.` when missing |
| `Post.first()` | The first row, or `null` |
| `Post.latest().first()` | The newest row by `created_at` (`oldest()` for the first) |
| `Post.latest("published_at").first()` | Newest by another column |
| `Post.count()` | The number of rows |
| `Post.exists()` | `true` if the table has any row |
| `Post.pluck("title")` | One column as an array: `['Hello', 'Second']` |
| `Post.pluck("title", "id")` | An object keyed by the second column: `{ 1: 'Hello', 2: 'Second' }` |

### Conditions

`where(column, value)` means `=`; `where(column, operator, value)` takes any of these operators: `=`, `!=`, `<>`, `>`, `<`, `>=`, `<=`, `LIKE`, `IN`, `NOT IN`.

```js
Post.where("status", "published").get()
Post.where("views", ">", 100).get()
Post.where("views", ">=", 10).where("views", "<", 100).get()     // conditions are ANDed
Post.where("status", "<>", "draft").get()
Post.where("title", "LIKE", "%tylix%").get()                     // LIKE ignores case on every database
Post.where("title", "LIKE", "Intro%").get()                       // starts with
Post.where("deleted_at", null).get()                              // IS NULL
Post.whereNull("deleted_at").get()
Post.whereNotNull("published_at").get()
Post.whereIn("id", [1, 2, 3]).get()
Post.whereNotIn("status", ["spam", "banned"]).get()
Post.where("id", "IN", [1, 2, 3]).get()                           // same as whereIn
```

Finish a chain with `get()` (every match), `first()` (one or `null`), `count()`, `exists()`, `pluck(...)` or `delete()`:

```js
Post.where("status", "draft").count()                    // 12
Post.where("user_id", 1).exists()                        // true
Post.where("status", "published").pluck("title", "id")   // { 1: 'Hello', ... }
Post.where("created_at", "<", "2026-01-01").delete()     // deletes every match, returns how many
```

`delete()` on a query needs at least one condition, so a typo can't empty a table. It deletes in one statement, so model observers don't run.

### Columns, order and paging

```js
Post.select("id", "title").latest().limit(5).get()
Post.query().where("status", "published").orderBy("title", "ASC").get()
Post.query().orderBy("views", "DESC").limit(10).offset(20).get()   // rows 21–30
Post.paginate({ page: 2, limit: 10 })
Post.paginate({ page: 1, limit: 20, where: { status: "published", user_id: 1 } })
```

`paginate()` returns `{ data, meta: { page, limit, total, totalPages } }`. `limit` is capped at 100. Its `where` takes equality conditions only; for anything else, use a query with `limit()` and `offset()`.

Column names must be plain identifiers (letters, digits and `_`). `IN` lists take at most 1000 values and can't contain `null`.

### Writing rows

```js
Post.create({ title: "Hello", body: "…", user_id: 1 })         // the new row; only fillable fields are written
Post.update(1, { title: "Hi" })                                // the updated row
Post.updateWhere({ status: "draft", user_id: 1 }, { status: "archived" })  // how many rows changed
Post.delete(1)                                                 // always true
Post.destroy(1, 2, 3)                                          // how many of them existed
User.firstOrCreate({ email: "ann@example.com" }, { name: "Ann" })
User.updateOrCreate({ email: "ann@example.com" }, { name: "Anna" })
```

`create`, `update`, `delete` and `destroy` run the model's observers (`creating`, `created`, `updating`, ...), so creating a user from Tinker sends the welcome email job exactly as signing up does. `updateWhere` and query `delete()` are bulk statements and skip observers.

A field that isn't in the model's `fillable` list is silently left out. If nothing fillable is left, `create` and `update` throw `No fillable fields provided`. Check the list with `info(Post)`.

### Relations

```js
relations(Post)                              // what the model declares
Post.with("author").latest().limit(5).get()  // rows with their author
Post.with("author", "comments.author").get() // several, and nested ones
Post.load(rows, "comments")                  // onto rows you have
```

Each relation is one query, however many rows there are. Without [declared relations](/docs/js/database#relations), join two models by hand:

```js
const post = await Post.find(1)
Post.belongsTo(post, "user_id", User)      // the post's author
User.hasMany(await User.find(1), Post, "user_id")  // the user's posts
```

### Working with results in JavaScript

Results are ordinary arrays and objects, so the whole language is available:

```js
tylix> const posts = await Post.where("status", "published").get()
tylix> posts.map((p) => p.title)
tylix> posts.filter((p) => p.views > 100).length
tylix> Object.groupBy(posts, (p) => p.user_id)
tylix> posts.reduce((sum, p) => sum + p.views, 0)
tylix> show(posts.map(({ id, title, views }) => ({ id, title, views })))
```

Group and count in SQL when the table is big, instead of loading every row:

```js
db.all("SELECT status, COUNT(*) AS n FROM posts GROUP BY status ORDER BY n DESC")
db.all("SELECT DATE(created_at) AS day, COUNT(*) AS signups FROM users GROUP BY day ORDER BY day DESC LIMIT 14")
```

### Transactions

Run several writes so that either all of them happen or none do:

```js
tylix> transaction(async () => {
...      await Account.update(1, { balance: 50 })
...      await Account.update(2, { balance: 150 })
...    })
```

Every query awaited inside the function is part of the transaction. If it throws, everything is rolled back. Works on SQLite, PostgreSQL, CockroachDB, MySQL and MariaDB, not MongoDB.

## Services

Files in `app/services` are imported by name the same way, so `app/services/Billing.ts` exporting `Billing` is available as `Billing`:

```js
tylix> Billing.invoiceTotal(7)
1250
```

A file whose export doesn't match its name is skipped. If a model or service throws while importing, Tinker prints the file and line and loads the rest.

## Your API

`request(method, url, options)` calls your app's own API in-process. Requests go through the same router, middleware, validation and auth as a real one. No server or port is needed, and you don't have to log in.

```js
request("GET", "/api/public/posts")                          // as a guest
request("GET", "/api/posts", { as: 1 })                      // as user 1
request("POST", "/api/posts", { as: user, body: { title: "Hi", body: "…" } })
request("GET", "/api/posts", { headers: { "accept-language": "fr" } })
```

```js
{ status: 201, data: { data: { id: 43, title: 'Hi', ... } } }
```

| Option | |
| --- | --- |
| `as` | A user id or any object with an `id`. The request carries a five-minute access token for that user, signed with your app's `AUTH_SECRET`, which is the same token logging in gives them |
| `body` | The request body, for `POST`, `PUT` and `PATCH` |
| `headers` | Extra request headers |

The URL must be a path starting with `/`. It returns `{ status, data }`.

This is the same requester `@tylix/cli/testing` uses, so a call that works here works the same way in a test.

`routes()` lists every API route the server registers and where it came from, followed by the page routes:

```text
tylix> routes()
API routes:
  GET     /api/posts       🔒 login required  (feature)
  POST    /api/posts       🔒 login required  (feature)
  GET     /api/public/posts  (app/routes)
  POST    /api/auth/login    (built-in auth)

Page routes:
  GET     /
  GET     /home
  GET     /posts/:id
```

In a React, Vue or Svelte app, page routes come from the router file in `app/views`, and `routes()` points you to it.

## Database

`db` is the connected adapter, for raw SQL:

```js
db.all("SELECT * FROM posts WHERE views > ?", [100])    // many rows
db.get("SELECT * FROM posts WHERE id = ?", [1])         // one row
db.run("UPDATE posts SET published = ? WHERE id = ?", [true, 1])
```

| Helper | |
| --- | --- |
| `tables()` | Tables, or collections on MongoDB, in the connected database |
| `describe()`, `indexes()`, `foreignKeys()` | [One table's structure](#the-tables-themselves) |
| `migrate()` | Run pending migrations, like `npx tylix migrate` |
| `seed()` | Run `app/seeders/DatabaseSeeder.ts` (or `.js`) |
| `transaction(async () => { ... })` | [Everything or nothing](#transactions) |

Tinker uses the database your config points to, unless you name another with `--connection`. Observers don't run for `db.run()`.

### Exporting rows

```js
exportRows(Post, "posts.csv")
exportRows(Post.where("status", "live"), "exports/live.xlsx")
exportRows(db.all("SELECT ..."), "report.json")
```

The file's ending picks the format; `.xlsx` needs [`@tylix/excel`](/docs/js/excel). A model or query is read a page at a time, so the table can be of any size. Files go in the app's folder, and one that exists is kept unless you pass `{ overwrite: true }`.

## Jobs, schedule, cache and mail

```js
dispatch("SendWelcomeEmail", { userId: 1 })                 // queue a job
dispatch("SendWelcomeEmail", { userId: 1 }, { delay: 60 })  // run in a minute
```

`dispatch()` only adds the job to the queue. Run `npx tylix queue:work` to process it. See [Queues, schedules & channels](/docs/js/background-jobs).

| Helper | |
| --- | --- |
| `jobs()` | Jobs waiting or running, newest first |
| `jobs({ status: "done", limit: 10 })` | `pending`, `processing`, `done` or `failed` |
| `failedJobs()` | The failed ones, with their error |
| `retryJob(12, 13)` | Back on the queue, with the attempts reset |
| `forgetJob(12)` | Deletes a failed job |
| `schedule()` | The scheduled tasks and when each runs next |

`cache` is the app cache:

```js
cache.set("stats:home", { posts: 42 }, 60)   // ttl in seconds; leave it out to keep it
cache.get("stats:home")
cache.has("stats:home")
cache.forget("stats:home")
cache.clear("user:")                         // every key starting with user:
cache.remember("stats:home", 60, () => Post.count())
```

`cacheEntries()` lists the rows of the cache table. Use it when `STORE_DRIVER` is `database`.

`mail()` prints the mail driver, sender and SMTP host, and imports the functions from `app/mail/mailer.ts` so you can call them:

```text
tylix> mail()
Driver: log (messages are logged, not sent)
From:   hello@example.com
Mailer: app/mail/mailer.ts
Functions: sendVerificationEmail, sendPasswordResetEmail

tylix> const { mail: mailConfig } = await import("@tylix/shared").then((m) => m.loadConfig(process.cwd(), "typescript"))
tylix> sendPasswordResetEmail(user, "test-token", mailConfig)
```

With the `log` driver the message is written to the log instead of being sent, so this is a safe way to check what an email looks like.

## Project and config

| Helper | |
| --- | --- |
| `app()` | Name, environment, backend, database, store, mail and versions |
| `diagnostics()` | Checks what the running app needs (below) |
| `config()` | The resolved config: defaults, `tylix.config` and `.env` combined |
| `env()` | Environment variables, without `npm_*` ones |
| `features()` | Each feature's `feature.json` from `app/Features` |
| `pages()` | Page files in `app/pages`, or `app/views/pages` for React, Vue and Svelte apps |

```text
tylix> diagnostics()
✔ database                      sqlite database.sqlite
✔ pending migrations            none (8 applied)
✔ store and cache               database
✔ jobs                          0 waiting, 0 failed
✔ mail                          log: messages are logged, not sent
✔ API                           27 routes
✔ models and services           Post, User
All good.
```

`npx tylix doctor` checks the whole project; `diagnostics()` looks at the app from the inside.

`config()` and `env()` mask secrets. Any value whose name looks like a secret (`AUTH_SECRET`, `DATABASE_PASSWORD`, `apiKey`, `STRIPE_KEY`, `accessToken` and so on) prints as `••••••••`, and so does the password in URLs such as `mongodb://user:••••••••@host`.

## Scripting with `--eval`

`--eval` (or `-e`) runs code with the same models, services and helpers in scope, prints the result and exits. The database connection is closed afterwards.

```bash
npx tylix tinker --eval 'User.count()'
npx tylix tinker -e 'Post.where("published", false).pluck("title")'
npx tylix tinker -e 'request("GET", "/api/posts", { as: 1 })'
```

`await` is implicit for a single expression. For several statements, use `await` and `return` the value you want printed:

```bash
npx tylix tinker --eval 'const u = await User.first(); return u.email'
```

Nothing is printed when the value is `undefined`. If the code throws, the message goes to stderr (`--verbose` adds the stack) and the exit code is 1, so you can use `--eval` in scripts and CI:

```bash
npx tylix tinker -e 'const n = await Post.count(); if (n === 0) throw new Error("no posts")'
```

Every helper works in `--eval` too. Names a helper adds are available on the lines after it:

```bash
npx tylix tinker -e 'await mail(); return typeof sendPasswordResetEmail'
```

## Scripts with `--file`

A longer job goes in a file, which you can review and keep in git:

```js title="scripts/fix-orders.js"
const stuck = await Order.where("status", "processing").where("updated_at", "<", "2026-01-01").get()
for (const order of stuck) {
  await Order.update(order.id, { status: "failed" })
}
return `${stuck.length} orders fixed`
```

```bash
npx tylix tinker --file scripts/fix-orders.js
npx tylix tinker --production --write --file scripts/fix-orders.js
```

The file sees what the prompt sees: models, services and helpers. Write `await`, and `return` what should be printed. There are no `import` lines; use `const { x } = await import("./x.js")`. An error prints its message and line, and the command fails. `.ts` files work too.

## Recipes

### Who is this user, and what can they do?

```js
tylix> const ann = await User.where("email", "ann@example.com").first()
tylix> request("GET", "/api/me", { as: ann })
{ status: 200, data: { id: 4, name: 'Ann', email: 'ann@example.com', ... } }
```

`/api/me` returns the user exactly as the browser gets it, without the password hash. With roles and permissions set up, it includes their `access`. To change them, use the [permission commands](/docs/js/permissions) or the models directly.

### Reproduce a bug as a specific user

```js
tylix> request("PUT", "/api/posts/7", { as: 4, body: { title: "" } })
{ status: 422, data: { errors: { title: ['Give the post a title.'] } } }

tylix> request("DELETE", "/api/posts/7", { as: 9 })
{ status: 403, data: { error: "You don't have permission to delete this post." } }
```

The request runs the same middleware, validation and permission checks as one from a browser, so you see exactly what that user would.

### Verify a user's email or reset a stuck account

```js
tylix> User.updateWhere({ email: "ann@example.com" }, { email_verified_at: new Date().toISOString() })
1
```

### Create an admin

```js
tylix> const admin = await User.firstOrCreate({ email: "admin@example.com" }, { name: "Admin" })
```

Then give it a role: `npx tylix permission:assign admin admin@example.com`. Use the sign-up page or the password reset flow to set the password, so it's hashed as usual.

### Find data problems

```js
// Posts whose author no longer exists
db.all("SELECT p.id, p.title FROM posts p LEFT JOIN users u ON u.id = p.user_id WHERE u.id IS NULL")

// Duplicate emails, ignoring case
db.all("SELECT LOWER(email) AS email, COUNT(*) AS n FROM users GROUP BY LOWER(email) HAVING COUNT(*) > 1")
```

`db` sends SQL as written, in your database's dialect, with `?` placeholders for values.

### Fix data in bulk, safely

Count first, change second, count again:

```js
tylix> Post.where("status", "draft").where("created_at", "<", "2025-01-01").count()
37
tylix> Post.updateWhere({ status: "draft" }, { status: "archived" })
37
tylix> Post.where("status", "draft").count()
0
```

For a change across several tables, wrap it in `transaction()` (above).

### Test a job without the worker

`dispatch()` only queues it. To run a job's code right away and see its errors, import it and call `handle`:

```js
tylix> const { SendWelcomeEmail } = await import(process.cwd() + "/app/jobs/SendWelcomeEmail.ts")
tylix> SendWelcomeEmail.handle({ userId: 1 }, { attempt: 1 })
```

Look at the queue itself with `jobs()` and `failedJobs()`, and put a job back with `retryJob(12)`.

### Send a live message to open pages

```js
tylix> const { broadcast } = await import("@tylix/core")
tylix> broadcast("notifications", { text: "Maintenance at 22:00" })
```

Every browser on the `notifications` channel receives it, as long as `npx tylix channels:work` is running. See [Channels](/docs/js/channels).

### Warm or clear the cache after a deploy

```js
cache.forget("stats:home")
cache.clear("posts:")                                  // every key starting with posts:
cache.remember("stats:home", 300, async () => ({ posts: await Post.count(), users: await User.count() }))
```

### Check what production would use

```bash
APP_ENV=production npx tylix tinker --production -e 'config()'
```

With `APP_ENV=production`, `.env.production` is loaded. Secrets are masked, and the session can only read.

## Scripts and CI

`--eval` makes Tinker a small scripting tool. Some patterns:

```bash
# A number for a shell script
POSTS=$(npx tylix tinker -e 'Post.count()')

# JSON for another tool
npx tylix tinker -e 'return JSON.stringify(await Post.latest().limit(5).get())' | jq '.[].title'

# Fail a deploy check when something is wrong
npx tylix tinker -e 'if (await User.count() === 0) throw new Error("no users: did the seeder run?")'

# A smoke test of the real API after migrating
npx tylix tinker -e 'const r = await request("GET", "/api/public/posts"); if (r.status !== 200) throw new Error(`status ${r.status}`)'
```

Return `JSON.stringify(...)` when another program reads the output.

## Rust and Go apps

In an app with `backend: "rust"` or `"go"`, the API is your compiled server, and Tinker works around it:

```text
Tylix Tinker — type help() for commands.
API: Go (server/). routes() and request() use it.
```

- **Models come from your tables.** `posts` gives you `Post`, with `Post.where(...)`, `Post.with("user")` and the rest, and no model file. Columns and foreign keys are read from the database, and rows with a `deleted_at` are hidden, as your server hides them.
- `request()` and `routes()` build and start the binary the first time you call them, then reuse it. `--build` does it before the prompt opens.
- `reload()` builds it again when it is running.
- `seed()` runs your Rust or Go seeders, like `npx tylix db:seed`.

```js
tylix> Post.with("user").latest().limit(3).get()
tylix> request("POST", "/api/posts", { as: 1, body: { title: "From Tinker", body: "…" } })
```

Rows you write through these models don't go through your server's code: no validation, no hooks. Use `request()` when that matters. See [Rust](/docs/rust/tooling#tinker) and [Go](/docs/go/tooling#tinker).

## REPL tips

Tinker is Node's REPL, so its built-in commands work too:

| Command | |
| --- | --- |
| `.editor` | Multi-line mode: paste or write a block, then `Ctrl+D` to run it |
| `.load file.js` | Run a file's lines in this session, keeping what it defines |
| `.save file.js` | Save this session's input to a file |
| `.break` / `.clear` | Abandon a multi-line input |
| `Tab` | Complete names: models, helpers, methods (`Post.wh` + `Tab`) |
| `↑` / `↓` | History, kept in `.tylix_tinker_history` |

Keep repeated snippets in a file and `.load` it, for example a `scratch/admin.js` that defines a few helper functions.

## Leaving

Type `.exit`, call `exit()` or press `Ctrl+D`. `exit()` closes the database connection first. `.clear` resets a multi-line input you've started.
