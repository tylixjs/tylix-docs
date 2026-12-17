---
title: Translations
description: Put each language's messages in app/lang/<locale>.json and write {{ t("key") }}. Plural forms, values formatted for the locale, a language switch without a reload, and server rendering in the visitor's language.
---

Each language has a file in `app/lang`, named after its locale:

```json title="app/lang/en.json"
{
  "cart": {
    "title": "Your cart",
    "items": { "=0": "Your cart is empty", "one": "{count} item", "other": "{count} items" },
    "total": "Total: {amount}"
  },
  "hello": "Hello {name}"
}
```

```json title="app/lang/fr.json"
{
  "cart": {
    "title": "Votre panier",
    "items": { "=0": "Votre panier est vide", "one": "{count} article", "other": "{count} articles" },
    "total": "Total : {amount}"
  },
  "hello": "Bonjour {name}"
}
```

Templates and scripts call `t()` with a message's key. Nested objects give dotted keys:

```tyx title="app/pages/Cart.tyx"
page Cart

needs Basket

template
  <h1>{{ t("cart.title") }}</h1>
  <p>{{ t("cart.items", { count: Basket.items.length }) }}</p>
  <p>{{ t("cart.total", { amount: Basket.total }) }}</p>
```

`t()` works in every page, layout and component, and in actions. A member of your own named `t` takes precedence over it.

## Values and plural forms

- `{name}` in a message is replaced by the value with that name. Numbers and dates are formatted for the locale, so `1234.5` shows as `1,234.5` in English and `1 234,5` in French.
- A message that is an object with an `other` key is a plural message. `t()` picks its form from `count`, or from `n`, or from the first number among the values. An exact match such as `"=0"` wins. Otherwise the form is the locale's plural category: `zero`, `one`, `two`, `few`, `many` or `other`. Languages differ in which categories they use; Polish needs `one`, `few` and `many`, for example.

## Which language

The visitor's locale is chosen in this order:

1. The language they picked with `setLocale()`, kept in the `tylix_locale` cookie.
2. Their browser's languages, best first. If you offer `fr`, a visitor with `fr-CA` gets it.
3. The default locale.

`<html lang>` follows the chosen locale. With server rendering, the HTML already arrives with the visitor's `lang`. Without it, the HTML has the default locale's `lang`, or the one your `app/index.html` sets, and the browser switches it as the page starts.

The default locale is `en` when you have `en.json`, and otherwise the first file. To choose the default yourself, or to limit and order the locales, set them in `tylix.config`:

```ts title="tylix.config.ts"
export default {
  i18n: { default: "fr", locales: ["fr", "en", "pt-BR"] },
};
```

A message that is missing in the visitor's locale falls back to the default locale's message, and then to the key itself. While you develop, `tylix dev` warns about each missing message once, in the browser console.

## The locale in the URL

To give each language its own URLs, such as `/fr/about`, turn on `prefix`:

```ts title="tylix.config.ts"
export default {
  i18n: { default: "en", locales: ["en", "fr"], prefix: true },
};
```

- With `prefix: true`, the default locale has no prefix: `/about` is English and `/fr/about` French. `/en/about` redirects to `/about` (301).
- With `prefix: "all"`, every locale has one: `/` redirects to `/en` (302).
- The URL decides the locale, before the cookie and the browser's languages.
- `href()` and links stay in the current locale. `setLocale()` goes to the same page in the new locale.
- The [sitemap](/docs/routing#sitemap) lists each page once per locale.

Node, Rust and Go serve the prefixed URLs the same way. This works for `.tyx` pages; React, Vue, Svelte and Angular apps don't have it yet.

## Switching language

`setLocale()` re-renders every `t()` on the page in the new language at once, without a reload. It also saves the choice in the cookie for the next visit, and for server renders:

```tyx title="app/pages/components/LanguagePicker.tyx"
component LanguagePicker

template
  <button onclick="{{ setLocale('en') }}" aria-pressed="{{ getLocale() === 'en' }}">English</button>
  <button onclick="{{ setLocale('fr') }}" aria-pressed="{{ getLocale() === 'fr' }}">Français</button>
```

- `getLocale()` returns the locale in use.
- `setLocale()` throws when the app has no such locale.
- Each switch dispatches a `tylix:locale` event on `window`, with `{ locale }` as its detail.

## Server rendering

With [server rendering](/docs/server-rendering), the page is rendered in the visitor's language. The server takes the language from the `tylix_locale` cookie, and otherwise from the `Accept-Language` header, ranked by its q-values. The browser then takes over the page in that same language, so nothing changes in front of the visitor. This works the same on the Node, Rust and Go backends.

## Checking keys

`tylix check` reports:

- each literal key passed to `t("...")` that the default locale doesn't have, as an error at its line;
- a message file that isn't valid JSON, as an error;
- a message that is a list or a number, as an error;
- a key one locale is missing (it shows the default locale's message instead), as a warning;
- a key a locale has that the default locale doesn't, as a warning.

```text
✘ app/pages/Cart.tyx
  app/pages/Cart.tyx:8:12  No message "cart.totl" in app/lang/en.json
    > 8 |   <p>{{ t("cart.totl", { amount: Basket.total }) }}</p>
        |            ^^^^^^^^^

⚠ app/lang
  fr.json lacks 1 message(s), shown from the default: cart.total
```

The messages are included in the shared app script. `tylix build` records them, so a changed message file rebuilds the page bundle.
