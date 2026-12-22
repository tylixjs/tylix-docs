---
title: Generators & tinker
description: tylix make:* commands and the tinker REPL for Rust apps.
---

## Generators

The `make:*` commands write Rust in a Rust app:

| Command | Writes |
| --- | --- |
| `npx tylix make:feature Product name:string price:number` | `server/src/routes/products.rs` (a `Model`, a `Validate` input and CRUD routes answering like the Node feature controller) and a migration |
| `npx tylix make:api Report --method=get --path=/api/report` | `server/src/routes/report.rs` with one handler, registered in `routes/mod.rs` |
| `npx tylix make:service Billing` | `server/src/services/billing.rs` |
| `npx tylix make:job SendInvoice` | `server/src/jobs/send_invoice.rs`, registered in `jobs/mod.rs` |
| `npx tylix make:channel chat` | The channel in `server/src/channels.rs`, and a demo page |
| `npx tylix make:pdf Invoice` | `server/src/pdfs/invoice.rs`, a `Pdf` builder |
| `npx tylix make:export Orders` | `server/src/exports/orders.rs`, a `Workbook` builder |
| `npx tylix make:mail Welcome` | `resources/mail/welcome.html` |
| `npx tylix make:migration add_sku_to_products` | A migration, as for Node |
| `npx tylix make:page`, `make:component`, `make:capability` | `.tyx` files, as for Node |

Commands that only write Node code refuse to run and say what to do instead: `make:controller` (use `make:api` or `make:feature`), `make:validator` (`#[derive(Validate)]`), `make:model` (`#[derive(Model)]`), `make:observer` (put the work in the route, or queue a job), `make:trait` (`make:service`), `field:add` and `field:remove` (a migration, then edit the struct), and `remove:feature` (delete the file and its line in `routes/mod.rs`, then drop the table in a migration).

## Tinker

`npx tylix tinker` works in a Rust app. The first call to `request()` or `routes()` builds and starts the binary; after that they go through it:

```js
tylix> routes()
API routes:
  GET     /api/posts        🔒 login required  (server/)
  POST    /api/login        (server/)

tylix> request("GET", "/api/posts", { as: 1 })
{ status: 200, data: [ { id: 3, title: 'Hello', ... } ] }

tylix> db.all("SELECT id, email FROM users LIMIT 5")
tylix> seed()            // runs your Rust seeders (tylix db:seed)
```

Models are made from your tables, so there are no files to write: `posts` gives you `Post`.

```js
tylix> show(Post.with("user").latest().limit(3))
tylix> User.where("email", "ann@example.com").first()
```

They read and write the database directly, without your server's validation or hooks. Use `request()` when those matter. `npx tylix tinker --build` builds the server before the prompt opens. See [Tinker](/docs/tinker).
