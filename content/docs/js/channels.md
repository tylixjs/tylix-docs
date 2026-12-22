---
title: Channels (realtime)
description: Live messages between the server and browsers over WebSockets. Define channels on the backend, broadcast from routes and jobs, join them from .tyx, React, Vue, Svelte or Angular, and serve them behind nginx with TLS.
---

A channel is a named WebSocket room. Browsers join it by name, and anything sent to the channel reaches everyone in it. Use channels for chat, notifications, live dashboards, progress bars for long jobs, and presence.

```bash
npx tylix make:channel chat      # a channel and a demo page
npx tylix channels:work          # the channel server, next to npx tylix dev
```

Open `/chat` in two browser tabs and type in one: the message appears in both.

## How it fits together

Channels run in their own process, the **channel server**, started with `npx tylix channels:work`. It listens on its own port, `CHANNELS_PORT` (default `6001`), separate from the app's HTTP port.

```text
 Browser ──── ws://host:6001/chat ────▶  channel server (npx tylix channels:work)
    ▲                                          │  ▲
    │                                          │  │  "channels" topic in the store
    └──── messages to everyone in "chat" ◀─────┘  │  (database or Redis)
                                                  │
 API route, job, task ────── broadcast("chat") ───┘
```

- A browser connects to `ws://<page host>:<CHANNELS_PORT>/<channel name>`, or `wss://` when the page is on `https`. Tylix writes the port into every page, so the browser code only needs the channel's name.
- Messages are JSON, both ways.
- `broadcast()` from your app doesn't talk to the channel server directly. It publishes to the app's **store**, and every channel server subscribed to it delivers the message to its browsers. That is why `broadcast()` works from other processes: every web worker, `queue:work`, Tinker, or another server.

| Piece | Where | What it does |
| --- | --- | --- |
| `app/channels.ts` | Backend | Declares channels and what happens when a browser connects, sends or leaves |
| `broadcast(name, data)` | Backend, anywhere | Sends to everyone on a channel |
| `useChannel(name)` | Frontend | Joins a channel from a page or component |
| `npx tylix channels:work` | A process | Runs the channel server |
| `STORE_DRIVER` | `.env` | Carries `broadcast()` messages to the channel server: `database` (default) or `redis` |

## Defining channels (backend)

Channels live in `app/channels.ts` (or `.js`), which exports an async `channels(server)` function. `make:channel` creates the file the first time and prints the lines to add after that.

```ts title="app/channels.ts"
import type { ChannelServer } from "@tylix/core";

export async function channels(server: ChannelServer) {
  server.channel("chat", {
    onConnect(client) {
      client.send(JSON.stringify({ type: "welcome", text: "You joined #chat" }));
    },

    onMessage(client, data) {
      // data is the parsed JSON a browser sent. Check it before relaying it.
      if (typeof data?.text !== "string" || data.text.length > 500) return;
      server.broadcast("chat", { type: "message", text: data.text, at: Date.now() });
    },

    onDisconnect(client) {},
  });

  // A channel browsers only listen to: no onMessage, so what they send is ignored.
  server.channel("deploys", {});
}
```

| API | |
| --- | --- |
| `server.channel(name, handlers)` | Registers a channel. Browsers join it at `/<name>`. A name that isn't registered is refused with close code `1008` |
| `authorize(req)` | Decides who may join, before anything else runs. `false` closes the connection with `1008` "Not allowed" |
| `onConnect(client, req)` | A browser joined. `req` is the request it connected with |
| `onMessage(client, data)` | A browser sent JSON. Messages that aren't valid JSON are dropped before this is called |
| `onDisconnect(client)` | A browser left (tab closed, page changed, network lost) |
| `server.broadcast(name, data)` | Sends `data` to everyone on `name`, on this server and on every other channel server |
| `client.send(JSON.stringify(data))` | Sends to one browser only. `client` is a [`ws`](https://github.com/websockets/ws) WebSocket |
| `client.close(code, reason)` | Disconnects one browser |

`channels(server)` runs once when `channels:work` starts. Restart `channels:work` after you change the file.

### Sending to one browser

Reply to the sender only with `client.send`:

```ts
onMessage(client, data) {
  if (data?.type === "ping") {
    client.send(JSON.stringify({ type: "pong", at: Date.now() }));
  }
},
```

### Keeping per-connection data

`client` is the same object for the whole connection, so you can keep data on it, or in a `Map` keyed by it:

```ts title="app/channels.ts"
export async function channels(server: ChannelServer) {
  const online = new Map<any, string>(); // client → name

  const announce = () =>
    server.broadcast("lobby", { type: "presence", users: [...new Set(online.values())] });

  server.channel("lobby", {
    onMessage(client, data) {
      if (data?.type === "join" && typeof data.name === "string") {
        online.set(client, data.name.slice(0, 40));
        announce();
      }
    },
    onDisconnect(client) {
      online.delete(client);
      announce();
    },
  });
}
```

This list is per channel server. With several channel servers, keep shared state in the store or the database instead.

## Broadcasting from the app (backend)

`broadcast()` from `@tylix/core` sends to everyone on a channel from the app's code: an API route, a controller, a job, a scheduled task, an observer, or Tinker. (Scheduled tasks in a Node app need 2.4.1 or later; before that, `schedule:work` didn't open the shared store, so its broadcasts reached no browser.)

```ts
import { broadcast } from "@tylix/core";

await broadcast("deploys", { status: "finished", version: "2.4.0" });
```

### From an API route

```ts title="app/routes/posts.ts"
import type { Router } from "@tylix/core";
import { broadcast } from "@tylix/core";
import { Post } from "../models/Post.js";

export async function routes(router: Router, { auth }) {
  router.post("/api/posts", auth(async (req, res) => {
    const post = await Post.create({ ...req.body, user_id: req.user.userId });
    await broadcast("posts", { type: "created", id: post.id, title: post.title });
    res.status(201);
    return res.json({ data: post });
  }));
}
```

### From a job: progress for a long task

```ts title="app/jobs/ExportReport.ts"
import { broadcast } from "@tylix/core";

export const ExportReport = {
  tries: 1,
  async handle({ reportId, rows }: { reportId: number; rows: number[] }) {
    const channel = "reports";
    for (let i = 0; i < rows.length; i++) {
      await processRow(rows[i]);
      if (i % 50 === 0) {
        await broadcast(channel, { reportId, progress: Math.round((i / rows.length) * 100) });
      }
    }
    await broadcast(channel, { reportId, progress: 100, url: `/exports/${reportId}.xlsx` });
  },
};
```

### From an observer

```ts title="app/observers/OrderObserver.ts"
import { broadcast } from "@tylix/core";

// Enabled by `static observers = [OrderObserver]` in app/models/Order.
export class OrderObserver {
  async updated(order: Record<string, unknown>) {
    await broadcast("orders", { type: "updated", id: order.id, status: order.status });
  }
}
```

### From Tinker

```js
tylix> const { broadcast } = await import("@tylix/core")
tylix> broadcast("deploys", { status: "test" })
```

Every browser on `deploys` receives `{ status: "test" }`. This is the quickest way to test a page's handler.

## Joining channels (frontend)

Each frontend has a `useChannel` (Angular: `injectChannel`) that connects to the channel server on the right port and scheme. Messages arrive parsed, and `send()` takes any JSON value.

### `.tyx` pages

`useChannel(name)` is built in, with no import. Create it in `onMount`, where the page runs in the browser:

```tyx title="app/pages/Chat.tyx"
page Chat

state
  messages: []
  draft: ""
  channel: null

onMount
  async {
    this.channel = useChannel("chat")
    this.channel.onMessage((data) => {
      if data.type is "message" {
        this.messages = this.messages.concat([data])
      }
    })
  }

action
  send() {
    if this.draft.trim() is not "" {
      this.channel.send({ text: this.draft })
      this.draft = ""
    }
  }

template
  <div class="max-w-lg mx-auto p-6">
{{#each m in messages}}
    <p>{{ m.text }}</p>
{{/each}}
    <input value="{{ draft }}" oninput="{{ draft = $event.target.value }}" placeholder="Type a message…" />
    <button onclick="{{ send() }}">Send</button>
  </div>
```

| Method | |
| --- | --- |
| `channel.onMessage(fn)` | Calls `fn(data)` for every message. Returns a function that removes the listener |
| `channel.send(data)` | Sends JSON. Called before the socket is open, it waits for it to open |
| `channel.close()` | Disconnects |

> [!NOTE]
> The `.tyx` `useChannel` doesn't reconnect on its own. If the channel server restarts, the page stops receiving until it's reloaded. The React, Vue, Svelte, Angular and `@tylix/client` versions below reconnect automatically.

A page that only listens doesn't need `send` or a form:

```tyx title="app/pages/Deploys.tyx"
page Deploys

state
  last: null

onMount
  async {
    const channel = useChannel("deploys")
    channel.onMessage((data) => this.last = data)
  }

template
{{#if last}}
  <p>Deploy {{ last.version }}: {{ last.status }}</p>
{{#else}}
  <p class="text-muted">Waiting for the next deploy…</p>
{{/if}}
```

### React

```tsx title="app/views/pages/Chat.tsx"
import { useState } from "react";
import { useChannel } from "@tylix/react";

type Message = { type: "message"; text: string; at: number };

export default function Chat() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const { send, status } = useChannel<Message>("chat", (message) => {
    setMessages((list) => [...list, message]);
  });

  return (
    <div>
      <p>Connection: {status}</p>
      {messages.map((m) => <p key={m.at}>{m.text}</p>)}
      <form onSubmit={(e) => { e.preventDefault(); send({ text: draft }); setDraft(""); }}>
        <input value={draft} onChange={(e) => setDraft(e.target.value)} />
        <button disabled={status !== "open"}>Send</button>
      </form>
    </div>
  );
}
```

It connects once the component is mounted (never during server rendering), reconnects on its own, and closes when the component unmounts. The handler always sees the latest props and state.

### Vue

```vue title="app/views/pages/Chat.vue"
<script setup lang="ts">
import { ref } from "vue";
import { useChannel } from "@tylix/vue";

const messages = ref<{ text: string }[]>([]);
const draft = ref("");
const { send, status } = useChannel<{ text: string }>("chat", (m) => messages.value.push(m));

function submit() {
  send({ text: draft.value });
  draft.value = "";
}
</script>

<template>
  <p>Connection: {{ status }}</p>
  <p v-for="(m, i) in messages" :key="i">{{ m.text }}</p>
  <form @submit.prevent="submit">
    <input v-model="draft" />
    <button :disabled="status !== 'open'">Send</button>
  </form>
</template>
```

`status` is a `ref`.

### Svelte

```svelte title="app/views/pages/Chat.svelte"
<script lang="ts">
  import { useChannel } from "@tylix/svelte";

  let messages: { text: string }[] = $state([]);
  let draft = $state("");
  const chat = useChannel<{ text: string }>("chat", (m) => (messages = [...messages, m]));
  const status = chat.status;

  function submit(event: SubmitEvent) {
    event.preventDefault();
    chat.send({ text: draft });
    draft = "";
  }
</script>

<p>Connection: {$status}</p>
{#each messages as m}<p>{m.text}</p>{/each}
<form onsubmit={submit}>
  <input bind:value={draft} />
  <button disabled={$status !== "open"}>Send</button>
</form>
```

Call `useChannel` when the component initialises (at the top of `<script>`). `status` is a store.

### Angular

```ts title="app/views/pages/chat.component.ts"
import { Component, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { injectChannel } from "@tylix/angular";

@Component({
  selector: "app-chat",
  imports: [FormsModule],
  template: `
    <p>Connection: {{ chat.status() }}</p>
    @for (m of messages(); track $index) { <p>{{ m.text }}</p> }
    <form (ngSubmit)="submit()">
      <input [(ngModel)]="draft" name="draft" />
      <button [disabled]="chat.status() !== 'open'">Send</button>
    </form>
  `,
})
export class ChatComponent {
  messages = signal<{ text: string }[]>([]);
  draft = "";
  chat = injectChannel<{ text: string }>("chat", (m) => this.messages.update((list) => [...list, m]));

  submit() {
    this.chat.send({ text: this.draft });
    this.draft = "";
  }
}
```

Call `injectChannel` in an injection context, such as a field initialiser. `status` is a signal.

### Plain JavaScript: `@tylix/client`

Outside a component, or in any script, use `channel()` from `@tylix/client`:

```ts
import { channel } from "@tylix/client";

const chat = channel<{ text: string }>("chat");
const stop = chat.onMessage((m) => console.log(m.text));
chat.onStatus((status) => console.log("status:", status));
chat.send({ text: "hi" });

stop();       // remove the listener
chat.close(); // disconnect for good
```

| Option | Default | |
| --- | --- | --- |
| `port` | the page's `CHANNELS_PORT`, else `6001` | The channel server's port |
| `url` | built from the page's host and `port` | A full `ws://` or `wss://` URL. Use it when the channel server has its own host name |
| `reconnect` | `true` | Reconnect after the connection drops: 0.5 s, 1 s, 2 s … up to 10 s apart |

Messages sent while disconnected are queued (the newest 100) and sent once the connection opens. Where there is no `WebSocket`, during server rendering for example, `channel()` returns an inert channel that does nothing, so you can create it unconditionally.

### Connection status

`status` is one of:

| Status | Meaning |
| --- | --- |
| `connecting` | Opening the first connection |
| `open` | Connected. `send()` goes out at once |
| `reconnecting` | The connection dropped; waiting to try again |
| `closed` | `close()` was called, or `reconnect: false` and the connection ended |

## Channels in a Rust app

In an app with `backend: "rust"`, declare channels on the `App` in `server/src/main.rs`. `npx tylix channels:work` then runs the binary's channel server: the same port, URL scheme and JSON messages, so every frontend example above works unchanged.

```rust title="server/src/main.rs"
use tylix::prelude::*;

fn main() {
    tylix::App::new()
        .pack(PACK)
        .auth()
        .routes(routes::all)
        .channels(|c| {
            // Every message goes to everyone on the channel.
            c.channel("chat").relay();

            // Or handle each event yourself.
            c.channel("lobby")
                .on_connect(|client, _server| client.send(&json!({ "type": "welcome" })))
                .on_message(|client, data, server| {
                    if data["text"].is_string() {
                        server.broadcast("lobby", json!({ "from": client.id, "text": data["text"] }));
                    }
                })
                .on_disconnect(|_client, _server| {});
        })
        .run();
}
```

Broadcast from a route or job with `ctx.broadcast`:

```rust title="server/src/routes/posts.rs"
async fn store(ctx: Ctx, user: AuthUser, Valid(input): Valid<PostInput>) -> Result<(StatusCode, Json<Post>), Error> {
    let post = Post::create(ctx.db()?, input).await?;
    ctx.broadcast("posts", &json!({ "type": "created", "id": post.id })).await?;
    Ok((StatusCode::CREATED, Json(post)))
}
```

In a job, it's `job.ctx.broadcast(...)`. Node and Rust share the store topic, so a Rust route can broadcast to a Node channel server and the other way round. If the Rust app registers no channels, `channels:work` falls back to `app/channels.ts`. See [Rust backend](/docs/rust).

## Configuration

| Setting | Default | |
| --- | --- | --- |
| `CHANNELS_PORT` / `channels.port` | `6001` | The port the channel server listens on, and the port pages tell browsers to connect to |
| `STORE_DRIVER` | `database` | How `broadcast()` reaches the channel server: `database` or `redis`. Not `memory` (below) |
| `REDIS_URL` | | With `STORE_DRIVER=redis` |
| `CHANNELS_MAX_PAYLOAD` | `65536` | The largest message a browser may send, in bytes. A bigger one closes its connection with `1009` |

```ts title="tylix.config.ts"
export default {
  channels: { port: 6001 },
};
```

### Which store driver

| Driver | Delivery | Use it when |
| --- | --- | --- |
| `database` | Through the `tylix_events` table: at once on PostgreSQL (`LISTEN/NOTIFY`), polled every 250 ms on other databases and behind PgBouncer in transaction mode. Messages older than a minute are deleted | The default. Fine for notifications, dashboards and chat on one or a few servers |
| `redis` | Redis pub/sub: immediate | High message rates, many servers, or when 250 ms is too slow. `npm install redis` and set `REDIS_URL` |
| `memory` | Only inside one process | Never with channels: `channels:work` is its own process, so `broadcast()` from the app can't reach it. `server.broadcast()` inside `app/channels.ts` still works |

## Running in development

Run the channel server next to the app, in a second terminal:

```bash
npx tylix dev
```

```bash
npx tylix channels:work
```

```text
Channel server running on ws://localhost:6001 (store: database)
```

## Running in production

In production you run three or four long-lived processes, each restarted if it stops:

| Process | Command |
| --- | --- |
| Web | `npx tylix start --workers auto` |
| Channels | `npx tylix channels:work` |
| Queue (if you use jobs) | `npx tylix queue:work` |
| Scheduler (if you use scheduled tasks) | `npx tylix schedule:work` |

With [PM2](https://pm2.keymetrics.io), add the channel server to the `ecosystem.config.cjs` that `npx tylix deploy:init pm2` writes:

```js title="ecosystem.config.cjs"
{
  name: "my-app-channels",
  script: "node_modules/@tylix/cli/src/index.js",
  args: "channels:work",
  env_production: { NODE_ENV: "production", CHANNELS_PORT: 6002 },
},
```

For systemd units, see [Deployment](/docs/js/deployment#running-the-processes-with-systemd).

## Behind nginx (TLS)

A page on `https://` must use `wss://`, so the channel port needs TLS too. The browser connects to the **same host name** as the page, on **`CHANNELS_PORT`**. nginx terminates TLS on that public port and forwards to the channel server on a private one.

The trick is that the two processes read `CHANNELS_PORT` for different things:

| Process | `CHANNELS_PORT` | Why |
| --- | --- | --- |
| Web (`tylix start`) | `6001` | The public port written into pages. Browsers connect to `wss://example.com:6001/<channel>` |
| Channel server (`tylix channels:work`) | `6002` | The private port nginx forwards to |

Keep `CHANNELS_PORT=6001` in `.env` for the web process, and start the channel server with `CHANNELS_PORT=6002` set in its environment. A variable set in the environment wins over `.env`.

```bash
CHANNELS_PORT=6002 npx tylix channels:work
```

Then in nginx:

```nginx title="/etc/nginx/sites-available/example.com"
# Upgrade only when the client asks for a WebSocket.
map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
}

# Channels: wss://example.com:6001/<channel> → ws://127.0.0.1:6002/<channel>
server {
    listen 6001 ssl;
    listen [::]:6001 ssl;
    server_name example.com;

    ssl_certificate     /etc/letsencrypt/live/example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/example.com/privkey.pem;

    location / {
        proxy_pass http://127.0.0.1:6002;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # nginx closes a proxied connection after 60 s without traffic by
        # default. Keep quiet sockets open for an hour.
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
    }
}
```

The full file, with the app's own `server` block on port 443 and the redirect from port 80, is in [Deployment](/docs/js/deployment#nginx).

Then:

1. Open port `6001` in the firewall, and keep `6002` closed to the outside. The channel server listens on every interface, so the firewall is what keeps it private: `sudo ufw allow 6001/tcp` and no rule for `6002`.
2. Check the configuration and reload: `sudo nginx -t && sudo systemctl reload nginx`.
3. Test from your machine: open the site, then the browser's developer tools, **Network**, filter **WS**. The `chat` request should show status `101`.

From a terminal, with [`websocat`](https://github.com/vi/websocat):

```bash
websocat wss://example.com:6001/chat
```

Type `{"text":"hello"}` and press Enter. Every open page on `chat` shows it.

> [!TIP]
> The certificate must cover the host name the browser uses. The same Let's Encrypt certificate as the site works: it's tied to the name, not the port.

### Several servers behind a load balancer

Run a channel server on each machine with `STORE_DRIVER=redis` and the same `REDIS_URL`. A message broadcast anywhere reaches the browsers on every machine. Each browser stays on the machine it connected to for the life of the connection, so no sticky sessions are needed for channels.

## Security

> [!WARNING]
> A channel without `authorize` is public. Anyone who knows its name can join it, read what's sent to it, and send to it.

`authorize` gets the request the browser connected with, cookies included. This channel is for signed-in users:

```ts title="app/channels.ts"
import { parseCookies } from "@tylix/core";
import { ACCESS_TOKEN_COOKIE, verifyTylixAccessToken } from "@tylix/auth";

server.channel("team", {
  async authorize(req) {
    const token = parseCookies(req)[ACCESS_TOKEN_COOKIE];
    const { valid } = await verifyTylixAccessToken(token ?? "", process.env.AUTH_SECRET);
    return valid;
  },
});
```

An error in `authorize` refuses the connection too. In Go it is `c.Channel("team").Authorize(func(r *http.Request) bool { ... })`, and in Rust `c.channel("team").authorize(|req| async move { ... })`. It runs once, when the browser joins: someone who signs out keeps their open connection.

Also:

- Treat every message from a browser as untrusted. Validate its shape and size in `onMessage` before relaying it, as in the `chat` example above.
- Make channels that only the server writes to: leave out `onMessage`, and send with `broadcast()` from routes, which do check the user.
- Send private notices through the API instead: broadcast only "something changed" (`{ type: "orders-updated" }`), and let each browser fetch its own data with `useApi`, which runs the route's auth and permissions.

Every connection is checked every 30 seconds and dropped when it doesn't answer. A browser that can't keep up misses messages, instead of growing the server's memory.

## Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| `WebSocket connection to 'ws://localhost:6001/chat' failed` in development | The channel server isn't running. Start `npx tylix channels:work` |
| The connection closes at once with code `1008` | The channel name isn't registered in `app/channels.ts`. Names are case-sensitive |
| Browser messages work but `broadcast()` from the app does nothing | `STORE_DRIVER=memory`, or the web process and the channel server use different databases or Redis URLs. Use `database` or `redis`, shared by both |
| `broadcast()` messages arrive about a quarter-second late | Expected with the `database` store. Use `redis` for immediate delivery |
| `Mixed Content` or `SecurityError` on an `https` page | The page tried `ws://`. Put the channel port behind TLS (nginx above) |
| Works on the server's own address but not through the domain | The firewall blocks `CHANNELS_PORT`, or nginx isn't listening on it. Check with `sudo ss -ltnp \| grep 6001` |
| Connections drop after exactly 60 seconds behind nginx | `proxy_read_timeout` is the default 60 s. Raise it as above |
| `400 Bad Request` from nginx | The `Upgrade` and `Connection` headers aren't passed. Check `proxy_http_version 1.1` and both `proxy_set_header` lines |
| `Error: listen EADDRINUSE :::6001` | Another process, often nginx, already uses the port. Give the channel server its private port with `CHANNELS_PORT=6002` |
| Messages stop after the channel server restarts (`.tyx` page) | The `.tyx` `useChannel` doesn't reconnect. Reload the page, or use `@tylix/client`'s `channel()` |
