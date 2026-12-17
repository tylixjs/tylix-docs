---
title: Coming from Gin, Echo or Fiber
description: How the Tylix Go backend maps to what you know from Gin, Echo and Fiber: handlers, binding and validation, middleware, errors, the database, auth and tests.
---

If you've written APIs with Gin, Echo or Fiber, the [Go backend](/docs/go) will feel familiar: routes, handlers, middleware, structs with tags. What's different is what comes with it. Auth, sessions, validation messages, migrations, jobs, mail, channels, the typed client for your pages and the dev server are built in, and they answer exactly as the Node backend does, so the `.tyx` pages don't care which backend serves them.

## Handlers return values

In Gin you write the response through the context; in Tylix a handler returns it:

```go
// Gin
func show(c *gin.Context) {
	post, err := findPost(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Post not found."})
		return
	}
	c.JSON(http.StatusOK, post)
}
```

```go
// Tylix
func show(c *tylix.Ctx) (*Post, error) {
	id, err := c.ParamInt64("id")
	if err != nil {
		return nil, err
	}
	return tylix.FindOrFail[Post](c, id) // 404 when there is no such post
}
```

The return type is the response's type: `tylix routes:types` (and `tylix dev`, on every save) turns it into TypeScript in `app/types/api.d.ts`, so `useApi("/api/posts/1")` in a page knows the fields. There's no `c.JSON` to forget a `return` after.

| Gin / Echo / Fiber | Tylix |
| --- | --- |
| `c.JSON(200, v)` / `return c.JSON(200, v)` / `return c.JSON(v)` | `return v, nil` |
| `c.Status(201)` then JSON | `c.Status(201); return v, nil` |
| `c.Param("id")` / `c.Param("id")` / `c.Params("id")` | `c.Param("id")`, `c.ParamInt64("id")` |
| `c.Query("q")` / `c.QueryParam("q")` / `c.Query("q")` | `c.Query("q")` |
| `c.Cookie("name")` | `c.Cookie("name")` |
| `c.Header("X", "y")` / `c.Response().Header().Set` / `c.Set` | `c.Header().Set("X", "y")` |
| `c.Redirect(302, "/")` | `return tylix.Redirect(302, "/"), nil` (a `*tylix.Reply`) |
| `c.Data(200, "application/pdf", b)` / `c.Blob` / `c.Send` | `return &tylix.Reply{Status: 200, ContentType: "application/pdf", Body: b}, nil` |
| `c.FileAttachment(...)` / `c.Attachment` / `c.Download` | `return c.Download(doc, "invoice.pdf")` for a PDF or workbook, `tylix.Download(bytes, name)` for any file |
| `c.Request.Context()` | `c.Context()` |

## Routing

```go
// Gin
r := gin.Default()
api := r.Group("/api", authRequired())
api.GET("/posts", index)
api.POST("/posts", store)
```

```go
// Tylix: server/routes/routes.go
func All(r *tylix.Router) {
	tylix.Get(r, "/api/posts", index).Auth()
	tylix.PostJSON(r, "/api/posts", store).Auth()
}
```

Routes are registered on the router `App.Routes` gives you; `:name` segments are parameters. There are no groups and no wildcard routes: write the full path, and put middleware on each route (`.Auth()`, `.Permission(...)`, `.Use(mw)`) or on every route (`r.Use(mw)`). When several routes match, the first registered wins; two routes on one method and path stop the app at startup.

Anything that is a plain `http.Handler` (an existing handler, `pprof`, a webhook library) mounts with `r.Handle("POST", "/api/stripe/webhook", h)`.

## Binding and validation

```go
// Gin
type PostInput struct {
	Title string `json:"title" binding:"required,max=200"`
	Email string `json:"email" binding:"required,email"`
}

func store(c *gin.Context) {
	var in PostInput
	if err := c.ShouldBindJSON(&in); err != nil {
		c.JSON(400, gin.H{"error": err.Error()})
		return
	}
	// ...
}
```

```go
// Tylix
type PostInput struct {
	Title string  `json:"title" validate:"max_length=200,required_message='Give the post a title.'"`
	Email string  `json:"email" validate:"email,unique=users"`
	Notes *string `json:"notes"` // a pointer: optional
}

func store(c *tylix.Ctx, in PostInput) (*Post, error) {
	// in is already decoded and valid
}

tylix.PostJSON(r, "/api/posts", store)
```

`PostJSON`, `PutJSON` and `PatchJSON` decode and check the body before your handler runs. A bad body gets `422 { "errors": { "title": ["Give the post a title."] } }`, the shape and messages the Node validators give, which the pages' forms show next to each field. Fields that aren't pointers, slices or maps are required (no `required` tag needed); fields the struct doesn't declare are dropped.

| `binding` / `validate` (go-playground) | Tylix `validate` tag |
| --- | --- |
| `required` | the default for non-pointer fields; `optional`, `nullable` otherwise |
| `email`, `url` | `email`, `url` |
| `min=3,max=200` on strings | `min_length=3,max_length=200` |
| `gte=1,lte=10` on numbers | `min=1,max=10` |
| `oneof=draft published` | `one_of=draft\|published` |
| (custom: unique in the table) | `unique=users` (with `ignore=id` on updates) |
| `eqfield=Password` | `confirmed` (checks `password_confirmation`) |
| custom messages via translators | `message='...'`, `required_message='...'` |

## Errors

```go
return nil, tylix.Abort(404, "Post not found.")          // { "error": "Post not found." }
return nil, tylix.Abort(403)                              // the standard text for 403
return nil, tylix.Invalid("slug", "That slug is taken.")  // 422 { "errors": { "slug": [...] } }
return nil, tylix.JSON(409, tylix.Map{"error": "Busy"})   // any status and body
return nil, err                                           // 500; the message is logged, not shown
```

Gin's `c.AbortWithStatusJSON` and Echo's `echo.NewHTTPError` become returned errors. Browsers that hit an error get your error pages (`app/pages/errors/404.tyx`, ...); API clients get JSON.

## Middleware

```go
// Gin
func timing() gin.HandlerFunc {
	return func(c *gin.Context) {
		start := time.Now()
		c.Next()
		log.Printf("%s took %s", c.FullPath(), time.Since(start))
	}
}
```

```go
// Tylix
func timing(c *tylix.Ctx, next tylix.Next) (any, error) {
	start := time.Now()
	out, err := next()
	slog.Info("request", "path", c.Request.URL.Path, "took", time.Since(start))
	return out, err
}

r.Use(timing)
```

Middleware gets the handler's result and error from `next()`, so it can wrap, replace or log them. To stop a request, return an error without calling `next` (`return nil, tylix.Abort(401)`).

You rarely need to write the common ones:

| Usually middleware elsewhere | Built in |
| --- | --- |
| Logger, request id | Request log lines with an id (`LOG_*` settings) |
| Recovery | A panic answers 500 and is logged |
| Secure headers, CSP | On by default (`csp` in `tylix.config`) |
| CSRF | Cross-site writes are refused (`TRUSTED_ORIGINS` lists other origins you trust); auth cookies are `SameSite` |
| Body limit | `MAX_BODY_BYTES` (1 MB by default) |
| Gzip | JSON is compressed when the client accepts it |
| JWT auth | `.Auth()` with the built-in sessions |
| Rate limiting | Login and sign-up are throttled; the `ratelimit` package counts your own limits on the shared store |

The whole app is an `http.Handler` too: `h, err := app.Handler()` gives it to you for `net/http` middleware or a server of your own (serve it with `tylix.Listener` so malformed request targets still get Tylix's answers).

## Database: instead of GORM or sqlx

```go
type Post struct {
	tylix.Model `table:"posts" fillable:"title,body,user_id"`
	ID          int64   `json:"id"`
	Title       string  `json:"title"`
	Body        string  `json:"body"`
	UserID      int64   `json:"user_id"`
	CreatedAt   *string `json:"created_at"`
}

posts, err := tylix.Query[Post](c).Where("user_id", userID).Latest().Get(c.Context())
page, err := tylix.Query[Post](c).Paginate(c.Context(), 1, 20) // { data, meta: { page, limit, total, totalPages } }
post, err := tylix.Create[Post](c, in)                        // only fillable columns are written
```

The struct is the row, by its `json` names, so the same struct is what the API returns. There's no `AutoMigrate`: the schema lives in migrations (`npx tylix make:migration`, `npx tylix migrate`), which every backend shares. For SQL of your own, `c.DB().All(ctx, sql, args...)` and `c.DB().Run(...)`; for transactions, `c.Transaction(func(c *tylix.Ctx) error { ... })`.

The connection comes from `.env` (`DATABASE_DRIVER`, `DATABASE_URL`, ...): SQLite, PostgreSQL, MySQL, MariaDB and CockroachDB, with pure Go drivers.

## Auth

Where a Gin app wires `golang-jwt`, bcrypt, a users table, refresh tokens and email verification by hand, a Tylix app calls `Auth()`: sign-up, login, refresh with rotation and reuse detection, logout, sessions per device, email verification, password reset, Google/GitHub/Discord/GitLab/Microsoft sign-in, and roles and permissions. The pages' login and sign-up forms use it as they are.

```go
tylix.PostJSON(r, "/api/posts", store).Auth()                     // signed in
tylix.Delete(r, "/api/posts/:id", destroy).Permission("posts.delete")

func store(c *tylix.Ctx, in PostInput) (*Post, error) {
	userID := c.User().UserID
	if ok, err := c.Can("posts.publish"); err != nil || !ok { ... }
}
```

## Config

Instead of Viper and flags: `.env` files (`.env`, `.env.local`, `.env.production`, ...) and `tylix.config.ts`, read the same way by every backend. Server settings are in `ServerConfig` (`app.Configure(func(s *tylix.ServerConfig) { ... })`); your own values come from `app.Env().Get("STRIPE_KEY")`.

## Background work

Instead of a goroutine per task (lost on restart) or wiring asynq or machinery:

```go
c.Dispatch("SendInvoice", tylix.Map{"order_id": 42})   // in a handler
q.Job("SendInvoice", sendInvoice).Tries(5)            // in jobs.All; tylix queue:work runs it
```

Jobs live in your database's `jobs` table, survive restarts, retry with backoff and are recovered when a worker dies. Scheduled tasks (`s.Every("5m", ...)`, `s.Daily("03:00", ...)`) replace a cron library; `c.Broadcast` sends to WebSocket channels without gorilla/websocket code of your own.

## Tests

```go
// Gin
w := httptest.NewRecorder()
req, _ := http.NewRequest("GET", "/api/posts", nil)
req.Header.Set("Authorization", "Bearer "+makeToken(t, user))
router.ServeHTTP(w, req)
```

```go
// Tylix
c := tylixtest.New(t, newApp)
res := c.Get("/api/posts", tylixtest.As(user.ID)).AssertStatus(200)
```

`tylixtest` runs requests in-process like `httptest`, but on the app's real database inside a transaction that's rolled back after each test, with mail faked, queued jobs readable (`c.Dispatched("SendInvoice")`) and a clock you can freeze. See [Testing](/docs/go/testing#testing).

## Fiber users: net/http, not fasthttp

Fiber is built on fasthttp; Tylix is built on `net/http`. Handlers get a `*tylix.Ctx` with the standard `*http.Request` in `c.Request`, so `net/http` libraries work directly, and the context is safe to keep after the handler returns (Fiber's isn't). There's no `c.Locals`: pass values between middleware and handlers through `c.Request`'s context, or keep them in the handler.

## What you don't write anymore

- A `main.go` that wires a router, a DB pool, a logger, graceful shutdown and health checks: `tylix.New()...Run()` does it (`/health`, `/ready`, `SIGTERM` handling, maintenance mode).
- Serving the frontend: `tylix build` packs the pages into the binary, and `tylix dev` serves them with hot reload while it rebuilds your Go on save.
- API types for the frontend: generated from your handlers.
