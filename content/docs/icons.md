---
title: Icons
description: Every icon in tylix-icons, with search and click-to-copy, plus how to use them in .tyx, React, Vue, Svelte and Angular, size and colour them, make them accessible and add your own.
---

`tylix-icons` is a set of 571 icons, drawn on a 24×24 grid with a 1.5 stroke and round caps, each with a [filled form](#filled-icons). Every new Tylix app already depends on it, so you don't need to install anything. The same icons are available as `.tyx` components and as React, Vue, Svelte and Angular components.

```tyx title="app/pages/Inbox.tyx"
page Inbox

import { IconBell, IconSearch } from "tylix-icons"

template
  <header class="flex items-center gap-3">
    <IconSearch class="w-4 h-4 text-muted" />
    <IconBell class="w-5 h-5 text-rose-500" />
  </header>
```

## All icons

Type to filter by name. Words are matched separately, so `arrow left` finds `IconArrowLeft`, `IconArrowDownLeft`, `IconArrowUpLeft` and `IconArrowUturnLeft`. Pick your frontend, then click an icon to copy its import line.

```icon-gallery
```

The component name is always `Icon` followed by the name shown under the icon in PascalCase: `IconArrowLeft`, `IconChevronDown`, `IconTrash`.

## Using icons

### In `.tyx` pages and components

Import the icons a file uses from `tylix-icons`, then use them like any component. Each one compiles to an inline `<svg>`, and only the icons you import end up in the page.

```tyx title="app/pages/Posts.tyx"
page Posts

import { IconPlus, IconPencil, IconTrash } from "tylix-icons"

state
  posts: []

template
  <button class="tx-btn tx-btn-primary" onclick="{{ createPost() }}">
    <IconPlus class="w-4 h-4" /> New post
  </button>

{{#each post in posts}}
  <div class="flex items-center gap-2">
    <span class="flex-1">{{ post.title }}</span>
    <button onclick="{{ edit(post) }}" aria-label="Edit {{ post.title }}">
      <IconPencil class="w-4 h-4" />
    </button>
    <button onclick="{{ remove(post) }}" aria-label="Delete {{ post.title }}">
      <IconTrash class="w-4 h-4 text-red-500" />
    </button>
  </div>
{{/each}}
```

A `.tyx` icon takes one prop, `class`. Without it the icon is `w-5 h-5` (20 px).

### In React

```tsx title="app/views/pages/Inbox.tsx"
import { IconBell, IconSearch } from "tylix-icons/react";

export default function Inbox() {
  return (
    <header className="flex items-center gap-3">
      <IconSearch size={16} className="text-muted" />
      <IconBell size={20} className="text-rose-500" title="Notifications" />
    </header>
  );
}
```

### In Vue

```vue title="app/views/pages/Inbox.vue"
<script setup>
import { IconBell, IconSearch } from "tylix-icons/vue";
</script>

<template>
  <header class="flex items-center gap-3">
    <IconSearch class="w-4 h-4 text-muted" />
    <IconBell :size="20" class="text-rose-500" title="Notifications" />
  </header>
</template>
```

### In Svelte

```svelte title="app/views/pages/Inbox.svelte"
<script>
  import { IconBell, IconSearch } from "tylix-icons/svelte";
</script>

<header class="flex items-center gap-3">
  <IconSearch class="w-4 h-4 text-muted" />
  <IconBell size={20} class="text-rose-500" title="Notifications" />
</header>
```

### In Angular

Angular icons are standalone components. List each icon in the component's `imports`, then use its selector, which is the name in kebab case (`IconBell` → `<icon-bell>`).

```ts title="app/views/pages/inbox.component.ts"
import { Component } from "@angular/core";
import { IconBell, IconSearch } from "tylix-icons/angular";

@Component({
  selector: "app-inbox",
  imports: [IconBell, IconSearch],
  template: `
    <header class="flex items-center gap-3">
      <icon-search class="w-4 h-4 text-muted" />
      <icon-bell class="text-rose-500" title="Notifications" />
    </header>
  `,
})
export class InboxComponent {}
```

## Filled icons

Every icon has a filled form with `Solid` after its name, in `.tyx` and every framework. Use it for what is active or selected:

```tyx
import { IconHeart, IconHeartSolid } from "tylix-icons"

{{#if liked}}
  <IconHeartSolid class="w-5 h-5 text-rose-500" />
{{#else}}
  <IconHeart class="w-5 h-5" />
{{/if}}
```

In Angular the selector is `<icon-heart-solid>`. The gallery above shows the outlines. The filled forms are new in 3.2.

## From the terminal

```bash
npx tylix icons delete        # IconTrash, IconX, IconBackspace, ...
npx tylix icons user --all
```

It finds icons by name or by meaning, and prints the import for your frontend. In code: `searchIcons("money", { limit: 5 })` from `tylix-icons/data/search`.

## Props

React, Vue, Svelte and Angular icons take the same props:

| Prop | Default | |
| --- | --- | --- |
| `size` | `20` (Angular: `1.25rem`) | Width and height in pixels. In Angular, bind it: `[size]="16"`. Size classes such as `w-4 h-4` override it |
| `strokeWidth` | `1.5` | The line thickness. `2` reads better below 16 px, `1.25` at 32 px and above |
| `title` | none | A name for screen readers. Without it the icon is decorative and hidden from them |

Every other attribute (`class`, `className`, `style`, `id`, `onClick`, `data-*`, …) is passed to the `<svg>`.

## Size and colour

Icons draw with `currentColor`, so they take the text colour of whatever they're in. Colour an icon with a text colour class, or let it follow its parent:

```tyx
<IconCheck class="w-4 h-4 text-emerald-500" />
```

Here the icon has no colour class, so it follows the button's text colour, hover included:

```tyx
<button class="text-muted hover:text-ink">
  <IconCog class="w-5 h-5" />
</button>
```

Common sizes:

| Class | Pixels | Use it for |
| --- | --- | --- |
| `w-3.5 h-3.5` | 14 | Inline with small text, badges |
| `w-4 h-4` | 16 | Buttons, inputs, menu items |
| `w-5 h-5` | 20 | The default: navigation, toolbars |
| `w-6 h-6` | 24 | The grid the icons are drawn on; headers |
| `w-8 h-8` and up | 32+ | Empty states and illustrations |

To line an icon up with text, put both in a flex row: `class="inline-flex items-center gap-1.5"`. The icons have no built-in margin.

## Accessibility

An icon next to a text label is decoration. Leave it as it is: screen readers read the label.

An icon on its own, such as an icon-only button, needs a name. Put it on the button, which is what gets focus:

```tyx
<button onclick="{{ close() }}" aria-label="Close">
  <IconX class="w-4 h-4" />
</button>
```

In React, Vue, Svelte and Angular you can instead give the icon a `title`. The `<svg>` then gets `role="img"` and a `<title>`, and screen readers announce it.

## Icons in your own components

Pass the icon's class through a prop to let the parent choose the size and colour:

```tyx title="app/pages/components/StatCard.tyx"
component StatCard

import { IconTrendingUp } from "tylix-icons"

props
  label: string
  value: string
  iconClass?: string

template
  <div class="rounded-xl border p-5">
    <IconTrendingUp class="{{ iconClass or 'w-5 h-5 text-mint' }}" />
    <p class="mt-3 text-sm text-muted">{{ label }}</p>
    <p class="text-2xl font-semibold">{{ value }}</p>
  </div>
```

To choose an icon from data, for example a menu built from an array, map names to components in React, Vue and Svelte:

```tsx
import { IconCog, IconHome, IconUsers } from "tylix-icons/react";

const ICONS = { home: IconHome, users: IconUsers, settings: IconCog };

{menu.map((item) => {
  const Icon = ICONS[item.icon];
  return <a href={item.href}><Icon size={16} /> {item.label}</a>;
})}
```

In `.tyx`, use `{{#if}}` branches, or render the raw markup from `tylix-icons/data` (below).

## Raw SVG data

`tylix-icons/data` exports every icon's inner SVG markup, keyed by name without the `Icon` prefix. Use it to build your own wrapper, render icons on the server, put them in emails or PDFs, or list them as this page does.

```ts
import { icons } from "tylix-icons/data";

icons.Bell;
// '<path d="M6 10a6 6 0 0112 0c0 4 1.5 5.5 1.5 5.5H4.5S6 14 6 10z"/><path d="M10 18a2 2 0 004 0"/>'

export function svg(name: keyof typeof icons, size = 20) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
}

Object.keys(icons).length; // 571
```

`solidIcons` holds the filled forms, under the same names; draw those with `fill="currentColor"` and no stroke.

The wrapper of an outline must set `fill="none"`, `stroke="currentColor"`, `stroke-linecap="round"` and `stroke-linejoin="round"`: the markup only holds the shapes.

## Your own icons

`make:icon` writes a `.tyx` icon component from an SVG path, with the same `class` prop and defaults as the built-in ones:

```bash
npx tylix make:icon IconRocket "M12 2c3 2 5 6 5 10l-2 4H9l-2-4c0-4 2-8 5-10zM9 16l-2 4M15 16l2 4"
```

```text
✔ Icon created: app/pages/components/IconRocket.tyx
```

```tyx
import IconRocket from "./components/IconRocket"

<IconRocket class="w-5 h-5 text-orange-500" />
```

Pass the `d` of a single `<path>`. Draw on a 24×24 grid with strokes, not fills, so it matches the rest. For an icon with circles or several paths, edit the generated file and add them inside the `<svg>`.

## Bundle size

Each icon is its own module, and the package is marked side-effect free, so a bundle only contains the icons it imports, however many icons the package has. For a tool that loads a whole module to use one icon, each has its own entry point: `tylix-icons/react/IconBell`.

`npx tylix icons --sprite Bell,Trash,StarSolid` writes those icons to `public/icons.svg`, for `<svg><use href="/icons.svg#Bell" /></svg>`. Compressed, a page with a sprite is about the same size as one with inline icons, so use it only when you need one file, for example in HTML from another program.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| A `.tyx` file fails to compile on an icon import | Check the name in the gallery above. Names are PascalCase and start with `Icon` (`IconCog`, not `IconSettings` or `icon-cog`) |
| The icon is invisible | It has the colour of its parent. On a white button with white text, give it a text colour class |
| The icon is the wrong size in React | `size` sets `width` and `height`; a `className` with `w-*` and `h-*` wins over it |
| An icon is missing after upgrading | The gallery shows the icons of the newest release. Run `npm install tylix-icons@latest` |
| Need a brand icon | The set has no brand logos. Add one with `make:icon`, or use the logo's SVG file from `public/` |
