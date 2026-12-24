---
title: Components
description: Reusable pieces of UI with props, their own state and actions, and slots for children.
---

A component is a `.tyx` file that starts with `component <Name>`. It has the same sections as a page: `props`, `state`, [`load`](/docs/pages#loading-data), `computed`, `watch`, `provide`, `inject`, `form`, `action`, `onMount`, `onDestroy`, `template` and `style`.

```bash
npx tylix make:component StatCard
```

A component's `load` doesn't hold up the page: the component shows at once with `loading` true and fills in when the answer arrives (with server rendering, it's in the HTML already).

```tyx title="app/pages/components/StatCard.tyx"
component StatCard

import { IconTrendingUp } from "tylix-icons"

props
  label: string
  value: number
  change: number

computed
  up() {
    return this.change >= 0
  }

template
  <div class="card">
    <p class="label">{{ label }}</p>
    <p class="value">{{ value.toLocaleString() }}</p>
    <p class:up class:down="{{ not up }}">
      <IconTrendingUp /> {{ change }}%
    </p>
  </div>
```

Use it from a page or another component:

```tyx
import StatCard from "./components/StatCard"

template
  <StatCard label="Signups" value="{{ stats.signups }}" change="{{ stats.change }}" />
```

## Props

Props are declared with a type and passed as attributes. A static attribute is a string. Use `{{ }}` to pass any other value:

```tyx
<Avatar name="Ada" size="{{ 48 }}" user="{{ Auth.user }}" />
```

A type can be as exact as you like, and it is checked in the script and in the template:

```tyx
props
  post: { title: string, author: string | null }
  tags: array<{ label: string }>
  rows: array
```

`{{ post.titel }}` is then an error in the editor, `npx tylix dev` and `npx tylix check`. `array` alone is a list of anything, and `Object` is any object.

### Passing an action

Give a component an action by its name, without calling it. The component calls it like one of its own, with arguments, and gets what it returns:

```tyx
<ReplyBox onSave="{{ saveReply }}" />
```

```tyx title="ReplyBox.tyx"
component ReplyBox

props
  onSave: Function
  onCancel: Function

state
  text: ""
  error: ""

action
  async send() {
    const result = await this.onSave(this.text)
    this.error = result.ok ? "" : result.error
  }

template
  <textarea aria-label="Your reply" bind:value="{{ text }}"></textarea>
  <button onclick="{{ send() }}">Reply</button>
{{#if onCancel}}
  <button onclick="{{ onCancel() }}">Cancel</button>
{{/if}}
{{#if error}}
  <p role="alert">{{ error }}</p>
{{/if}}
```

Inside `saveReply`, `this` is still the page. A prop you leave out, like `onCancel` here, is empty. Before 3.3.2 the prop's name had to start with `on`, or `this` was the component.

## Cleaning up

A component inside an `{{#if}}` or an `{{#each}}` row is removed when the condition turns false or its item leaves the list. Anything its `onMount` started keeps running unless you stop it: return a function from `onMount`, or put the code in `onDestroy`.

```tyx title="Clock.tyx"
component Clock

state
  now: new Date()

onMount {
  const timer = setInterval(() => this.now = new Date(), 1000)
  return () => clearInterval(timer)
}

onDestroy {
  console.log("clock removed")
}

template
  <time>{{ now.toLocaleTimeString() }}</time>
```

Pages and layouts stay for as long as the browser shows the page, so their `onDestroy` doesn't run.

## Lazy components

A component far down the page (a chart, a comments section, a map) doesn't need to be built before the visitor scrolls to it. Mark it `lazy`:

```tyx
<h1>{{ post.title }}</h1>
<article>{{@html sanitizeHtml(post.body)}}</article>
<Comments lazy postId="{{ post.id }}" />
```

A lazy component is built when it comes within 200 pixels of the screen. Until then its `onMount` doesn't run, and anything it would load in `onMount` isn't loaded. If it never comes into view, it's never built. Until then an empty `<span data-tylix-lazy="Comments">` stands in its place.

With [server rendering](/docs/server-rendering#lazy-components), the server still renders a lazy component into the page, so visitors and search engines see it. The browser leaves it as plain HTML and takes it over when it's seen.

A lazy component inside another lazy component is built along with it. Browsers without `IntersectionObserver` build lazy components at once.

`lazy` saves the work of building a component, not the download: its code is in the app's script file with every other component, which is small. `lazy` takes no value. To decide in code whether to show a component, use `{{#if}}`.

## Slots

Components take children. Inside the component, `<slot />` renders them, `<slot name="x">` renders the children marked `slot="x"`, and content inside `<slot>` is the fallback.

```tyx title="Card.tyx"
component Card

props
  title: string

template
  <article>
    <h2>{{ title }}</h2>
    <slot>No content</slot>
    <footer><slot name="footer" /></footer>
  </article>
```

```tyx
<Card title="Hello">
  <p>Body, with the page's own state: {{ count }}</p>
  <button slot="footer" onclick="{{ count = count + 1 }}">+1</button>
</Card>
```

Slot content belongs to the page that wrote it, so `{{ count }}` above reads the **page's** state, not the card's.

## Provide and inject

Props go one level down. For components that work together, like tabs and the tab buttons inside them, a component can `provide` values to every component below it, and those components `inject` them:

```tyx title="Tabs.tyx"
component Tabs

state
  active: "first"

provide
  tabs: this

template
  <div class="tabs"><slot /></div>
```

```tyx title="Tab.tyx"
component Tab

props
  name: string

inject
  tabs

template
  <button class="{{ tabs.active === name ? 'on' : '' }}" onclick="{{ tabs.active = name }}">{{ name }}</button>
```

```tyx
<Tabs>
  <Tab name="first" />
  <Tab name="second" />
</Tabs>
```

- "Below" means rendered by it: in its template, or in the content it renders in its slots. So the `<Tab>`s above find `Tabs` even though the page wrote them. Tabs added later by an `{{#each}}` or an `{{#if}}` find it too.
- `inject` reads the nearest component above that provides the name. A component in between can provide the same name for its own part of the tree.
- Provided values stay reactive: each read of `tabs` or of a provided `theme: this.mode` reads the current value.
- When nothing above provides a name, it is `undefined`, and the browser console warns once. A default avoids both: `inject` then `size: "medium"`. Types work as in `state`: `size(string): "medium"`.
- Pages and layouts can provide to the components in their own template. A page doesn't see what its layout provides; for values the whole app shares, use a [capability](/docs/capabilities).

## Scoped styles

A `style` section is global: its rules apply to the whole page, so `h2 { ... }` in a card also styles every other `<h2>`. Write `style scoped` to make it apply only to the elements this file's template creates:

```tyx title="Card.tyx"
component Card

template
  <article class="card">
    <h2>{{ title }}</h2>
    <slot />
  </article>

style scoped
  .card { border: 1px solid #ddd }
  h2 { font-size: 1.1rem }
```

Each element of the template gets an attribute such as `data-t-3f9c2a1b`, and each selector is rewritten to match it: `h2` becomes `h2[data-t-3f9c2a1b]`. Rules inside `@media`, `@supports`, `@container` and `@layer` are scoped too. `@keyframes` and `@font-face` stay global.

- Slot content belongs to the file that wrote it, here and for styles: the page's scoped style reaches what it passes into `<Card>`, the card's doesn't.
- A scoped style doesn't reach into child components, including their root element. Style them from their own file, or with `:global()`.
- Markup from `{{@html}}` is not part of the template, so scoped rules don't reach it either.

`:global(...)` leaves part of a selector unscoped:

```css
:global(html.dark) .card { background: #222 }  /* .card is this file's */
.content :global(p) { margin: 0 }              /* any <p> inside .content, from {{@html}} too */
:global(body) { overflow: hidden }              /* not scoped at all */
```

Pages and layouts can use `style scoped` too. `style global` is the same as `style` today. In Tylix 3.0 `style` in a component will mean `style scoped`, and `style global` will keep a style global, so writing `style global` where a style is meant to reach elsewhere already prepares a component for it.

## Icons

`tylix-icons` ships 537 icons as components for every frontend:

```tyx
import { IconBolt, IconGithub, IconSearch } from "tylix-icons"

template
  <IconBolt class="w-4 h-4" />
```

## Packages

Any npm package can ship `.tyx` components. It only needs a `tylix-components.json` manifest that maps each exported name to a `.tyx` file. There's no bundler or `exports` map to configure.

## Icons

Every app includes `tylix-icons`: 571 outline icons as `.tyx` components (`import { IconBell } from "tylix-icons"`). Browse and search them all, and copy their imports, on the [Icons](/docs/icons) page.
