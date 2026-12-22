---
title: Security
description: What a Tylix app protects by default, on Node, Rust and Go, and the settings that make it stricter. Content-Security-Policy, HTML from users, response headers, limits and read-only mode.
---

Every backend sends the same security headers and applies the same limits. Most of this needs nothing from you; this page says what is on, and what you can turn on.

> [!NOTE]
> The strict policy, `sanitizeHtml()`, Trusted Types, `Cross-Origin-Resource-Policy` and `TYLIX_DB_READ_ONLY` are new in 3.2.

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

`npx tylix check`, `npx tylix dev` and the editor warn about a `{{@html}}` with neither. It is a warning, so nothing fails.

Allow more with options. Tags that run code, event attributes and `srcdoc` can't be allowed:

```tyx
{{@html sanitizeHtml(post.body, { tags: ["video"], attributes: { video: ["src", "controls"], a: ["target"] } })}}
```

In a controller, or in React, Vue, Svelte and Angular, import it:

```ts
import { sanitizeHtml } from "@tylix/shared/html";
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
| Request body | `MAX_BODY_BYTES`, or `bodyLimit` in a [route rule](/docs/routing#route-rules) | 1 MB; new apps set 4 MB |
| Request line and headers | `MAX_HEADER_BYTES` | 16 KB, then `431` |
| Idle connections | `KEEP_ALIVE_TIMEOUT_MS` | 65 s |
| A WebSocket message | `CHANNELS_MAX_PAYLOAD` | 64 KB |
| Requests per client | `rateLimit` in a [route rule](/docs/routing#route-rules) | none; sign-in has its own |

Rate limits count across all workers and servers that share a store.

## Files and URLs from users

- PDFs and workbooks load images and fonts from public addresses only, checked again after every redirect, so a URL a user typed can't reach your internal network. `remote: { hosts: [...] }` narrows it further. See [PDF documents](/docs/js/pdf#files-and-urls).
- Text that starts with `=` in an exported `.csv` or `.xlsx` stays text. See [Excel & CSV](/docs/js/excel#csv).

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
