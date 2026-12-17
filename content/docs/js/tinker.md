---
title: Tinker
description: A REPL with your models, services, database and API loaded. Query data with the full query builder, call your own routes as any user, run jobs, broadcast, inspect config, or script it all with --eval. Works in Rust apps too.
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
- imports every file in `app/models` and `app/services` by name;
- adds a set of helpers: `request()`, `routes()`, `db`, `show()`, `info()` and more.

Type `help()` at the prompt for the full list.

If the app can't be built (a broken routes file, say), Tinker still opens with a warning and connects the database directly, so you can use it to find the problem. Only `routes()` and `request()` are unavailable then.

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

Results are printed in color, four levels deep and up to 50 array items. History is kept between sessions in `.tylix_tinker_history` in the project root. You may want to add it to `.gitignore`.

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
| `info(Post)` | Table, fillable fields, timestamps and row count |
| `methods(Post)` | Static and instance methods, including inherited ORM methods |
| `show(Post.all())` | Print rows as a table. Paginated results print `data` as a table, then `meta` |
| `reload()` | Import `app/models` again after you edit a model, without restarting |

```text
tylix> info(Post)

Post
  table:      posts
  fillable:   title, body, published
  timestamps: yes
  rows:       42
```

`reload()` only re-imports models. Restart Tinker to pick up changes to services or routes.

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
const post = await Post.find(1)
Post.belongsTo(post, "user_id", User)      // the post's author
const user = await User.find(1)
User.hasMany(user, Post, "user_id")         // the user's posts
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
tylix> const { transaction } = await import("@tylix/orm")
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

A file whose export doesn't match its name is skipped. If a model or service throws while importing, Tinker prints `Could not load model <file>` and loads the rest.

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
| `migrate()` | Run pending migrations, like `npx tylix migrate` |
| `seed()` | Run `app/seeders/DatabaseSeeder.ts` (or `.js`) |

Tinker uses the database your config points to. Check `config()` before you write data, especially with a production `.env`.

## Jobs, cache and mail

```js
dispatch("SendWelcomeEmail", { userId: 1 })                 // queue a job
dispatch("SendWelcomeEmail", { userId: 1 }, { delay: 60 })  // run in a minute
```

`dispatch()` only adds the job to the queue. Run `npx tylix queue:work` to process it. See [Queues, schedules & channels](/docs/js/background-jobs).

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
| `config()` | The resolved config: defaults, `tylix.config` and `.env` combined |
| `env()` | Environment variables, without `npm_*` ones |
| `features()` | Each feature's `feature.json` from `app/Features` |
| `pages()` | Page files in `app/pages`, or `app/views/pages` for React, Vue and Svelte apps |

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

Nothing is printed when the value is `undefined`. If the code throws, the error goes to stderr and the exit code is 1, so you can use `--eval` in scripts and CI:

```bash
npx tylix tinker -e 'const n = await Post.count(); if (n === 0) throw new Error("no posts")'
```

Every helper works in `--eval` too (since 2.1.2; before that, `models()`, `reload()` and `mail()` only worked at the prompt). Names a helper adds are available on the lines after it:

```bash
npx tylix tinker -e 'await mail(); return typeof sendPasswordResetEmail'
```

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

Look at the queue itself through the `jobs` table:

```js
db.all("SELECT id, job, status, attempts, error FROM jobs ORDER BY id DESC LIMIT 10")
db.all("SELECT status, COUNT(*) AS n FROM jobs GROUP BY status")
```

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
APP_ENV=production npx tylix tinker -e 'config()'
```

With `APP_ENV=production`, `.env.production` is loaded. Secrets are masked. Be careful: from here on you are connected to whatever database that file names.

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

## Rust apps

In an app with `backend: "rust"` the API is the Rust binary, so there are no JavaScript models to load. Tinker says so when it starts:

```text
Tylix Tinker — type help() for commands.
API: Rust (server/). routes() and request() use it; db.all(sql) reads the tables directly.
```

- `request()` and `routes()` build and start the binary the first time you call them (`cargo build`, so the first call can take a while), then reuse it.
- `db.all()`, `db.get()`, `db.run()`, `tables()`, `migrate()`, `config()`, `env()` and `cache` work as in any app.
- `seed()` runs the Rust seeders, like `npx tylix db:seed`.

```js
tylix> routes()
tylix> request("POST", "/api/posts", { as: 1, body: { title: "From Tinker", body: "…" } })
tylix> db.all("SELECT id, title FROM posts ORDER BY id DESC LIMIT 3")
```

See [Rust backend](/docs/rust).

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
