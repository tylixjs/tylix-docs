---
title: Cache, mail & channels
description: The cache and store, sending mail and realtime channels from Go.
---

## Cache and store

```go
stats, err := cache.Remember(c.Context(), c.Cache(), "stats", time.Minute, loadStats)
err = c.Cache().Forget(c.Context(), "stats")
```

The store is `STORE_DRIVER`: `memory`, `database` or `redis` (`REDIS_URL`), with Node's keys and prefix, so what one backend caches or counts the others see. `Remember` computes a missing value once, across all processes and servers, even when many requests ask at the same moment. `cache.RememberStale(ctx, c.Cache(), "stats", time.Minute, 5*time.Minute, loadStats)` also answers the old value for up to five minutes more while the next one is computed, so no request waits.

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
