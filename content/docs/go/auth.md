---
title: Authentication & permissions
description: Sign-in, sessions, roles and permissions in a Go app.
---

## Authentication and permissions

`Auth()` serves the same routes as the Node auth controller (`/api/register`, `/api/login`, `/api/me`, refresh, logout, email verification, password reset, sessions, Google and GitHub sign-in; Discord, GitLab, Microsoft or your own provider with `app.OAuth(...)`), on the tables `npx tylix make:auth` creates.

```go
app.Auth().
	RegisterFields(validate.SchemaOf[SignupExtras]()). // more sign-up fields, stored in users
	OnRegister(createTeam).                            // in the sign-up's transaction
	OnLogin(refuseClosedAccounts).
	MeFields(addPlan)                                  // more on /api/me
```

Roles and permissions use the tables `npx tylix make:permissions` creates and the roles in `app/permissions` (`npx tylix permission:sync` loads them). Check them with `.Permission("posts.create")` on a route, or `c.Can("posts.update", post)`, `c.HasRole("admin")` and `c.Permissions().For(user).Team("acme")` in a handler. Resource rules go in `app.PermissionRule`.
