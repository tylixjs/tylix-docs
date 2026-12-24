---
title: Jobs, seeders & schedules
description: Background jobs, seeders and scheduled tasks written in Go.
---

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

`npx tylix queue:work --concurrency 10`, or `QUEUE_CONCURRENCY`, runs that many jobs at the same time (default 1).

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
