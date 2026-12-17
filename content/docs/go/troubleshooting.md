---
title: Troubleshooting
description: What the Go backend does not do yet, and fixes for common problems.
---

## Not supported yet

- MongoDB.
- Permission rules written in JavaScript (`app/permissions`): write them with `App.PermissionRule`.
- Model observers: they only run for writes made by Node code.
- A tagged release of the Go module: apps pin a commit of `main` (see [The Go module](/docs/go#the-go-module-gotylixdev)).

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
