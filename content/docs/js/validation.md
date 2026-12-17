---
title: Validation
description: Write the rules once. The API enforces them and the browser shows the same errors before the request is sent.
---

```ts title="app/validators/SignupValidator.ts"
import { validate, required, isEmail, minLength } from "@tylix/shared/validation";

export function validateSignup(input: unknown) {
  return validate(input, {
    email: [required, isEmail],
    password: [required, minLength(8)],
  });
}
```

`validate` returns `{ valid, errors }`, where `errors` maps each field to its messages.

## On the server

```ts
const result = validateSignup(req.body);
if (!result.valid) {
  res.status(422);
  return res.json({ errors: result.errors });
}
```

Generated features do exactly this: `npx tylix make:feature` writes a validator from the fields you list, and `required` fields are enforced on create and update.

Or let the route do it: `validated(schema)` from `@tylix/core` checks the body before the handler runs, answers 422 when it fails, and gives the handler only the fields the schema declares.

```ts
import { validated } from "@tylix/core";

router.post("/api/signup", validated({ email: [required, isEmail], password: [required, minLength(8)] }), async (req, res) => {
  // req.body.email and req.body.password passed their rules
});
```

A route checked this way lists its rules for the browser, so a `.tyx` form can take them: [`form signup from POST /api/signup`](/docs/forms#from-the-route). Rust's `Valid<T>` and Go's `PostJSON` routes list theirs the same way.

## In the browser

Validators import nothing server-only, so pages can use the same file. The Starter App's login and register forms import the app's own `AuthValidator`:

```tyx
page Register

action
  submit() {
    const result = validateSignup({ email: this.email, password: this.password })
    if not result.valid {
      this.errors = result.errors
      return null
    }
    // …send it
  }
```

In a `.tyx` page, a [`form` section](/docs/forms) does this for you: its fields use these rules by name, show their messages as the visitor types, and put the server's 422 messages on the same fields.

> [!TIP]
> Showing the server's `errors` object with the same markup as your client-side errors means a rule you forgot in the browser still shows up correctly. The two paths can't drift apart.
