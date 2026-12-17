---
title: Installable apps (PWA)
description: Make any Tylix app installable and offline-ready, for every frontend, with an update and install prompt.
---

Choose **Installable app** when creating the project (or pass `--pwa`), or add it later:

```bash
npx tylix make:pwa
```

That adds icons, an offline page, the `pwa` config and an update and install prompt.

```ts title="tylix.config.ts"
export default defineConfig({
  pwa: {
    name: "Acme",
    shortName: "Acme",
    themeColor: "#0034CA",
    backgroundColor: "#ffffff",
  },
});
```

Tylix serves the manifest and the service worker. Icons and `offline.html` live in `public/`.

> [!IMPORTANT]
> Pages are never cached, because they can hold a signed-in user's data. Visitors who are offline get `public/offline.html` instead.

## Offline pages

A public `.tyx` page can open offline too. Mark it in its `meta` section:

```tyx title="app/pages/docs/Index.tyx"
page DocsHome

meta
  offline true

template
  <h1>Docs</h1>
```

The service worker keeps a copy of it: a page without params when the worker installs, a page with params (`/docs/:slug`) each time it is visited. The copy is fetched without cookies, so it never holds a signed-in visitor's data. For the same reason, `offline true` on a page that needs a signed-in visitor is an error in `tylix check`, `tylix routes:check` and `tylix build`.

## On a .tyx page

The `Pwa` capability exposes the state:

```tyx
component InstallButton

uses
  Pwa

template
{{#if Pwa.installable}}
  <button onclick="{{ Pwa.install() }}">Install the app</button>
{{/if}}
{{#if Pwa.updateAvailable}}
  <button onclick="{{ Pwa.update() }}">Reload for the new version</button>
{{/if}}
{{#if not Pwa.online}}
  <p>You're offline</p>
{{/if}}
```

| Field | |
| --- | --- |
| `Pwa.supported` | The browser supports service workers |
| `Pwa.installable` | The install prompt is available |
| `Pwa.installed` | Running as an installed app |
| `Pwa.updateAvailable` | A new version is waiting |
| `Pwa.offlineReady` | Assets are cached for offline use |
| `Pwa.online` | The browser has a connection |

React, Vue, Svelte and Angular starters get the same prompt as a component.
