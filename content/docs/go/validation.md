---
title: Validation
description: Check request bodies in Go with the same rules and messages as every Tylix backend.
---

## Validation

```go
type PostInput struct {
	Title  string  `json:"title" validate:"max_length=200,required_message='Give the post a title.'"`
	Email  string  `json:"email" validate:"email,unique=users"`
	Status *string `json:"status" validate:"one_of=draft|published"`
}
```

A body for `PostJSON`, `PutJSON` and `PatchJSON` is checked against the struct's tags before the handler runs, and a bad one gets `422 { "errors": { field: [message] } }` with the same messages as the Node validators. A field that isn't a pointer, slice or map is required, and its type adds a type rule. The rules are `optional`, `nullable`, `email`, `url`, `date`, `min_length=`, `max_length=`, `min=`, `max=`, `one_of=a|b`, `matches=`, `confirmed`, `unique=table[.column]` (with `ignore=id`), `message=` and `required_message=`. Only declared fields reach the handler. For a body without a struct, use `c.Validate(schema)`. A `PostJSON`, `PutJSON` or `PatchJSON` route lists its struct's rules in its description, so a `.tyx` form can take its fields from it: [`form post from POST /api/posts`](/docs/forms#from-the-route). `validate.Func` and `unique` rules stay on the server.
