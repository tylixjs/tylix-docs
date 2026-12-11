---
title: Components
description: Reusable pieces of UI with props, their own state and actions, and slots for children.
---

A component is a `.tyx` file that starts with `component <Name>`. It has the same sections as a page: `props`, `state`, `computed`, `action`, `onMount`, `onDestroy`, `template` and `style`.

```bash
npx tylix make:component StatCard
```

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
<article>{{@html post.body }}</article>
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
