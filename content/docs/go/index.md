---
title: Tylix Go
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

Coming from Gin, Echo or Fiber? See [Coming from Gin, Echo or Fiber](/docs/go/coming-from-gin).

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
