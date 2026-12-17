---
title: Testing
description: Test Go routes with the app running in memory.
---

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
