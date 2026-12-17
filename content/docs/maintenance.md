---
title: Maintenance mode
description: Take a site offline with npx tylix off and bring it back with npx tylix on. Visitors see a "Down for maintenance" page, API calls get 503 JSON, and your team can still get in with a password or from allowed addresses.
---

Since 2.4.1, `npx tylix off` takes a running site offline and `npx tylix on` brings it back. You don't restart anything: every server process notices within a second. This works the same with the Node and Rust backends.

```bash
npx tylix off                                   # offline
npx tylix on                                    # online again
```

`down` and `up` are aliases: `npx tylix down` and `npx tylix up` do the same.

> There is no `npx tylix:off` form. npx treats everything before the first space as the command to find, so `npx tylix:off` looks for a program or package called `tylix:off`, and there is none. Put a space between `tylix` and the command, as with every other Tylix command.

## What visitors see

While the site is offline:

| Request | Answer |
| --- | --- |
| A page in the browser | `503` with a self-contained "Down for maintenance" page: your message, and a password field if you set a password |
| An API call, `fetch` or `useApi` | `503` with `{"error": "<message>", "maintenance": true}` |
| `/health`, `/ready`, `/metrics` | Answered as usual, so load balancers and uptime checks don't take the server out of rotation |

Every `503` carries `Cache-Control: no-store`, so nginx, CDNs and browsers don't keep the maintenance page after you go back online. With `--retry` it also carries `Retry-After`, which tells search engines and well-behaved clients when to come back.

The page has its own styles and loads no other files: no CSS, JavaScript or images from your app. It shows correctly even if the build is half-way through being replaced.

## Options

```bash
npx tylix off \
  --message "Upgrading the database. Back by 10:00 UTC." \
  --retry 1800 \
  --password \
  --allow 203.0.113.7,198.51.100.0
```

| Option | |
| --- | --- |
| `--message "..."` | Shown on the page and as `error` in the JSON. Default: "We're making some improvements and will be back shortly." |
| `--retry <seconds>` | Sent as `Retry-After`. A whole number above 0 |
| `--password` | Asks for a password (hidden, typed twice). People who enter it on the page can use the site normally |
| `--password=<password>` | The same, with the password on the command line. Use this in scripts, where there is no terminal to ask in. It ends up in your shell history |
| `--allow <ip>` | Addresses that get through without a password. Repeat it, or separate addresses with commas |

Running `tylix off` while the site is already offline replaces the settings. A new password, or the same one again, signs out everyone who had entered the old one.

## Letting your team in

### With a password

```bash
npx tylix off --password
```

```
Password for visitors who may still get in: ••••••••
Type it again: ••••••••

✔ The site is offline (maintenance mode).
  ...
  Password:  set. Visitors who enter it on the page get in for 12 hours.
```

The page then shows a password field. The right password sets a cookie (`tylix_maintenance`) and sends the visitor back to the page they asked for. With the cookie they use the whole site, pages and API, as if it were online. A wrong password shows "That password isn't right." on the same page.

The details:

- The cookie is `HttpOnly` and `SameSite=Lax`, and `Secure` on `https`. It lasts 12 hours, or until the next `tylix off` or `tylix on`.
- The password is stored as a scrypt hash, like user passwords. The cookie holds a random token, not the password.
- Each address gets 10 attempts every 5 minutes. After that the answer is `429`.
- The form posts to `/_maintenance`. That path exists only while the site is offline with a password.

From a script or the API, post JSON to the same path and keep the cookie:

```bash
curl -c cookies.txt -H 'content-type: application/json' \
  -d '{"password":"…"}' https://example.com/_maintenance
# {"ok":true}

curl -b cookies.txt https://example.com/api/orders     # answers as usual
```

### By address

```bash
npx tylix off --allow 203.0.113.7 --allow 2001:db8::1
```

Requests from these addresses aren't blocked and need no password. Use it for an office or VPN address, or `127.0.0.1` for checks from the server itself.

The address is the one the app sees as the client. Behind nginx this only works with `TRUST_PROXY=true`, otherwise every request comes from nginx's own address ([Deployment](/docs/js/deployment#production-env)). `::ffff:203.0.113.7` and `203.0.113.7` are the same address.

## What keeps running

Maintenance mode is about web requests. These carry on as usual, so you can stop them yourself if your maintenance needs them stopped:

| Process | While offline |
| --- | --- |
| `queue:work` | Keeps running jobs |
| `schedule:work` | Keeps running scheduled tasks |
| `channels:work` | Browsers already connected stay connected and keep getting broadcasts. New pages can't load, so nobody new joins |
| `/health`, `/ready`, `/metrics` | Answered |

For a database migration that jobs could trip over, stop the workers first:

```bash
npx tylix off --message "Upgrading. Back in a few minutes." --retry 300
sudo systemctl stop my-app-queue my-app-schedule
npx tylix migrate
sudo systemctl start my-app-queue my-app-schedule
npx tylix on
```

## A release with maintenance mode

The release steps from [Deployment](/docs/js/deployment#releasing-a-new-version), with the site offline while the database changes:

```bash
cd /srv/my-app
git pull
npm ci
npm run build
npx tylix off --message "Updating. Back in a minute." --retry 120 --allow 127.0.0.1
npx tylix migrate
sudo systemctl restart my-app my-app-channels my-app-queue my-app-schedule
curl -fsS http://127.0.0.1:3000/ready       # passes: /ready is never blocked
curl -fsS http://127.0.0.1:3000/            # allowed address: the real home page
npx tylix on
```

Run `tylix off` and `tylix on` as the user the app runs as, or as a user who can write the app's `storage/` folder (`sudo -u www-data npx tylix off`). The servers only need to read the file.

## How it works

`tylix off` writes `storage/framework/maintenance.json` in the app folder, and `tylix on` deletes it. Every server process checks that file at most once a second.

```json title="storage/framework/maintenance.json"
{
  "since": "2026-12-03T09:30:00.000Z",
  "message": "Upgrading the database. Back by 10:00 UTC.",
  "retryAfter": 1800,
  "password": "scrypt$32768$8$3$…",
  "token": "b5b5…c2d301",
  "allow": ["203.0.113.7"]
}
```

- **The file is written all at once.** It is written to a temporary file, then renamed. A server never reads half a file.
- **If the file can't be read, the site stays offline.** A file that isn't valid JSON, or that you edited by hand and broke, still means offline, with the default message and no password. A mistake can't put the site back online.
- **It is per app folder, not per server.** With several servers, each with its own copy of the app, run `tylix off` on each, or put `storage/framework/` on shared storage. Servers that share one app folder, like `--workers` on one machine, go offline together.
- **`tylix dev` follows it too**, so you can try the page locally. A static export (`tylix export`) has no server and isn't affected.

### Detecting it in the frontend

API calls answer `503` with `maintenance: true`, so a page that is already open can tell maintenance apart from an ordinary error:

```ts
const res = await fetch("/api/orders");
if (res.status === 503) {
  const body = await res.json();
  if (body.maintenance) showBanner(body.error); // "Upgrading the database. Back by 10:00 UTC."
}
```

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `tylix off` says the folder "doesn't look like a Tylix app" | Run it in the app's folder, the one with `package.json` and `tylix.config` |
| `--password needs a value when there is no terminal to ask in` | In a script or CI step, give the password inline: `--password=<password>` |
| The site is still online a few seconds later | The server reads a different folder. Check `WorkingDirectory=` in the systemd unit matches where you ran the command |
| `EACCES` writing `storage/framework/maintenance.json` | Run the command as the app's user: `sudo -u www-data npx tylix off` |
| `--allow` has no effect behind nginx | Set `TRUST_PROXY=true`, so the app sees the visitor's address and not nginx's |
| The password works, but the next page asks again | The browser didn't keep the cookie: the site is on `https` but the app thinks it's `http` (`TRUST_PROXY`), or a proxy strips `Set-Cookie` |
| Visitors still see the maintenance page after `tylix on` | A CDN in front is ignoring `Cache-Control: no-store`. Purge it |
