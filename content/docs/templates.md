---
title: Template syntax
description: Interpolation, conditionals, lists, two-way binding, class and style directives, event modifiers, promises and slots.
---

Templates are HTML with `{{ }}` for expressions and `{{# }}` for blocks. Expressions can read state, computed values, props, capabilities and loop variables.

## Text and attributes

```tyx
<p>{{ user.name }}</p>
<a href="{{ `/posts/${post.id}` }}">{{ post.title }}</a>
<img src="{{ post.cover }}" alt="" />
```

Text is always escaped. To render HTML, use `{{@html}}` and say where it comes from. `sanitizeHtml()` cleans HTML somebody else wrote, and `trusted()` marks your own:

```tyx
<article>{{@html sanitizeHtml(post.bodyHtml)}}</article>
<figure>{{@html trusted(chart.svg)}}</figure>
```

Both are there in every template. Without either, `npx tylix check` and the editor show a warning. See [HTML in a page](/docs/security#html-in-a-page).

## Conditionals

```tyx
{{#if loading}}
  <p>Loading…</p>
{{#else if error}}
  <p class="error">{{ error }}</p>
{{#else}}
  <PostList posts="{{ posts }}" />
{{/if}}
```

Close every block you open. A missing `{{/if}}`, `{{/each}}` or `{{/key}}` is an error that points at the block.

## Lists

```tyx
{{#each item, i in items}}
  <li>{{ i + 1 }}. {{ item.title }}</li>
{{#else}}
  <li>Nothing here yet.</li>
{{/each}}
```

The `{{#else}}` branch renders when the list is empty.

Each row stays tied to its item. When the list changes, rows whose item is still there keep their DOM, so focus, typed text and child components survive; new items get new rows, rows whose item left are removed, and reordered rows are moved rather than rebuilt. Adding one post to a list of a thousand builds one row.

Rows are matched to items by the item itself. When the list is replaced by new objects for the same records, as it is after fetching it again, give a `key` so the rows are matched by it instead and update in place:

```tyx
{{#each post in posts key post.id}}
  <PostCard post="{{ post }}" />
{{/each}}
```

The key can be any expression of the item and the index, such as `key user.email`, or `key k` in `{{#each [k, v] in Object.entries(totals) key k}}`.

### Long lists

A list of thousands of rows can render only the rows in view. Add `virtual` and the height of a row in pixels, and put the list in an element that scrolls:

```tyx
<div class="h-96 overflow-y-auto">
{{#each row in rows key row.id virtual 32}}
  <Row row="{{ row }}" />
{{/each}}
</div>
```

The rows in view, and a few more on each side, are built; spacers above and below stand in for the rest, so the scrollbar is the right size. Scrolling builds the rows that come into view and removes those that leave. Without a scrolling element around it, the list follows the page's own scroll. Building 10,000 rows takes about 18 ms this way, against about 760 ms for all of them.

- Every row must be exactly that tall. Set it in CSS (`height: 32px`), or rows drift as the visitor scrolls. For rows of different heights, leave the number out (below).
- The index (`{{#each row, i in rows ... virtual 32}}`) is the row's place in the whole list.
- In a `<tbody>` the spacers are `<tr>`s, in a `<ul>` or `<ol>` they are `<li>`s, elsewhere `<div>`s.
- With [server rendering](/docs/server-rendering), the server sends the first screenful of rows.
- Rows that aren't built aren't in the page: the browser's find-in-page and screen readers only see the rows in view. Keep virtual lists for data the visitor scrolls through, like logs, tables of records or search results, and give them a search of their own.

#### Rows of different heights

Messages, comments and cards wrap to different heights. Write `virtual` without a number and each row is measured once it is on the page:

```tyx
<div class="h-96 overflow-y-auto">
{{#each message in messages key message.id virtual}}
  <Message message="{{ message }}" />
{{/each}}
</div>
```

- A row is measured from its top to the next row's top, so margins between rows count. It is measured again when it changes size, such as when an image loads or the window gets narrower.
- Rows not measured yet count as the average of those that are (40 px before any), so the scrollbar settles as the visitor scrolls.
- When a row above the view turns out taller or shorter than guessed, the scroll position moves with it, so what the visitor is reading stays where it was.
- Measurements are kept by the row's `key`, so a row keeps its height when the list is reordered or new rows arrive at the top. Without a key, by position.
- The first build guesses 40 px a row, on the server and in the browser alike, so the server sends ~30 rows and the browser takes them over unchanged before it measures them.
- A list that isn't laid out (in a closed tab, under `display: none`) keeps its first rows until it is shown.

## Events

```tyx
<button onclick="{{ save() }}">Save</button>
<button onclick="{{ count = count + 1 }}">+1</button>
<input oninput="{{ search($event.target.value) }}" />
```

A handler is one update: everything it changes reaches the page once, when it returns, so a handler that sets ten fields redraws once. Code inside it that needs the updated page (to focus an input that just appeared, say) awaits `nextTick()` first:

```tyx
action
  async startEditing() {
    this.editing = true
    await nextTick()
    document.getElementById("title-input").focus()
  }
```

### Modifiers

```tyx
<form onsubmit.prevent="{{ save() }}">
<a onclick.prevent.stop="{{ open() }}">
<input onkeydown.enter="{{ add() }}" onkeydown.esc="{{ cancel() }}" />
<textarea onkeydown.ctrl.enter="{{ send() }}"></textarea>
```

| Kind | Modifiers |
| --- | --- |
| Behaviour | `prevent` `stop` `self` `once` `capture` `passive` |
| System keys | `ctrl` `shift` `alt` `meta` |
| Keys | `enter` `esc` `space` `tab` `up` `down` `left` `right` `delete` `backspace` |

## Two-way binding

```tyx
<input bind:value="{{ query }}" />
<input type="number" bind:value="{{ qty }}" />            <!-- stores numbers -->
<select bind:value="{{ country }}">…</select>
<input type="checkbox" bind:checked="{{ agree }}" />
<input type="radio" value="s" bind:group="{{ size }}" />
<input type="checkbox" value="a" bind:group="{{ tags }}" /> <!-- an array of checked values -->
```

`bind:value` works on text inputs, number inputs, `textarea`, `select` and `select multiple`.

## Element refs

`bind:this` puts the element itself in a state field, for the things only the DOM can do: focus, measure, draw, scroll.

```tyx
state
  search(HTMLInputElement | null): null

onMount {
  this.search?.focus()
}

template
  <input bind:this="{{ search }}" />
  <button onclick="{{ search?.select() }}">Select all</button>
```

- The field is set as soon as the element is built, so `onMount` and event handlers can use it. When the element goes away (its `{{#if}}` branch closes, its row is removed) the field goes back to `null`.
- On a component, `bind:this` gives its instance: `<Player bind:this="{{ player }}" />`, then `player.play()` calls one of its actions.
- The target is a state field or a property (`{{ refs.name }}`), never a loop variable or a computed value.
- With a type on the field, the checker knows the element: `bind:this` on an `<input>` needs a field that can hold an `HTMLInputElement`.

## Actions

`use:` runs a function on an element once it is on the page. That function is an action. Use it for behaviour you want on more than one element, or for libraries that take an element (charts, editors, date pickers).

```tyx
action
  tooltip(el: HTMLElement, text: string) {
    const tip = new Tooltip(el, text)
    return () => tip.destroy()
  }

template
  <button use:tooltip="{{ 'Save your changes' }}">Save</button>
  <canvas use:Charts.draw="{{ points }}"></canvas>
  <input use:autofocus />
```

- The action is called as `name(element, value)` a moment after the element is placed (so it is in the document and has a size). It never runs during [server rendering](/docs/server-rendering).
- It may return a cleanup function. The cleanup runs when the element goes away. When the value changes, the cleanup runs and the action is called again with the new value.
- Instead of a cleanup it may return `{ update(value), destroy() }`. Then a new value goes to `update` and the action is not called again.
- The name is a page action, a capability's method (`use:Charts.draw`) or an imported function. Reads inside the action do not subscribe to anything; only the `{{ }}` value is followed.
- If an action throws, the error goes to the [`{{#try}}`](#errors) block around the element, like a render error.
- The checker reads `use:` as a call: an action that takes an `HTMLInputElement` cannot go on a `<p>`, and the value must match its second parameter.

## Classes and styles

```tyx
<li class="item" class:active="{{ id is selected }}" class:done>…</li>
<div style:color="{{ color }}" style:--gap="{{ gap }}" style:fontSize="{{ size }}"></div>
```

`class:done` on its own is shorthand for `class:done="{{ done }}"`. These directives work alongside a dynamic `class` or `style` attribute.

## Transitions

An element can animate when the `{{#if}}` branch or `{{#each}}` row it belongs to appears or goes away:

```tyx
{{#if open}}
  <div class="panel" transition:slide>…</div>
{{/if}}

{{#each toast in toasts key toast.id}}
  <p in:fly="{{ { y: -12 } }}" out:fade animate:flip>{{ toast.text }}</p>
{{/each}}
```

- `transition:` plays both ways; `in:` only on the way in, `out:` only on the way out. Use one of each to pair two.
- The transitions are `fade`, `fly` (`x`, `y` in pixels, default `y: 8`), `scale` (`start`, default `0.95`) and `slide` (height, padding and margin).
- Options go in `{{ }}`: `duration` (ms, default 200), `delay` and `easing` (any CSS easing): `transition:fade="{{ { duration: 150 } }}"`. They are read when the transition plays.
- A leaving element stays on the page until its animation ends, next to what replaced it.
- `animate:flip` on an element of an `{{#each}}` row moves it smoothly to its new place when the list is reordered (default 250 ms). A row leaving with `out:` is taken out of the flow at once, so the rows after it slide up while it fades.

Transitions are local: an element animates when its own block adds or removes it, not when a block further out does. Nothing animates on the first render, when the browser takes over [server-rendered](/docs/server-rendering) HTML, for rows scrolling into a virtual list, or for visitors who prefer reduced motion. They use the browser's Web Animations, so there is no CSS to add.

### Your own transitions

Any other name is a function you write: a helper at the top of the file, an action, or a capability's member (`transition:Motion.pop`). It gets the element and the options, and returns [keyframes](https://developer.mozilla.org/en-US/docs/Web/API/Web_Animations_API/Keyframe_Formats) going from hidden to shown. On the way out they play backwards, like the built-in ones.

```tyx
function pop(el, o) {
  return [
    { opacity: 0, transform: `scale(${o.from ?? 0.6}) rotate(-4deg)` },
    { opacity: 1, transform: "none" },
  ]
}

template
{{#if saved}}
  <p class="badge" in:pop="{{ { from: 0.4, duration: 300 } }}" out:fade>Saved</p>
{{/if}}
```

- The options are what you wrote in `{{ }}`, plus `direction` (`"in"` or `"out"`). `duration`, `delay` and `easing` from them apply as for the built-ins.
- Return `{ keyframes, duration, delay, easing }` to set the timing yourself. It wins over the options.
- Return nothing to skip the animation this time.
- Actions are type-checked: `tylix check` reports options that don't fit the function's second parameter.

### Moving between lists

`crossfade()` makes a pair of transitions for an item that leaves one list and appears in another, such as a todo moving to "done". It glides from its old place to its new one instead of fading out in one spot and in at another:

```tyx
const [send, receive] = crossfade({ duration: 250 })

template
<ul>
{{#each t in todo key t.id}}
  <li in:receive="{{ { key: t.id } }}" out:send="{{ { key: t.id } }}" animate:flip>{{ t.text }}</li>
{{/each}}
</ul>
<ul>
{{#each t in done key t.id}}
  <li in:receive="{{ { key: t.id } }}" out:send="{{ { key: t.id } }}" animate:flip>{{ t.text }}</li>
{{/each}}
</ul>
```

- An element leaving with `out:send` and one arriving with `in:receive` in the same update pair up when their `key`s are equal. Each moves and scales between the two places while the old one fades out and the new one fades in.
- An element without a partner plays the `fallback` transition (a function as above), or a fade.
- `duration` is a number of milliseconds, or a function of the distance in pixels. The default grows with the distance, from 200 to 500 ms. `easing` sets the curve.

## Starting over with `{{#key}}`

```tyx
{{#key user.id}}
  <Profile user="{{ user }}" />
{{/key}}

{{#key message}}
  <p in:fade>{{ message }}</p>
{{/key}}
```

The content is built again from scratch whenever the expression becomes a different value. Components inside get fresh state and run `onMount` again, actions run again, and `in:` transitions play again. Other changes update the content in place as usual. Values are compared with `Object.is`, so a new object with the same fields still counts as a change.

## Portals

`<Portal to="…">` shows its content somewhere else in the document, at the end of the element `to` names. Use it for modals, menus and toasts that must escape a parent's `overflow: hidden`, `transform` or `z-index`:

```tyx
{{#if confirming}}
  <Portal to="body">
    <div class="backdrop" transition:fade>
      <div class="dialog" role="dialog" aria-modal="true">
        <p>Delete {{ post.title }}?</p>
        <button onclick="{{ remove() }}">Delete</button>
        <button onclick="{{ confirming = false }}">Cancel</button>
      </div>
    </div>
  </Portal>
{{/if}}
```

- `to` is a CSS selector (`"body"`, `"#toasts"`) or an element, for example a [ref](#element-refs): `to="{{ panel }}"`. The target can be in the same page or its layout.
- The content still belongs where the tag is. It reads that file's state, components and `inject` values, its [scoped styles](/docs/components#scoped-styles) apply, and it goes away when the `{{#if}}`, `{{#each}}` row or page around the tag does. If it has a leave transition, it stays until the transition ends.
- When `to` changes, the content is built again in the new target.
- If nothing matches `to`, the console shows a warning and the content isn't shown. The rest of the page is unaffected.
- With [server rendering](/docs/server-rendering), the server sends only an empty marker where the tag is. The browser builds the content once it takes the page over, which suits modals and toasts that start closed anyway.
- Events bubble from where the content is in the document, so a click inside the portal doesn't reach the elements around the `<Portal>` tag.
- `Portal` is a built-in name. A component can't be called `Portal`.

## Promises

```tyx
{{#await loadPosts()}}
  <p>Loading…</p>
{{#then posts}}
{{#each p in posts}}<h2>{{ p.title }}</h2>{{/each}}
{{#catch error}}
  <p>{{ error.message }}</p>
{{/await}}

{{#await stats then s}}{{ s.total }}{{/await}}
```

With [server rendering](/docs/server-rendering#slow-data-await), the page goes out without waiting for these blocks, and each block's content follows as soon as its data is in.

## Errors

`{{#try}}` keeps a part of the page that fails from taking the rest down with it:

```tyx
{{#try}}
  <Chart data="{{ stats }}" />
{{#catch error, retry}}
  <p>The chart failed: {{ error.message }}</p>
  <button onclick="{{ retry() }}">Try again</button>
{{/try}}
```

- It catches what goes wrong while the content is built (a component's state or template), later while it updates, and in a component's `needs` or `onMount`. The content is removed (its components' `onDestroy` runs) and the `{{#catch}}` part shows. The error is logged to the console and shown in Tylix DevTools.
- `retry()` builds the content again. Both names are optional: `{{#catch}}` or `{{#catch error}}`. Without `{{#catch}}`, a failed part just disappears.
- The nearest `{{#try}}` catches. An error in the `{{#catch}}` part goes to the `{{#try}}` around it.
- Not caught: errors in event handlers (they don't break what's on screen), and errors in a `{{ }}` expression, which are already caught one by one and logged with their line.
- Outside any `{{#try}}`, an error while the page is built still stops it, as before.

With [server rendering](/docs/server-rendering), a part that fails on the server is sent with its `{{#catch}}` content, and the browser takes it over as it is, without running the failed content again. `retry()` then runs it in the browser. The server sends only the error's name and message, not its stack.

## Snippets

A snippet is a piece of template with parameters, written once and rendered wherever it's needed in the same file:

```tyx
{{#snippet row(user, badge)}}
  <li>{{ user.name }} <small>{{ badge }}</small></li>
{{/snippet}}

<h2>Admins</h2>
<ul>{{#each user in admins key user.id}}{{@render row(user, "admin")}}{{/each}}</ul>
<h2>Everyone else</h2>
<ul>{{#each user in others key user.id}}{{@render row(user, "")}}{{/each}}</ul>
```

- A snippet can be rendered anywhere in the block it's written in (the template, an `{{#if}}` branch, an `{{#each}}` row), above or below it, and from inside itself, which suits trees. It sees what that block sees: state, and the block's `{{#each}}` variables.
- Wrapping elements don't make a block: a snippet inside a `<ul>` can be rendered next to the `<ul>`.
- Written inside a component's content, it can be rendered in any of that component's slots.
- When an argument changes (a new object for the same key, a state value), the snippet updates in place, like the rest of the template; its elements stay.
- Parameters are names or destructuring: `{{#snippet cell({ label, value })}}`. Defaults and `...rest` aren't supported.
- Rendering a name that isn't a snippet in the block or around it is a compile error.

A snippet belongs to its file. To reuse markup across files, make a [component](/docs/components).

## Literal code

Inside `<pre>`, `{{ }}` is printed as-is and whitespace is kept, which is handy for showing template code:

```tyx
<pre>{{#each post in posts}}
  {{ post.title }}
{{/each}}</pre>
```
