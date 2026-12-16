---
title: Go backend
description: Write your app's API, auth, jobs, mail, channels, seeders and scheduled tasks in Go, with .tyx, React, Vue, Svelte or Angular pages, migrations and the Tylix CLI. One release binary serves the API and the pages.
---

With `backend: "go"`, your app's server code is a Go module built on [`go.tylix.dev`](#the-go-module-gotylixdev). Everything else stays the same: the pages (`.tyx`, or React, Vue, Svelte or Angular), the database and its migrations, `.env`, and the CLI (`npx tylix dev`, `build`, `start`, `migrate`, `test`, `tinker`). In production, one binary serves the API and the pages.

```stack
tylix go | .tyx pages on Go
tylix react go | React on Go
tylix vue go | Vue on Go
tylix svelte go | Svelte on Go
tylix angular go | Angular on Go
```

```go title="server/routes/routes.go"
package routes

import "go.tylix.dev/tylix"

func All(r *tylix.Router) {
	tylix.Get(r, "/api/hello", hello)
}

type Hello struct {
	Message string `json:"message"`
}

func hello(c *tylix.Ctx) (Hello, error) {
	return Hello{Message: "Hello from Go"}, nil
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

`Hello` becomes a TypeScript type in `app/types/api.d.ts`, so `result.data.message` is typed in the page.

## When to choose Go

| | Node backend | Go backend |
| --- | --- | --- |
| API code | TypeScript or JavaScript in `app/` | Go in `server/` |
| Pages | `.tyx`, React, Vue, Svelte, Angular | The same: `.tyx`, React, Vue, Svelte, Angular (since 2.5.0) |
| Databases | SQLite, PostgreSQL, MySQL, MariaDB, CockroachDB, MongoDB | The same without MongoDB (pure Go drivers, no cgo) |
| Production | `npx tylix start --workers auto` (one process per core) | One binary with the pages inside, using every core |
| Migrations | TypeScript / JavaScript | TypeScript / JavaScript: `npx tylix migrate` runs them for both |
| Builds | None | A second or two (`go build`) |

Choose Go when you want low memory use, fast builds, a single static file to deploy, or you prefer writing your server in Go. Every backend answers the same way: the same auth tokens and cookies, the same `422 { errors }` validation answers, the same queue table, the same store keys and the same channel protocol. A user logged in through one is served by the others, and Node, Rust and Go workers can share one queue.

Coming from Gin, Echo or Fiber? See [Coming from Gin, Echo or Fiber](/docs/coming-from-gin).

## Requirements

- Node.js 22.13 or newer (the CLI, the page compiler and migrations run on Node).
- Go 1.26 or newer, from [go.dev/dl](https://go.dev/dl):

```bash
go version
```

No C toolchain is needed: the database drivers are pure Go, and binaries are built with `CGO_ENABLED=0`. `npx tylix doctor` checks for Go and tells you what's missing.

## Create a Go app

```bash
npm create tylix@latest my-app -- --backend go
cd my-app
npm run dev
```

Or run `npm create tylix@latest` and pick **Go** when asked for the backend. The Go backend works with every frontend and every SQL database:

```bash
npm create tylix@latest my-app -- --backend go                      # .tyx pages
npm create tylix@latest my-app -- --backend go --frontend react     # or vue, svelte, angular
npm create tylix@latest my-app -- --backend go --database postgres  # or mysql, mariadb, cockroach
```

The installer runs `go get go.tylix.dev@main` in `server/` and builds the app once, so the first `npm run dev` starts at once.

![The .tyx starter on the Go backend, with Tylix and Go in its "Built with" row.](/img/docs/starter-tyx-go.webp "The starter on Go: .tyx pages, the API in server/.")

For React, Vue, Svelte and Angular on Go (server rendering included), see [React, Vue, Svelte & Angular](/docs/frontends).

## The Go module: go.tylix.dev

Tylix for Go is one module, imported from `go.tylix.dev`:

```go
import (
	"go.tylix.dev/tylix"        // the app, routes, Ctx, models
	"go.tylix.dev/db"           // queries, transactions, rows
	"go.tylix.dev/validate"     // the validation rules
	"go.tylix.dev/tylixtest"    // API tests
)
```

| Package | What it is |
| --- | --- |
| `go.tylix.dev/tylix` | `tylix.New()`, routes and handlers, `Ctx`, models, auth, permissions, jobs, channels |
| `go.tylix.dev/db` | SQLite, PostgreSQL, MySQL, MariaDB, CockroachDB; `Decode`, `Begin`, `Bool` |
| `go.tylix.dev/validate` | Every rule of `@tylix/shared/validation` |
| `go.tylix.dev/auth` | Password hashes, tokens, TOTP and recovery codes, byte-compatible with `@tylix/auth` |
| `go.tylix.dev/mail`, `queue`, `store`, `cache`, `channels` | Mail, jobs, the store, the cache, realtime channels |
| `go.tylix.dev/documents` | PDF and Excel builders, rendered by the Node worker |
| `go.tylix.dev/permissions`, `ratelimit`, `clock`, `env`, `ordered`, `pages` | The rest of what the server is made of |
| `go.tylix.dev/tylixtest` | In-process API tests, rolled back after each test |

`go.tylix.dev` is a short name for the `go/` folder of the [Tylix repository](https://github.com/tylixjs/tylix). The Go tool asks `https://go.tylix.dev/...?go-get=1`, gets back where the code really is, and downloads it from GitHub:

```bash
$ curl -s "https://go.tylix.dev/tylix?go-get=1" | grep go-import
<meta name="go-import" content="go.tylix.dev git https://github.com/tylixjs/tylix go">
```

So the import path stays the same if the code ever moves, as `golang.org/x/...` does. You need nothing special: `go get`, `go mod tidy`, the Go module proxy and `GOPROXY=direct` all work (the subdirectory form needs Go 1.25 or newer; Tylix asks for 1.26).

To update an app to the latest Tylix for Go:

```bash
cd server
go get go.tylix.dev@main
go mod tidy
```

`go.mod` pins the exact commit (a version like `v0.0.0-20261210081612-b228cc911c7b`), so builds stay reproducible until you update.

> [!TIP]
> Working on Tylix itself? Scaffold with `TYLIX_LOCAL=1` (or `TYLIX_GO_PATH=/path/to/tylix/go`) and `go.mod` gets a `replace go.tylix.dev => ...` line pointing at your checkout.

## Project layout

```text
my-app/
├── app/
│   ├── pages/              .tyx pages and components, as in any Tylix app
│   └── types/api.d.ts      the typed client, written from your Go routes
├── database/migrations/    migrations (TypeScript/JavaScript), run by npx tylix migrate
├── public/                 static files
├── resources/mail/         mail views (.html, .txt)
├── server/                 the Go module
│   ├── go.mod
│   ├── main.go             the App: auth, routes, jobs, seeders, schedule
│   ├── main_test.go        API tests (tylixtest)
│   ├── routes/             routes.go, posts.go, uploads.go, ...
│   ├── jobs/               background jobs
│   ├── seeders/            db:seed
│   └── schedule/           scheduled tasks
├── .env
└── tylix.config.ts         backend: "go"
```

`server/main.go` wires everything together:

```go title="server/main.go"
//go:embed tylix.pack
var pack []byte // the pages and public/ files `tylix build` packed

func main() {
	newApp().Run()
}

// newApp is the app: main runs it, and the tests build it too.
func newApp() *tylix.App {
	return tylix.New().
		Pack(pack).
		Auth().                // sign-up, login, sessions, password reset, OAuth
		Routes(routes.All).    // your API
		Jobs(jobs.All).        // tylix queue:work
		Seeders(seeders.All).  // tylix db:seed
		Schedule(schedule.All) // tylix schedule:work
}
```

| `App` method | |
| --- | --- |
| `Pack(pack)` | Serves the pages, `public/` and mail views embedded by `tylix build` |
| `Auth()` | The built-in auth routes on the `users` and `auth_sessions` tables, plus `OAuth`, `RegisterFields`, `OnRegister`, `OnLogin` and `MeFields` |
| `Routes(f...)` | Your routes. Matched before pages and files |
| `PermissionRule(name, rule)` | A resource rule for `c.Can(name, resource)` |
| `Jobs(f)`, `Channels(f)`, `Seeders(f)`, `Schedule(f)` | Background jobs, channels, seeders, scheduled tasks |
| `Configure(f)` | Changes server settings (`ServerConfig`) in code |
| `Run()` | Starts the server, or runs a worker command (below) |

## Development

```bash
npm run dev          # npx tylix dev
```

`tylix dev` compiles the `.tyx` pages, builds `server/` with `go build`, runs the binary on a private port and proxies `/api` to it. When you save a `.go` file it rebuilds and restarts the binary, refreshes `app/types/api.d.ts` and reloads open tabs.

A compile error doesn't stop the dev server. It's shown in the terminal, on every page in the dev error page (with the Go file, line and code frame), and as a `502` answer to every API call until you fix it.

`npx tylix check` runs `go vet` on `server/` after checking the `.tyx` files (`--no-backend` skips it), so CI can gate on both.

## Routes

```go
func All(r *tylix.Router) {
	tylix.Get(r, "/api/posts", index)
	tylix.Get(r, "/api/posts/:id", show)
	tylix.PostJSON(r, "/api/posts", store).Auth()
	tylix.PutJSON(r, "/api/posts/:id", update).Permission("posts.update")
	tylix.Delete(r, "/api/posts/:id", destroy).Auth()
}
```

`Get`, `Post`, `Put`, `Patch` and `Delete` take a handler `func(c *tylix.Ctx) (T, error)`; `PostJSON`, `PutJSON` and `PatchJSON` take `func(c *tylix.Ctx, in B) (T, error)` with the body decoded into `B` and checked first. When several routes match, the first registered wins. `r.Handle(method, pattern, h)` mounts any `http.Handler`.

### Handlers

```go
func show(c *tylix.Ctx) (*Post, error) {
	id, err := c.ParamInt64("id") // 404 when it isn't a number
	if err != nil {
		return nil, err
	}
	return tylix.FindOrFail[Post](c, id) // 404 when there's no such row
}
```

The value a handler returns is written as JSON, byte for byte what `JSON.stringify` writes in Node. `c.Status(201)` sets the status; return a `*tylix.Reply` for anything else (`tylix.NoContent()`, `tylix.Redirect(302, "/")`, `tylix.HTML(200, page)`, or `&tylix.Reply{Status, ContentType, Body}`).

| On `c *tylix.Ctx` | |
| --- | --- |
| `c.Param("id")`, `c.ParamInt64("id")` | Route parameters |
| `c.Query("q")`, `c.Cookie("name")`, `c.Header()` | The query string, cookies, response headers |
| `c.Body()`, `c.RawBody()` | The parsed JSON body (`*ordered.Object`, ...), the raw bytes |
| `c.User()` | The signed-in user on `.Auth()` routes (`UserID`, `Claims`) |
| `c.DB()`, `c.Transaction(fn)` | The database |
| `c.Mail()`, `c.Cache()`, `c.Store()` | Mail, cache and the shared store |
| `c.Dispatch(job, payload, delay)`, `c.Broadcast(channel, data)` | Queue a job, send to a channel |
| `c.Can`, `c.HasRole`, `c.Authorize` | Permission checks |
| `c.Documents()`, `c.Download(doc, name)` | PDFs and workbooks |
| `c.Context()` | The request's `context.Context` |

### Errors

```go
return nil, tylix.Abort(404, "Post not found.")        // 404 { "error": "Post not found." }
return nil, tylix.Invalid("title", "Too long.")        // 422 { "errors": { "title": ["Too long."] } }
return nil, tylix.JSON(409, tylix.Map{"error": "Taken"}) // any status and body
```

Any other error is a 500 whose message is logged, not shown. Browsers get your error pages (`app/pages/errors/*.tyx`), API clients `{ "error": ... }`, as on Node.

With `APP_DEBUG=true` (`npx tylix dev` sets it), a 500 also says where it came from: the line that panicked, with the stack, or for a returned error the handler that returned it. Errors that carry a stack (a `StackTrace()` method, as `github.com/pkg/errors` and `cockroachdb/errors` give) are placed on the line that created them. `tylix dev` shows it in the [error overlay](/docs/editor-and-devtools#server-errors) with the code around it.

### Middleware

```go
func timing(c *tylix.Ctx, next tylix.Next) (any, error) {
	started := time.Now()
	out, err := next()
	c.Header().Set("Server-Timing", fmt.Sprintf("app;dur=%d", time.Since(started).Milliseconds()))
	return out, err
}

r.Use(timing)                                     // every route
tylix.Get(r, "/api/report", report).Use(timing)   // one route
```

`.Auth()` lets only signed-in users through (401 otherwise); `.Permission("posts.update")` also needs the permission (403 `{ error, required }`).

## Validation

```go
type PostInput struct {
	Title  string  `json:"title" validate:"max_length=200,required_message='Give the post a title.'"`
	Email  string  `json:"email" validate:"email,unique=users"`
	Status *string `json:"status" validate:"one_of=draft|published"`
}
```

A body for `PostJSON`, `PutJSON` and `PatchJSON` is checked against the struct's tags before the handler runs, and a bad one gets `422 { "errors": { field: [message] } }` with the same messages as the Node validators. A field that isn't a pointer, slice or map is required, and its type adds a type rule. The rules are `optional`, `nullable`, `email`, `url`, `date`, `min_length=`, `max_length=`, `min=`, `max=`, `one_of=a|b`, `matches=`, `confirmed`, `unique=table[.column]` (with `ignore=id`), `message=` and `required_message=`. Only declared fields reach the handler. For a body without a struct, use `c.Validate(schema)`. A `PostJSON`, `PutJSON` or `PatchJSON` route lists its struct's rules in its description, so a `.tyx` form can take its fields from it: [`form post from POST /api/posts`](/docs/forms#from-the-route). `validate.Func` and `unique` rules stay on the server.

## Database

The database is `DATABASE_DRIVER` and friends from `.env`, as Node reads them. Values come back the way Node's drivers give them: dates as ISO text, JSON parsed.

```go
type Post struct {
	tylix.Model `table:"posts" fillable:"title,body,user_id" softDeletes:"true"`
	ID          int64   `json:"id"`
	Title       string  `json:"title"`
	UserID      int64   `json:"user_id"`
	Published   db.Bool `json:"published"` // 0/1 on SQLite and MySQL, true/false everywhere
	DeletedAt   *string `json:"deleted_at"`
}

page, err := tylix.Query[Post](c).Where("user_id", id).Latest().Paginate(c.Context(), 1, 20)
post, err := tylix.Create[Post](c, tylix.Map{"title": "Hi", "user_id": id})
post, err = tylix.Update[Post](c, post.ID, tylix.Map{"title": "Hello"})
_, err = tylix.Destroy[Post](c, post.ID)

rows, err := c.DB().Table("posts").Where("status", "draft").OrderBy("created_at", db.Desc).Get(c.Context())
rows, err = c.DB().All(c.Context(), "SELECT * FROM posts WHERE title LIKE ?", "%go%")

err = c.Transaction(func(c *tylix.Ctx) error { // rolled back on an error or a panic
	_, err := tylix.Create[Post](c, tylix.Map{"title": "Inside"})
	return err
})
```

Also: `FirstOrCreate`, `UpdateOrCreate`, `UpdateWhere`, `BelongsTo`, `HasMany`, `WithTrashed`, `Restore`, `ForceDelete`, and `db.Decode[T](row)`. Queries slower than `SLOW_QUERY_MS` (200 ms) are logged. Migrations stay in `database/migrations`: `npx tylix make:migration` and `npx tylix migrate`, as for Node.

## Authentication and permissions

`Auth()` serves the same routes as the Node auth controller (`/api/register`, `/api/login`, `/api/me`, refresh, logout, email verification, password reset, sessions, Google and GitHub sign-in; Discord, GitLab, Microsoft or your own provider with `app.OAuth(...)`), on the tables `npx tylix make:auth` creates.

```go
app.Auth().
	RegisterFields(validate.SchemaOf[SignupExtras]()). // more sign-up fields, stored in users
	OnRegister(createTeam).                            // in the sign-up's transaction
	OnLogin(refuseClosedAccounts).
	MeFields(addPlan)                                  // more on /api/me
```

Roles and permissions use the tables `npx tylix make:permissions` creates and the roles in `app/permissions` (`npx tylix permission:sync` loads them). Check them with `.Permission("posts.create")` on a route, or `c.Can("posts.update", post)`, `c.HasRole("admin")` and `c.Permissions().For(user).Team("acme")` in a handler. Resource rules go in `app.PermissionRule`.

## Background jobs

```go title="server/jobs/send_invoice.go"
func SendInvoice(job *tylix.Job) error {
	var in struct {
		OrderID int64 `json:"order_id"`
	}
	if err := job.Bind(&in); err != nil {
		return queue.Permanent(err) // fail now, no more tries
	}
	pdf, err := job.Documents().Render(job.Context(), pdfs.Invoice(items))
	// job.DB(), job.Mail(), job.Cache(): the app's, as in a handler
	return err
}
```

```go title="server/jobs/jobs.go"
func All(q *tylix.Jobs) {
	q.Job("SendInvoice", SendInvoice).Tries(5).Backoff(queue.Exponential()).Timeout(time.Minute)
}
```

```go
_, err := c.Dispatch("SendInvoice", tylix.Map{"order_id": 42})                // now
_, err = c.Dispatch("SendInvoice", tylix.Map{"order_id": 42}, 10*time.Minute) // later
```

`npx tylix queue:work` runs the binary's worker on the `jobs` table. A failed job is tried again after its backoff (`queue.Fixed`, `queue.List`, `queue.Exponential`, with jitter) until `Tries`; `Failed(func(job, err))` runs after the last. Jobs whose worker died are taken back after five minutes without a heartbeat, and done jobs are pruned after `QUEUE_KEEP_DONE_DAYS` (7). `QUEUE_TRIES`, `QUEUE_BACKOFF`, `QUEUE_TIMEOUT` and `queue` in `tylix.config` set the defaults. `queue:failed`, `queue:retry`, `queue:flush` and `queue:prune` work as for Node.

Node, Rust and Go workers can share one queue: each claims only the jobs it has a handler for.

## Seeders and scheduled tasks

```go
func All(s *tylix.Seeders) {
	s.Seeder("Users", seedUsers).Seeder("Posts", seedPosts) // run in this order
}

func All(s *tylix.Schedule) {
	s.Every("5m", "prune-carts", pruneCarts)
	s.Daily("03:00", "nightly-report", nightlyReport) // server local time
}
```

`npx tylix db:seed` runs every seeder (`--class Users` one of them); `npx tylix schedule:work` runs the scheduler, one task at a time, logging a failing task and going on.

## Cache and store

```go
stats, err := cache.Remember(c.Context(), c.Cache(), "stats", time.Minute, loadStats)
err = c.Cache().Forget(c.Context(), "stats")
```

The store is `STORE_DRIVER`: `memory`, `database` or `redis` (`REDIS_URL`), with Node's keys and prefix, so what one backend caches or counts the others see. `Remember` computes a missing value once even when many requests ask at the same moment.

## Mail

```go
_, err := c.Mail().Send(c.Context(), mail.Message{
	To:      []string{user.Email},
	Subject: "Your invoice",
	View:    "invoice", // resources/mail/invoice.html, and invoice.txt when there is one
	Data:    tylix.Map{"name": user.Name},
	Attachments: []mail.Attachment{att}, // att, err := c.Attachment(pdf, "invoice.pdf")
})
```

`MAIL_DRIVER` is `log` (the default: messages are printed), `smtp` (`MAIL_HOST`, `MAIL_PORT`, `MAIL_USER`, `MAIL_PASSWORD`, `MAIL_SECURE`), `resend`, `sendgrid`, `postmark`, `mailgun` or `ses`, with the same settings as Node. Every message is recorded in `mail_logs`. To send later, send from a job. `npx tylix make:mail Welcome` writes the view and a `mails.Welcome(to, data)` function.

## Channels

```go title="server/channels/channels.go"
func All(c *channels.Channels) {
	c.Channel("chat").Relay() // what a client sends goes to everyone on the channel
	c.Channel("orders").OnConnect(func(cl *channels.Client, s *channels.Server) {
		cl.Send(tylix.Map{"hello": cl.ID})
	})
}
```

```go
err := c.Broadcast("orders", tylix.Map{"id": 42, "status": "paid"}) // from a route or a job
```

`npx tylix channels:work` serves them on `CHANNELS_PORT` (6001); pages join with `useChannel("chat")`. Broadcasts go through the store (use `database` or `redis`), so they reach clients whichever backend runs the channel server.

## PDF and Excel

```go title="server/pdfs/invoice.go"
func Invoice(items []Item) *documents.PDF {
	return documents.NewPDF().Title("Invoice").PageNumbers().
		H1("Invoice").
		Table(documents.Table(items).
			Col("Item", "name").
			ColFmt("Price", "price", documents.Currency).
			Zebra())
}
```

```go
return c.Download(pdfs.Invoice(items), "invoice.pdf")   // or DownloadOptions{Inline: true}

book := documents.NewWorkbook().Sheet(documents.NewSheet("Orders").Col("Order", "id").Rows(rows))
return c.Download(book, "orders.xlsx")
```

The builders make the same description `@tylix/pdf` and `@tylix/excel` render in Node, so a document comes out the same from every backend. Rendering runs in a Node worker the binary starts on the first document and keeps (two at most, stopped after five idle minutes), so production needs Node next to the binary. `c.Documents().ReadXLSX(ctx, data, "")` reads a workbook back into rows. See [PDF documents](/docs/pdf) and [Excel & CSV](/docs/excel) for what a document can hold.

## Testing

```go title="server/main_test.go"
func TestPosts(t *testing.T) {
	c := tylixtest.New(t, newApp)
	c.Get("/api/posts").AssertStatus(401)

	user, err := c.DB().Table("users").Create(c.Context(), ordered.New(
		"name", "Ada", "email", "ada@example.com", "password", "x",
	))
	if err != nil {
		t.Fatal(err)
	}
	id, _ := user.Get("id")

	res := c.Post("/api/posts", tylix.Map{"title": "Hello", "body": "..."}, tylixtest.As(id)).AssertStatus(201)
	if res.Get("title") != "Hello" {
		t.Fatalf("created: %s", res.Body)
	}
}
```

```bash
npx tylix test          # go test ./... in server/ (and your Node tests, if any)
```

`tylixtest.New` builds the app from its folder and sends requests to it in-process, through the same middleware and auth as real ones, on your real database. Each test runs in a transaction rolled back when it ends, so tests leave nothing behind (MySQL can't roll back schema changes). In tests:

| | |
| --- | --- |
| `tylixtest.As(userID)` | Makes the request as that user (a short-lived access token signed with the app's keys) |
| `res.Status`, `res.Get("data.title")`, `res.Bind(&v)`, `res.AssertStatus(201)` | The answer |
| `c.Context()`, `c.DB()` | Queries of your own, inside the test's transaction |
| `c.Mail()`, `c.MailTo(address)` | Mail is faked: the messages the app sent |
| `c.Dispatched("SendInvoice")` | The jobs the app queued (nothing runs them) |
| `tylixtest.FreezeTime(t, at)` | Stops the clock for timestamps, expiry, rate limits and due jobs; `.Advance(d)` moves it |

The mode is `test` (so `.env.test` is read) and the store `memory`, unless you set them. Tests using `tylixtest` set environment variables, so they can't run with `t.Parallel()`.

## Generators

The `make:*` commands write Go in a Go app:

| Command | Writes |
| --- | --- |
| `npx tylix make:feature Product name:string price:number` | `server/routes/product.go` (a model, a validated input and CRUD routes answering like the Node feature controller), registered in `routes.All`, and a migration |
| `npx tylix make:api Report --method=get --path=/api/report` | `server/routes/report.go` with one handler, registered in `routes.All` |
| `npx tylix make:service Billing` | `server/services/billing.go` |
| `npx tylix make:job SendInvoice` | `server/jobs/send_invoice.go`, registered in `jobs.All` |
| `npx tylix make:channel chat` | The channel in `server/channels/channels.go` (wired into `main.go`) and a demo page |
| `npx tylix make:mail Welcome` | `resources/mail/welcome.html` and `server/mails/welcome.go` |
| `npx tylix make:pdf Invoice`, `make:export Orders` | Document builders in `server/pdfs/` and `server/exports/` |
| `npx tylix make:permissions` | `app/permissions` and the permission tables |
| `npx tylix make:migration add_sku_to_products` | A migration, as for Node |

What they write compiles, passes `go vet` and is already `gofmt`'d. Commands that only write Node code refuse to run and say what to do instead: `make:controller` (use `make:api` or `make:feature`), `make:validator` (`validate` tags), `make:model` (a struct embedding `tylix.Model`), `make:observer` (put the work in the route, or queue a job), `make:trait` (`make:service`), `field:add`, `field:remove` and `remove:feature`.

## Tinker

`npx tylix tinker` works in a Go app. The first call to `request()` or `routes()` builds and starts the binary:

```js
tylix> routes()
tylix> request("GET", "/api/posts", { as: 1 })
{ status: 200, data: [ { id: 3, title: 'Hello', ... } ] }
tylix> db.all("SELECT id, email FROM users LIMIT 5")
tylix> seed()            // runs your Go seeders (tylix db:seed)
```

See [Tinker](/docs/tinker).

## Building and deploying

```bash
npm run build          # npx tylix build
npx tylix migrate
npx tylix start
```

`tylix build` compiles the pages, packs them with `public/`, `resources/mail` and `.tylix/config.json` (what `tylix.config` sets, without secrets), then runs `go build -trimpath` with `CGO_ENABLED=0`:

```text
server/bin/release/my-app       one static file: API + pages + public/ + mail views
```

`tylix start` runs it with `NODE_ENV=production`. You can also run it yourself, from a folder with your `.env` (and the SQLite file, if you use SQLite):

```bash
NODE_ENV=production ./server/bin/release/my-app                  # the web server on PORT
NODE_ENV=production ./server/bin/release/my-app queue:work        # jobs (--poll <ms>, default 2000)
NODE_ENV=production ./server/bin/release/my-app schedule:work     # scheduled tasks
NODE_ENV=production ./server/bin/release/my-app channels:work     # channels on CHANNELS_PORT
NODE_ENV=production ./server/bin/release/my-app db:seed --class DatabaseSeeder
```

The binary stops gracefully on `SIGINT` and `SIGTERM`, serves `/health` and `/ready`, sets the security headers and honours `TRUST_PROXY`, so systemd units and nginx are set up as for the [Rust backend](/docs/rust#systemd) and [Node](/docs/deployment#nginx).

> [!NOTE]
> Migrations need Node: run `npx tylix migrate` before starting a new binary. So do PDF and Excel documents, which render in a Node worker.

With a React, Vue, Svelte or Angular frontend the binary carries the built frontend too. Server rendering needs Node 22 and `dist/server` next to it, for the render workers the binary starts; with `ssr: false` the binary is all you deploy. See [Server rendering on Rust and Go](/docs/frontends#on-rust-and-go-render-workers).

`npx tylix deploy:init docker` (or `fly`, `render`, `railway`, `pm2`) writes the files for a host. For a Go app the Dockerfile adds Go to the build stage; the image runs `tylix migrate` and `tylix start`, as for Node, and Render and Railway build from it. To build for another machine, set `GOOS` and `GOARCH`: the binary has no other dependencies.

## Settings

The binary reads the same settings as Node: defaults, then `.tylix/config.json` (from `tylix.config`, written by `tylix build`), then `.env` files, then the environment. `npx tylix doctor` shows every value and where it came from.

## Not supported yet

- MongoDB.
- Permission rules written in JavaScript (`app/permissions`): write them with `App.PermissionRule`.
- Model observers: they only run for writes made by Node code.
- A tagged release of the Go module: apps pin a commit of `main` (see [The Go module](#the-go-module-gotylixdev)).

## Troubleshooting

| Problem | Fix |
| --- | --- |
| `backend: "go" needs Go 1.26 or newer` | Install Go from go.dev/dl, then open a new terminal |
| `go: ... missing go.sum entry` / module download errors | Run `go mod tidy` in `server/`. Downloads go through `go.tylix.dev` to GitHub (or your `GOPROXY`): check that both can be reached |
| `unrecognized import path "go.tylix.dev"` | Go older than 1.25 can't read the module's subdirectory. Install Go 1.26 or newer |
| A field is reported "This field is required." | Fields that aren't pointers are required: make it `*string`, or add `required_message=` for your own text |
| `db: a row doesn't fit` a struct | A column's type differs from the field's: booleans need `db.Bool`, decimals and JSON `any` |
| The binary stops at startup after a change to `routes/` | Two routes may share a method and path. Rename one; the startup error names the route |
| `server/bin/release/... doesn't exist yet. Run "tylix build" first.` | `tylix start` and production workers need a release build |
| `make:controller writes Node code, which this app doesn't run` | Use the Go generator named in the message |
| API calls answer `502` in development | `server/` doesn't compile. The error is in the terminal and on every page |
