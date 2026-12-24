---
title: Security
description: What a Tylix app protects by default, on Node, Rust and Go, and the settings that make it stricter. Content-Security-Policy, HTML from users, response headers, limits and read-only mode.
---

Every backend sends the same security headers and applies the same limits. Most of this needs nothing from you; this page says what is on, and what you can turn on.

> [!NOTE]
> **3.3.1 and 3.3.2 fix security problems.** If your app runs an older version, [upgrade](/docs/upgrading#from-32-to-33) first. What they fix is under [Security releases](#security-releases).

## Content-Security-Policy

A [Content-Security-Policy](https://developer.mozilla.org/docs/Web/HTTP/Guides/CSP) tells the browser which scripts may run, so text that slips into a page can't run as one. Tylix pages have no inline scripts of their own, so its default policy allows only your files and the few built-in scripts it lists by hash.

| `CSP_MODE` | |
| --- | --- |
| `off` | No header. The default in development |
| `report-only` | Violations show in the browser console and nothing is blocked. The default in production |
| `enforce` | Violations are blocked |

Go to production with the default, open your pages, and look at the console. When it is quiet, set `CSP_MODE=enforce`.

What `enforce` blocks:

- an inline `<script>` written in a page's or component's template. Move it to `app/head.html`, whose scripts are allowed by hash, or to a file in `public/`;
- event attributes such as `onload="..."` in `app/head.html`. (`onclick="{{ ... }}"` in a template is fine: it isn't an HTML attribute in the page.)
- scripts from other sites. Allow them with a policy of your own in `CSP_POLICY`, which is then sent as it is.

`CSP_STRICT=report` keeps the 3.1 policy, which allows inline scripts, enforced, and only reports the strict one. Use it to move an app over in two steps. `CSP_STRICT=off` sends only the old one.

Run `npx tylix build` after you upgrade. Pages built by 3.1 or earlier keep the old policy, with a warning in the log.

## HTML in a page

`{{ value }}` is always escaped. `{{@html value}}` isn't, so what it gets matters:

```tyx
<!-- somebody else wrote it: a comment, a Markdown file, a CMS -->
<article>{{@html sanitizeHtml(post.body)}}</article>

<!-- your own markup -->
<figure>{{@html trusted(chart.svg)}}</figure>
```

`sanitizeHtml()` keeps text markup: headings, paragraphs, lists, links, images, tables and code. Scripts, event attributes, styles, classes, embeds and links such as `javascript:` go. Links to other sites get `rel="nofollow ugc noopener"`. Both functions are there in every template, without an import, and give the same result on the server and in the browser.

> [!NOTE]
> Before 3.3.2 they are missing in **components**: the place stays empty, and the browser console says `sanitizeHtml is not a function`. Upgrade, and run `npx tylix build`.

`npx tylix check`, `npx tylix dev` and the editor warn about a `{{@html}}` with neither. It is a warning, so nothing fails.

Allow more with options. Tags that run code, event attributes and `srcdoc` can't be allowed:

```tyx
{{@html sanitizeHtml(post.body, { tags: ["video"], attributes: { video: ["src", "controls"], a: ["target"] } })}}
```

In a controller, or in React, Vue, Svelte and Angular, import it:

```ts
import { sanitizeHtml } from "@tylix/shared/html";
```

### Data in a script

Since 3.3.1, a value inside `<script>` or `<style>` can't end the element, so structured data is safe to write in a page:

```tyx
<script type="application/ld+json">{{ JSON.stringify({ "@type": "Article", headline: post.title }) }}</script>
```

### Trusted Types

```dotenv title=".env"
CSP_TRUSTED_TYPES=true
```

With [Trusted Types](https://developer.mozilla.org/docs/Web/API/Trusted_Types_API) the browser refuses a plain string wherever markup or a script's URL goes. `{{@html}}` works with `sanitizeHtml()` or `trusted()` and is refused without. So does your own code: `element.innerHTML = text` throws, and so may a third-party script that does it.

It is part of the strict policy, so it is enforced with `CSP_MODE=enforce`. Try it with `CSP_STRICT=report` first, which only reports it. It is made for `.tyx` pages.

## Response headers

| Header | Value |
| --- | --- |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `X-Frame-Options` | `DENY` |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` |
| `Cross-Origin-Opener-Policy` | `same-origin-allow-popups` |
| `Cross-Origin-Resource-Policy` | `same-origin` |
| `Strict-Transport-Security` | `max-age=31536000`, over HTTPS only |

A header your route sets wins.

**Other sites that show your images.** `Cross-Origin-Resource-Policy: same-origin` stops other sites, and your own subdomains, from loading your images, scripts and media. If they should, set `CROSS_ORIGIN_RESOURCE_POLICY` to `same-site` (your subdomains) or `cross-origin` (everybody), or set the header in that route. API requests allowed by CORS aren't affected.

**HTTPS on every subdomain.** `HSTS_INCLUDE_SUBDOMAINS=true` extends the HTTPS rule to them, and `HSTS_PRELOAD=true` also allows the list built into browsers. Browsers remember this for a year, so turn it on only when every subdomain answers over HTTPS.

The same settings in `tylix.config`:

```ts title="tylix.config.ts"
export default defineConfig({
  server: {
    csp: { mode: "enforce", trustedTypes: true },
    hsts: { includeSubDomains: true, preload: false },
    resourcePolicy: "same-site",
  },
});
```

## Writes from other sites

A `POST`, `PUT`, `PATCH` or `DELETE` that a browser sends from another origin gets a `403`, unless the origin is `APP_URL` or listed in `TRUSTED_ORIGINS`. Together with `SameSite` cookies this stops cross-site request forgery, with no tokens in your forms.

## Limits

| Limit | Setting | Default |
| --- | --- | --- |
| Request body | `MAX_BODY_BYTES`, or `bodyLimit` in a [route rule](/docs/routing#route-rules) | 1 MB, then `413` |
| Time for a request body to arrive | `BODY_TIMEOUT_MS` | 60 s, then `408` |
| Uploaded files | [the route's `upload()` rules](/docs/uploads) | 10 files of 10 MB, on routes that take files |
| Request line and headers | `MAX_HEADER_BYTES` | 16 KB, then `431` |
| Idle connections | `KEEP_ALIVE_TIMEOUT_MS` | 65 s |
| A database statement | `DATABASE_QUERY_TIMEOUT_MS` | none |
| Pages in the [page cache](/docs/performance#pages-rendered-once) | | 256 MB per process |
| A WebSocket message | `CHANNELS_MAX_PAYLOAD` | 64 KB |
| Requests per client | `rateLimit` in a [route rule](/docs/routing#route-rules) | none; sign-in has its own |

Rate limits count across all workers and servers that share a store. Apps made before 3.3 have `MAX_BODY_BYTES=4194304` in `.env`, for images sent as text.

`DATABASE_QUERY_TIMEOUT_MS=10000` makes the database stop a statement after 10 seconds. MySQL applies it to `SELECT` only. SQLite and migrations are left alone.

## The render sandbox

On Rust and Go, the Node workers that render your pages can't write files, start programs or load native addons. They can read only the page code and its packages: not `.env`, not `storage/`, not the database file. It is on by default and needs Node 22.13 or newer.

| Setting | |
| --- | --- |
| `TYLIX_RENDER_ALLOW_READ` | More that pages may read, separated by commas: `content,data/countries.json` |
| `TYLIX_RENDER_PERMISSIONS=off` | No sandbox, for a page that needs a native addon |

A page that needs more than it may have is rendered in the browser instead, and the log names the setting. The network isn't limited.

## Files and URLs from users

- PDFs and workbooks load images and fonts from public addresses only, checked again after every redirect, so a URL a user typed can't reach your internal network. `remote: { hosts: [...] }` narrows it further. See [PDF documents](/docs/js/pdf#files-and-urls).
- An uploaded file's type comes from its bytes, not from its name. See [File uploads](/docs/uploads#the-file).
- Workbooks, PDFs and SVGs that would take far more work than their size explains are refused. See [Excel & CSV](/docs/js/excel#files-from-users) and [PDF documents](/docs/js/pdf#files-and-urls).
- Text that starts with `=` in an exported `.csv` or `.xlsx` stays text. See [Excel & CSV](/docs/js/excel#csv).

## What your app takes care of

Tylix can't know these for you:

- **Who may do what.** Put `auth()` or a permission on every route that needs it, and check that the record belongs to the user.
- **The types in a body.** `req.body.email` can be a number, a list or an object. Check it with [`validated()`](/docs/js/validation) before you use it.
- **SQL of your own.** Pass values as parameters, never inside the text.
- **Columns from users.** If visitors choose what to sort by, pick from a list of your own.
- **Channels.** Without `authorize`, anybody can connect to a [channel](/docs/js/channels), from any website.

Each package's `SECURITY.md` has the full list for that package.

## A database that can't be changed

```bash
TYLIX_DB_READ_ONLY=1 npx tylix start
```

Starts any Tylix server with a database connection that refuses writes, for a mirror, an incident or a migration. The cache and rate limits stay in the process's memory. [Tinker](/docs/tinker#read-only) has the same mode.

## Before you go live

1. `AUTH_SECRET` is 32+ random characters, and `APP_DEBUG` is `false`.
2. `APP_URL` is your public `https://` address.
3. `TRUST_PROXY=true` only behind a proxy you control.
4. `CSP_MODE=enforce`, once the console is quiet.
5. `npx tylix doctor` has nothing red.
6. Every `@tylix/*` package is on the newest version.

## Security releases

Fixes go into the newest version, so stay on it. All packages, crates and modules are released together.

**3.3.2**, 24 December 2026. The login page of new apps could send someone to another site after they logged in, through a prepared `?next=` link with a tab in it. The upgrade fixes Angular apps. In any other app the check is in a file of your own, so [make the change there yourself](/docs/upgrading#the-login-page-in-332).

**3.3.1**, 24 December 2026. Upgrade with [these steps](/docs/upgrading#from-32-to-33). The most important fixes:

| Package | What could happen before |
| --- | --- |
| `@tylix/compiler` | With `ssr: true`, a visitor's text inside `<script>`, `<style>` or `<noscript>` could run as a script |
| `@tylix/core` | One bad connection could stop the channel server, without a sign-in |
| `@tylix/shared` | Checking a long made-up email address could keep the server busy for seconds or minutes |
| `@tylix/orm` | On SQLite and MongoDB, an object in a JSON body could change what a statement does |
| `@tylix/auth` | Many guesses at the same moment got past the login limit, on Rust and Go too |
| `@tylix/permissions` | A permission that was just revoked could keep working |
| `@tylix/pdf`, `@tylix/excel`, `@tylix/mail` | A small file or a long address could keep the server busy or use up its memory |

The [changelog](/changelog) and the repository's [CHANGELOG.md](https://github.com/tylixjs/tylix/blob/main/CHANGELOG.md) have all of them.

## Report a problem

Please don't open a public issue. [Report it privately on GitHub](https://github.com/tylixjs/tylix/security/advisories/new), or write to hello@ashmif.com with "Security" and the package's name in the subject. Say which version you use and how to repeat it.
