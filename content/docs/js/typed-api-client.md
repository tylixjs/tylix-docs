---
title: Typed API client
description: The routes your app registers become a typed client, so a renamed field or a missing parameter is a type error before it's a bug.
---

`npx tylix dev` writes the client when it starts, and `npx tylix routes:types` writes it on demand.

| Frontend | File |
| --- | --- |
| React, Vue, Svelte, Angular | `app/views/api.generated.ts` |
| Native `.tyx` pages | `app/types/api.d.ts`, and `app/types/api.rules.json` for [forms from a route](/docs/forms#from-the-route) |

```ts
import { routes } from "./api.generated";

const page = await routes.posts.index({ query: { page: 2 } });  // ApiResult<Paginated<Post>>
const post = await routes.posts.show({ id: 7 });                // ApiResult<{ data: Post }>
await routes.posts.update({ id: 7 }, { title: "New title" });   // body typed as PostInput
await routes.login({ email, password });
await routes.$request("DELETE /api/posts/:id", { params: { id: 7 } });
```

- **Feature routes** are typed from their fields.
- **Auth routes** are typed from their request bodies.
- **Other routes** are typed by their method and path parameters.
- **Rust routes** are typed from their `#[derive(Api)]` request and response structs, **Go routes** from each handler's return type and body type (`tylix.PostJSON` and friends). With a Rust or Go backend the client is written whenever the binary builds; a build that fails keeps the last good client.

The client runs on `api()` from `@tylix/client`, so session refresh and the `{ ok, data, error }` results work the same as everywhere else.

Routes that [take files](/docs/uploads) have `FormData` as their body.

## In CI

```bash
npx tylix routes:types --check
```

This fails when the generated file is stale, meaning someone changed a route and didn't commit the new types.

## OpenAPI

```bash
npx tylix api:docs
```

This writes `openapi.json`, an OpenAPI 3.1 document of the same routes and types, on Node, Rust and Go. Use it for a reference page, for Postman, or to make clients in other languages.

| Option | |
| --- | --- |
| `--out docs/api.json` | Another file |
| `--check` | For CI: fails when the file is out of date |
| `--stdout` | Print it instead |

## Turning it off

```ts title="tylix.config.ts"
export default defineConfig({
  typedRoutes: false,
});
```
