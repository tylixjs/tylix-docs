---
title: Authentication & permissions
description: Sign-in, sessions, roles and permissions in a Go app.
---

## Authentication and permissions

`Auth()` serves the same routes as the Node auth controller (`/api/register`, `/api/login`, `/api/me`, refresh, logout, email verification, password reset, sessions, [two-factor sign-in](/docs/js/authentication#two-factor), [passkeys, sign-in links and recent activity](/docs/js/authentication#passkeys), and sign-in with Google, GitHub, OpenID Connect and Apple; Discord, GitLab, Microsoft or your own provider with `app.OAuth(...)`), on the tables `npx tylix make:auth` creates.

```go
app.Auth().
	RegisterFields(validate.SchemaOf[SignupExtras]()). // more sign-up fields, stored in users
	OnRegister(createTeam).                            // in the sign-up's transaction
	OnLogin(refuseClosedAccounts).
	MeFields(addPlan)                                  // more on /api/me
```

`OnLogin` runs for every way to sign in: passwords, passkeys, links and providers. An error refuses the sign-in; for a provider the visitor goes back to `/login?error=signin_refused`.

`OnAuthEvent` runs for sign-ins, failed attempts, password changes and passkeys, for alerts of your own:

```go
app.OnAuthEvent(func(c *tylix.Ctx, event tylix.AuthEvent) {
	if event.Type == "login.failed" {
		slog.Warn("failed sign-in", "ip", event.IP)
	}
})
```

Two-factor sign-in, passkeys, sign-in links and activity need tables of their own: `npx tylix make:auth`, then `npx tylix migrate`.

Roles and permissions use the tables `npx tylix make:permissions` creates and the roles in `app/permissions` (`npx tylix permission:sync` loads them). Check them with `.Permission("posts.create")` on a route, or `c.Can("posts.update", post)`, `c.HasRole("admin")` and `c.Permissions().For(user).Team("acme")` in a handler. Resource rules go in `app.PermissionRule`.
