---
title: Generators & tinker
description: tylix make:* commands and the tinker REPL for Go apps.
---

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

Models are made from your tables, so there are no files to write: `posts` gives you `Post`, as in `show(Post.with("user").latest().limit(3))`. They read and write the database directly, without your server's validation or hooks. Use `request()` when those matter. `npx tylix tinker --build` builds the server before the prompt opens. See [Tinker](/docs/tinker).
