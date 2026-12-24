---
title: Routes & handlers
description: API routes in Go: handlers, errors and middleware.
---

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
| `c.File("cover")`, `c.Files()` | Uploaded files, on routes with `.Upload(...)`. See [File uploads](/docs/uploads) |
| `c.User()` | The signed-in user on `.Auth()` routes (`UserID`, `Claims`) |
| `c.DB()`, `c.Transaction(fn)` | The database |
| `c.Mail()`, `c.Cache()`, `c.Store()` | Mail, cache and the shared store |
| `c.Dispatch(job, payload, delay)`, `c.Broadcast(channel, data)` | Queue a job, send to a channel |
| `c.Can`, `c.HasRole`, `c.Authorize` | Permission checks |
| `c.Documents()`, `c.Download(doc, name)` | PDFs and workbooks |
| `c.Storage()` | Where [uploaded files](/docs/uploads#where-files-go) are kept |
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
