---
title: Authentication & permissions
description: Sign-in, sessions, roles and permissions in a Rust app.
---

## Authentication

`.auth()` on the `App` gives you every route `make:auth` writes for Node, on the same tables, cookies and tokens:

| Route | |
| --- | --- |
| `POST /api/register` | Sign up |
| `POST /api/login`, `POST /api/auth/logout` | Log in and out |
| `POST /api/auth/refresh` | A new access token from the refresh cookie |
| `GET /api/me` | The signed-in user, with `access` (roles and permissions) |
| Email verification, sessions, change, forgot and reset password | As in [Authentication](/docs/js/authentication) |
| Google, GitHub, OpenID Connect and Apple sign-in | With the same `.env` settings |
| Passkeys, sign-in links and recent activity | As in [Authentication](/docs/js/authentication#passkeys) |
| Two-factor sign-in with recovery codes | As in [Authentication](/docs/js/authentication#two-factor) |

The access token lives `auth.tokenExpiresInSeconds` from `tylix.config` (15 minutes by default, at most an hour). The `.tyx` auth pages and `useAuth` work unchanged.

Two-factor sign-in, passkeys, sign-in links and activity need tables of their own: `npx tylix make:auth`, then `npx tylix migrate`. Until they exist, everything else works and one warning is logged.

`on_auth_event` runs for every sign-in, failed attempt, password change and passkey, for alerts of your own:

```rust
tylix::App::new()
    .auth()
    .on_auth_event(|_ctx, event| async move {
        if event.kind == "login.failed" {
            tracing::warn!("failed sign-in from {}", event.ip);
        }
    })
```

It runs before the answer is sent, so put slow work in a job.

## Roles and permissions

After `npx tylix make:permissions`, check permissions in a handler or guard the route:

```rust
async fn publish(ctx: Ctx, user: AuthUser, Path(id): Path<i64>) -> Result<StatusCode, Error> {
    ctx.authorize(&user, "posts.publish").await?;   // 403 { error, required } when missing
    if ctx.can(&user, "posts.feature").await? { /* ... */ }
    let access = ctx.access(&user).await?;          // roles and permissions
    Ok(StatusCode::NO_CONTENT)
}
```

Resource rules, which decide per row, are registered on the `App`:

```rust
tylix::App::new()
    .permission_rule("posts.update", |c| c.granted || c.resource["user_id"] == c.user["id"])
```

```rust
let allowed = ctx.can_on(&user, "posts.update", &serde_json::to_value(&post)?).await?;
```

Rules written in JavaScript in `app/permissions` don't run in a Rust app: write them in Rust.
