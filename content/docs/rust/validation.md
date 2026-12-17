---
title: Validation
description: Check request bodies in Rust with the same rules and messages as every Tylix backend.
---

## Validation

`#[derive(Validate)]` with `Valid<T>` checks the body with the same rules and messages as the Node validators, and answers `422 { "errors": { field: [message] } }`, so forms show the same errors whichever backend runs.

```rust
#[derive(Deserialize, Validate, Api)]
pub struct NewPost {
    #[validate(max_length = 200, message = "Keep the title under 200 characters.")]
    pub title: String,                       // required: not an Option
    pub body: String,
    #[validate(one_of("draft", "published"))]
    pub status: Option<String>,              // optional
    #[validate(email)]
    pub contact: Option<String>,
    #[validate(min = 0, max = 100)]
    pub priority: Option<i64>,
}

async fn store(ctx: Ctx, user: AuthUser, Valid(input): Valid<NewPost>) -> Result<(StatusCode, Json<Post>), Error> {
    // input.title is a String that passed every rule
    ...
}
```

A field that isn't an `Option` (and has no `#[serde(default)]`) is required, and its type adds a type rule: `String` must be a string, integers whole numbers, `f64` any number, `bool` a boolean, `Vec` an array. Only declared fields reach the handler; anything else the client sends is dropped.

| Rule | |
| --- | --- |
| `required` / `optional` | Override what the type implies |
| `nullable` | `null` is accepted |
| `string`, `integer`, `number`, `boolean`, `array` | A type rule, for `Value` fields |
| `email`, `url`, `date` | Format checks |
| `min_length = n`, `max_length = n` | String length (counted as JavaScript does) |
| `min = n`, `max = n` | Number range |
| `one_of("a", "b")` | One of these values (strings, numbers or booleans) |
| `matches = "^[a-z0-9-]+$"` | A regular expression |
| `confirmed` | Equals `<field>_confirmation`. Or `confirmed = "other_field"` |
| `message = "..."` | Replaces every rule's message for this field |
| `required_message = "..."` | Replaces only the "required" message |

A route that takes `Valid<T>` lists `T`'s rules in its description, so a `.tyx` form can take its fields from it: [`form post from POST /api/posts`](/docs/forms#from-the-route). A pattern's leading `(?i)` becomes a JavaScript flag; a pattern JavaScript can't read is checked only on the server.
