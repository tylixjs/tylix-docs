---
title: Tylix JS
description: Write your app's API in TypeScript or JavaScript on Node.js, with authentication, the ORM, queues, mail, channels, PDF and Excel already wired together.
---

Tylix JS is the Node.js backend, and the default. Your server code lives in `app/`: routes, controllers, models, jobs and mail, in TypeScript or JavaScript. Pages can be `.tyx`, React, Vue, Svelte or Angular. Every package is already wired up: `@tylix/core` (the server), `@tylix/orm`, `@tylix/auth`, `@tylix/mail`, `@tylix/pdf` and `@tylix/excel`.

```stack
tylix node | .tyx pages on Node
tylix react node | React on Node
tylix vue node | Vue on Node
tylix svelte node | Svelte on Node
tylix angular node | Angular on Node
```

```ts title="app/routes/web.ts"
import type { Router } from "@tylix/core";

export async function publicRoutes(router: Router) {
  router.get("/api/hello", (req, res) => res.json({ message: "Hello from Node" }));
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

## When to choose Node

Choose Node when you want one language from the database to the browser, the quickest start (nothing to compile), or MongoDB, which only the Node backend supports. Node is also the only backend with [plugins](/docs/js/plugins). In production, `npx tylix start --workers auto` runs one process per core on one port.

If you'd rather write the server in Rust or Go, see [Choose a framework](/docs/frameworks). The pages, the database, migrations and the CLI are the same for all three, and so are the answers: the same auth tokens and cookies and the same `422 { errors }` validation answers. The same queue table and channel protocol are used too.

## Requirements

- Node.js 22.13 or newer.
- npm or pnpm.
- A database server if you choose one. SQLite needs nothing installed.

## Create a Node app

```bash
npm create tylix@latest my-app
cd my-app
npm run dev
```

Node is the default backend, so there's nothing else to pick. The installer asks for a frontend, a language, a database and styling: see [Installation](/docs/installation).

## What's in this section

- **Server:** [API routes & controllers](/docs/js/api-routes), [validation](/docs/js/validation) and the [typed API client](/docs/js/typed-api-client).
- **Data & auth:** the [ORM](/docs/js/database) for six databases, [authentication](/docs/js/authentication), and [roles & permissions](/docs/js/permissions).
- **Background work:** [queues and schedules](/docs/js/background-jobs) and [realtime channels](/docs/js/channels).
- **Documents:** [PDF](/docs/js/pdf) and [Excel & CSV](/docs/js/excel).
- **Operations:** [logging & observability](/docs/js/logging), [tinker](/docs/js/tinker), [plugins](/docs/js/plugins) and [deployment](/docs/js/deployment).

For what every backend shares, see [the .tyx language](/docs/pages), [React, Vue, Svelte & Angular](/docs/frontends), [Migrations](/docs/migrations) and the [CLI](/docs/cli).
