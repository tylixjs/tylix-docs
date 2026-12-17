---
title: Testing components and pages
description: render() runs a .tyx component or page in jsdom, compiled as tylix dev compiles it. Click, type and read the DOM, answer its API calls from the test, and check where it navigates.
---

`render()` from `@tylix/cli/testing` compiles a component or a page the way `tylix dev` does. It uses your components, capabilities, `useApi` helpers and compiler options, and runs the result in [jsdom](https://github.com/jsdom/jsdom). It resolves once the page has settled, which means no requests are pending and no updates are waiting.

```ts title="tests/counter.test.ts"
import { test } from "node:test";
import assert from "node:assert/strict";
import { render } from "@tylix/cli/testing";

test("the counter counts", async () => {
  const view = await render("app/pages/components/Counter.tyx", { props: { start: 2 } });
  assert.equal(view.text("p"), "2");
  await view.click("button");
  assert.equal(view.text("p"), "3");
});
```

Run the tests with `npm test`. New Node-backend apps already have a `tests/components.test` file. Every interaction, such as `click`, `type` or `submit`, waits until the page has settled before it returns, so the next line sees the result.

## Components

- `props` are the component's props.
- `slot` is markup for its default slot.
- `setProps()` gives it new props, as a parent would.
- `view.instance` is the component itself: its state, props, computed values and actions.

```ts
const view = await render("app/pages/components/Card.tyx", {
  props: { title: "Hello", onClose: () => closed++ },
  slot: "<b>Body</b>",
});
assert.equal(view.text(".card h3"), "Hello");
await view.setProps({ title: "Bye" });
assert.equal(view.instance.open, false);
```

## Pages and their API

A page renders with its `props`, which are its route params, and at `url` (`url: '/posts?page=2'` gives it those [search values](/docs/routing#search-params)). Pass `layout: true` to render it inside its layout.

The test answers the API under `api`. A key is `"METHOD /path"` and may contain `:params`. A value is the JSON to answer with, or `respond(status, body)` for another status, or a function of the request:

```ts
import { render, respond } from "@tylix/cli/testing";

const view = await render("app/pages/posts/[id].tyx", {
  props: { id: "7" },
  url: "/posts/7",
  api: {
    "GET /api/posts/:id": (req) => ({ id: Number(req.params.id), title: "Seven" }),
    "POST /api/posts/:id/comments": respond(422, { errors: { body: ["That looks like spam."] } }),
  },
});
assert.equal(view.text("h1"), "Seven");

await view.type("textarea", "spam");
await view.submit("form");
assert.equal(view.text(".error"), "That looks like spam.");
assert.deepEqual(view.requests.at(-1).body, { body: "spam" });
```

A request that no route answers gets a 404. It is listed in `view.unanswered`, so a test can check that nothing was missed. `view.answer(route, value)` changes an answer for the requests that follow it.

Links the page doesn't handle itself, and calls to `navigateTo()`, don't leave the page. They are recorded instead:

```ts
await view.click("a[href='/posts']");
assert.deepEqual(view.navigations, [{ url: "/posts", replace: false }]);
```

## Reading and acting

| | |
| --- | --- |
| `get(selector)` | The first match. Throws when there is none |
| `find(selector)` | The first match, or `null` |
| `getAll(selector)` | Every match |
| `getByText(text)` | The innermost element with that text (a string or a RegExp) |
| `text(selector?)` | Text content with whitespace collapsed. Without a selector, the whole view |
| `html(selector?)` | The markup |
| `click`, `type`, `select`, `check`, `blur`, `submit` | Act on an element (a selector or the element), then wait until the page settles |
| `fire(target, type, init?)` | Any other event |
| `settled()` | Wait for pending requests and updates |
| `wait(ms)` | Wait `ms` of the page's time, for timers, `every` loads and debounces |

`type` replaces a field's value and fires `input`, then `change`. A [form](/docs/forms) shows a field's message after `blur`.

## Other options

- `storage` gives `localStorage` entries to start with.
- `locale` renders in one of your [translations](/docs/translations), as if the visitor had chosen it.
- `baseDir` is the app's folder. The default is the current folder.

An error the page logs fails the test, with what was logged. Pass `allowErrors: true` to test an error on purpose; the errors are then in `view.errors`.

Instead of a file, the target can be source code: `render({ source: "component Hello\n..." })`.

To test API routes without a page, use [`createTestClient()`](/docs/js/api-routes#testing-routes).
