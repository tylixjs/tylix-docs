---
title: Authentication
description: Every app ships with login, registration, social sign-in, email verification and password reset, on sessions you can revoke.
---

Since 2.1 every Tylix app includes authentication. The installer generates the models, controller, validator and mailer, plus login, register, password reset and dashboard pages for your frontend.

> [!TIP]
> For what the engine does under the hood, and how to use it outside Tylix, see the [Tylix Auth overview](/auth).

An app created before 2.1 gets it with `npx tylix make:auth` followed by `npx tylix migrate`. Everyone signs in once more, because refresh tokens from the old `refresh_tokens` table aren't carried over.

## Routes

```text
POST   /api/register
POST   /api/login
POST   /api/auth/refresh
POST   /api/auth/logout
POST   /api/auth/logout-all
GET    /api/auth/verify-email
POST   /api/auth/resend-verification
POST   /api/auth/forgot-password
POST   /api/auth/reset-password
POST   /api/auth/change-password
GET    /api/auth/sessions
DELETE /api/auth/sessions/:id
GET    /api/me
GET    /api/auth/providers
GET    /api/auth/oauth/:provider
GET    /api/auth/oauth/:provider/callback
POST   /api/auth/oauth/:provider/callback     Apple answers with a POST
GET    /api/auth/activity
POST   /api/auth/magic-link                   { email, returnTo? }
GET    /api/auth/magic-link                   the page the mail links to
POST   /api/auth/magic-link/confirm
GET    /api/auth/passkeys
POST   /api/auth/passkeys/options
POST   /api/auth/passkeys
DELETE /api/auth/passkeys/:id
POST   /api/auth/passkey/options
POST   /api/auth/passkey/login
```

> [!NOTE]
> Passkeys, sign-in links, OpenID Connect, Apple and recent activity are new in 3.2 and need two new tables. In an app that already has authentication, run `npx tylix make:auth` and `npx tylix migrate`. `make:auth` writes the controller again, so commit first and put your own changes back.

## Sessions

- Short-lived JWT access tokens (15 minutes by default, `auth.tokenExpiresInSeconds`) and **rotating refresh tokens**, stored server-side as HMACs.
- `httpOnly` cookies with `__Host-` and `__Secure-` prefixes on HTTPS, and a refresh cookie scoped to the auth routes.
- Sessions stay in sync across tabs and survive server rendering.
- Logout, "sign out everywhere" and password resets take effect **immediately**.

### Token theft detection

Every refresh rotates the refresh token. If an old one is replayed, meaning someone holds a copy, the whole session ends. A short grace period keeps parallel tabs from tripping it.

## Social sign-in

Create an OAuth app with each provider and add its credentials to `.env`:

```dotenv title=".env"
# callback: <APP_URL>/api/auth/oauth/google/callback
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=

# callback: <APP_URL>/api/auth/oauth/github/callback
GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=
```

The "Continue with Google / GitHub" buttons appear only for providers that are configured. Every flow uses PKCE and encrypted state cookies. An email counts as verified only when the provider vouches for it.

### OpenID Connect

Okta, Auth0, Keycloak, Entra ID and any other provider that speaks OpenID Connect:

```dotenv title=".env"
# callback: <APP_URL>/api/auth/oauth/oidc/callback
OIDC_ISSUER=https://acme.okta.com
OIDC_CLIENT_ID=
OIDC_CLIENT_SECRET=
OIDC_NAME=Acme            # the button says "Continue with Acme"
```

Tylix reads the provider's addresses from its discovery document, and checks the signature, issuer, audience and expiry of what it answers. Set `OIDC_TRUST_EMAIL=true` only for a provider that doesn't say whether an address is verified, and where people can't choose their own.

### Apple

```dotenv title=".env"
# callback: <APP_URL>/api/auth/oauth/apple/callback
APPLE_CLIENT_ID=          # the Services ID
APPLE_TEAM_ID=
APPLE_KEY_ID=
APPLE_PRIVATE_KEY=        # the text of the .p8 file
```

Apple needs an `https` address, so it can't be tried on `localhost`.

## Passkeys

People sign in with a fingerprint, their face or a device PIN. There is no password to guess or steal, and a passkey only works on your site.

A new app has "Sign in with a passkey" on its login page and a list on the dashboard to add and remove passkeys (`PasskeyButton` and `PasskeyList` in the components folder), whatever the frontend. In an app made before 3.2, or on a page of your own, use the browser client:

```ts
import { createAuthClient, passkeysSupported } from "@tylix/auth/client";

const auth = createAuthClient();

if (passkeysSupported()) {
  await auth.addPasskey("My laptop");          // signed in: adds one
  const user = await auth.signInWithPasskey(); // on the login page
}

await auth.passkeys();        // the user's passkeys, for a settings page
await auth.removePasskey(id);
```

In a `.tyx` page, load the client in the action that needs it:

```tyx
async signIn() {
  const { createAuthClient } = await import("/_tylix/auth/client.js")
  await createAuthClient().signInWithPasskey()
  window.location.href = "/dashboard"
}
```

In React, Vue, Svelte and Angular, call `auth.reload()` after `signInWithPasskey()`, so the app (and its other open tabs) knows who is signed in.

`addPasskey()` and `signInWithPasskey()` reject with the browser's `NotAllowedError` when the person closes its dialog.

> [!WARNING]
> A passkey belongs to the host name in `APP_URL`. If that changes, every passkey stops working. To share them between `app.example.com` and `www.example.com`, set `PASSKEY_RP_ID=example.com` before anyone adds one.

## Sign-in links

```ts
await auth.sendSignInLink("ada@example.com", { returnTo: "/dashboard" });
```

This mails a link that works once, for 15 minutes. It opens a page with a button, because mail programs open links to check them. The first use also verifies the address. The answer is the same whether or not the address has an account.

## Recent activity

Sign-ins (failed ones too), password changes, passkeys and ended sessions are kept for 180 days, with the IP address and browser. `auth.activity()` lists the signed-in user's own, for a "Recent activity" page.

Tylix also mails the owner about a sign-in from a browser the account hasn't used, a changed password and a new passkey. The text is in `resources/mail/security-notice.html`.

For alerts of your own, use `onEvent` in the controller's `createActivity()`.

## Protecting things

On the server, put routes in `protectedRoutes` or wrap them with `auth()` (see [API routes](/docs/js/api-routes)). `req.user.userId` is the signed-in user.

On a `.tyx` page, wait for the `Auth` capability:

```tyx
page Billing

needs
  Auth

onMount
  async {
    if not Auth.user {
      window.location.href = "/login"
    }
  }
```

## Passwords and brute force

- scrypt with OWASP parameters, automatic rehash upgrades and Unicode normalization.
- Constant-time work for unknown accounts, so timing doesn't reveal who has one.
- Limits per account and IP, per account and per IP, shared by every worker. They can't be used to lock someone else out.
- Passwords from known data breaches are refused in new apps, with Have I Been Pwned: `auth.checkBreachedPasswords` in `tylix.config`. If the service can't be reached, the password is accepted.
- A password reset ends every session and removes the account's passkeys, since someone who got in may have added one.

## Two-factor

`@tylix/auth` includes TOTP (RFC 6238) with replay protection and hashed recovery codes. Store the secret sealed, and remember the last step used so a code can't be replayed:

```ts
import { generateTotpSecret, totpUri, verifyTotp, generateRecoveryCodes } from "@tylix/auth";

const secret = generateTotpSecret();
const uri = totpUri({ secret, issuer: "Acme", account: user.email }); // show as a QR code

const { valid, step } = await verifyTotp(code, secret, { lastUsedStep: user.totp_step });
const { codes, hashes } = await generateRecoveryCodes(); // show codes once, store hashes
```

## Outside Tylix

The engine is [`@tylix/auth`](/auth), which works in **any** framework: Next.js, Nuxt, SvelteKit, Remix, Astro, Hono, Express, Fastify and Koa, on Node, Bun, Deno, Cloudflare Workers and the edge. It also does TOTP two-factor with recovery codes.
