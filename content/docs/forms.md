---
title: Forms
description: A form section declares fields and their rules. The browser checks them as the visitor types, with the same rules and messages as the API, and the server's 422 messages show on the same fields.
---

A `form` section declares a form's fields, one per line, with the rules each must pass:

```tyx title="app/pages/Signup.tyx"
page Signup

form signup
  name: required("Tell us your name."), maxLength(40)
  email: required, isEmail
  password: required, minLength(8), confirmed
  password_confirmation: required
  newsletter(boolean)

action
  async save() {
    const result = await this.signup.submit("/api/signup")
    if result.ok {
      navigateTo("/welcome")
    }
  }

template
  <form onsubmit.prevent="{{ save() }}">
    <input bind:value="{{ signup.name }}" placeholder="Name" />
    <p class="error">{{ signup.errors.name }}</p>

    <input type="email" bind:value="{{ signup.email }}" placeholder="Email" />
    <p class="error">{{ signup.errors.email }}</p>

    <input type="password" bind:value="{{ signup.password }}" />
    <p class="error">{{ signup.errors.password }}</p>
    <input type="password" bind:value="{{ signup.password_confirmation }}" />

    <label><input type="checkbox" bind:checked="{{ signup.newsletter }}" /> Send me news</label>

    <p class="error">{{ signup.error }}</p>
    <button disabled="{{ signup.submitting }}">Sign up</button>
  </form>
```

## Fields

Each line is `name`, an optional type, an optional starting value and the rules:

| Line | Means |
| --- | --- |
| `email: required, isEmail` | a string, starting empty |
| `age(number): min(13)` | a number, starting `null` (a number input stores numbers) |
| `terms(boolean): required("Please accept the terms.")` | starts `false` |
| `tags(string[]): minLength(1)` | starts `[]` |
| `name = this.user.name: required` | starts from a prop, state or capability |

Fields are read and written like state: `this.signup.email = ""` in an action, `bind:value="{{ signup.email }}"` in the template. In TypeScript projects each field has its type, so `this.signup.age` is a `number | null`.

## Rules

The rules are those of [`@tylix/shared/validation`](/docs/js/validation), with the same messages, so what the browser says matches what the API answers:

- `required`, `nullable`, `isString`, `isBoolean`, `isInteger`, `isNumber`, `isArray`, `isEmail`, `isUrl`, `isDate`
- with a value: `minLength(8)`, `maxLength(200)`, `min(0)`, `max(120)`, `oneOf(["draft", "published"])`, `matches(/^[a-z0-9-]+$/)`, `confirmed` (the field must equal `<field>_confirmation`, or `confirmed("other")`)

Give a rule your own message as its last value: `minLength(8, "Use at least 8 characters.")`, or `required("Tell us your name.")` for rules without a value. A field without `required` is optional: empty, its other rules don't run.

`unique` needs the database, so it stays on the server. When the API answers 422 for it, its message shows on the field like any other.

A misspelled rule, a rule that needs a value, or a `confirmed` without its second field is a compile error, with the file and line.

## Messages

`signup.errors.email` is the field's message, or `undefined` when it passes. It shows:

- once the visitor has left the field (bound with `bind:`), so nobody is told off for an email they're still typing,
- for every field, once they try to submit,
- and from then on it follows what they type, disappearing as soon as the field passes.

`signup.valid` says whether every field passes right now, whether or not its message is showing, for a button that waits for a complete form: `disabled="{{ !signup.valid }}"`.

## Sending

`signup.submit(url, options)` checks every field. If one fails, nothing is sent and every message shows. Otherwise it sends the values as JSON with [`useApi`](/docs/pages#calling-the-api) (`POST` unless `options.method` says otherwise) and returns its result, `{ ok, status, data, error }`:

- A 422 with `{ errors: { field: [message] } }` puts each message on its field, where it stays until the visitor changes that field. Every backend answers validation errors that way, Node, Rust and Go alike.
- Any other failure goes in `signup.error`.
- While the request is out, `signup.submitting` is `true`.

## From the route

The API already has the rules: a Node route with `validated(schema)`, a Rust handler taking `Valid<T>`, a Go route made with `PostJSON`, `PutJSON` or `PatchJSON`. Name the route and the form takes its fields and rules from there:

```tyx title="app/pages/Signup.tyx"
page Signup

form signup from POST /api/signup
  terms(boolean): required("Please accept the terms.")

template
  <form onsubmit.prevent="{{ signup.submit() }}">
    <input bind:value="{{ signup.name }}" />
    <p class="error">{{ signup.errors.name }}</p>
    <input type="password" bind:value="{{ signup.password }}" />
    <input type="password" bind:value="{{ signup.password_confirmation }}" />
    <p class="error">{{ signup.errors.password }}</p>
    <label><input type="checkbox" bind:checked="{{ signup.terms }}" /> I accept the terms</label>
    <button disabled="{{ signup.submitting }}">Sign up</button>
  </form>
```

```ts title="app/routes/api.ts"
import { validated } from "@tylix/core";
import { required, isString, isEmail, minLength, maxLength, confirmed, withMessage } from "@tylix/shared/validation";

const signup = {
  name: [withMessage(required, "Tell us your name."), isString, maxLength(40)],
  email: [required, isString, isEmail],
  password: [required, isString, minLength(8), confirmed()],
};

export async function routes(router) {
  router.post("/api/signup", validated(signup), async (req, res) => {
    // req.body holds only the checked fields
  });
}
```

- Each of the route's fields becomes a field of the form, with its rules and messages. Its type comes from its rules: `isBoolean` starts `false`, `isNumber` and `isInteger` start `null`, `isArray` starts `[]`, everything else is a string starting empty.
- `confirmed` brings its second field (`password_confirmation`) with it.
- Lines under the header add fields the route doesn't have (`terms` above), or add rules, a type or a starting value to one it has.
- `signup.submit()` sends to the route, with its method. For a route with parameters, pass them: `form edit from PUT /api/users/:id`, then `edit.submit({ params: { id: this.user.id } })`. A URL still works: `submit("/api/other")`.
- Rules the browser can't run stay on the server: `unique`, your own functions, nested fields like `items.*.name`, and a Rust or Go pattern JavaScript can't read. Their 422 messages still show on the field.

The rules travel through `app/types/api.rules.json`. `tylix dev` writes it when it starts and whenever the API changes, so pages follow without a restart, and `tylix build` brings it up to date before compiling pages. `tylix routes:types` writes it on demand. Commit it with `app/types/api.d.ts`. A form whose route isn't in the file, or has no rules, is a compile error that names the route.

## Typing before the page is ready

With [server rendering](/docs/server-rendering), a visitor on a slow connection can start typing before the page's scripts have run. What they typed or ticked is kept, and the caret stays where it was. This works for every form, also in React, Vue, Svelte and Angular apps on the Tylix router. You don't have to do anything for it.

## Everything a form has

| Member | |
| --- | --- |
| `signup.<field>` | the field's value |
| `errors.<field>` | its message, or `undefined` |
| `valid` | every field passes now |
| `values` | the values, as a plain object |
| `dirty` | a field differs from its starting value |
| `touched.<field>` | the visitor has left the field |
| `submitting`, `submitted` | a submit is waiting; a submit was tried |
| `error` | a failure that isn't about one field |
| `submit(url, options)` | check, send, take the server's messages (a form from a route: `submit()`, or `submit({ params })`) |
| `validate()` | show every message; `true` when they all pass |
| `reset()` | back to the starting values, without messages |
| `setErrors({ field: message })` | your own messages on fields |

A page or component can have several forms. A field can't use one of these names.

> [!NOTE]
> The server checks the body again, whatever the browser did. That is the check that counts. A form with its own rules and an API with its own rules use the same names and messages. A form [from the route](#from-the-route) can't drift from the API, because the rules are written only once.
