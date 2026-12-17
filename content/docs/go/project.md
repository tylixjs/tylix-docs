---
title: Project layout
description: The folders of a Go app, and what tylix dev does with them.
---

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
