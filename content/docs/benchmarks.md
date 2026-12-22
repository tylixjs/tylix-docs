---
title: Benchmarks
description: Tylix on Node, Rust and Go against Laravel on PHP, Go and Rust, and AdonisJS. How it was measured, and where Tylix doesn't win.
---

Seven servers, each on one CPU core, answering a small JSON route and serving files from `public/`. Measured on 2026-12-22 with Tylix 3.2 on a 2-core laptop (Intel i7-7600U).

## Requests per second

Higher is better. The fastest in each column is in bold.

| | JSON | CSS | CSS, compressed | CSS, repeat visit | Photo | Video part |
| --- | --- | --- | --- | --- | --- | --- |
| Tylix Rust | **38,605** | **24,019** | **28,755** | **29,510** | 7,210 | 1,895 |
| Tylix Go | 22,792 | 15,473 | 17,429 | 19,700 | 6,304 | 1,848 |
| Tylix Node | 11,411 | 8,944 | 8,618 | 10,032 | 4,196 | 1,131 |
| Laravel Rust | 32,476 | 7,823 | 7,931 | 11,317 | 2,181 | 1,172 |
| Laravel Go | 18,456 | 9,963 | 9,927 | 13,890 | 3,341 | 1,848 |
| Laravel PHP | 363 | 12,918 | 1,408 | 14,443 | **7,480** | **5,000** |
| AdonisJS | 4,989 | 3,068 | 3,072 | 5,082 | 1,115 | 610 |

- **JSON**: a route that answers a small JSON object.
- **CSS**: a 32 KB stylesheet, asked for uncompressed.
- **CSS, compressed**: the same file, asked for the way a browser does.
- **CSS, repeat visit**: the browser has the file already and gets a `304`.
- **Photo**: a 512 KB image.
- **Video part**: 1 MB of a video, with a `Range` request.

What the numbers say:

- **In the same language**, Tylix answers the JSON route 1.2 times as fast as Laravel in Rust and in Go, and 2.3 times as fast as AdonisJS on Node.
- **Files are where the difference is.** Tylix compresses a text file once and keeps the copy: a browser gets 2.7 KB instead of 32 KB. Laravel Go, Laravel Rust and AdonisJS send all of it, unless a proxy in front compresses it.
- **Big files go to Apache**, which serves Laravel PHP's `public/` folder. It sends parts of a video 2.6 times as fast as Tylix Rust. Put large media on a CDN, whatever the framework.
- **Tylix Node isn't the fastest at plain files.** Apache and Laravel Go send the uncompressed stylesheet faster, and Apache and both compiled Laravels answer repeat visits faster. For many visitors, use [more workers](/docs/performance#more-processes-and-servers), or Tylix Rust or Go.

## Response time and memory

The slowest 1 in 100 answers of the JSON route with 50 connections open (p99), and the memory each server used after the runs. Lower is better.

| | p99 | Memory |
| --- | --- | --- |
| Tylix Rust | 2.1 ms | 51 MB |
| Laravel Rust | 2.2 ms | 109 MB |
| Tylix Go | 5.5 ms | 26 MB |
| Laravel Go | 6.1 ms | 31 MB |
| Tylix Node | 9.6 ms | 227 MB |
| AdonisJS | 19.0 ms | 215 MB |
| Laravel PHP | 156.4 ms | 527 MB |

## How it was measured

- Each server had one CPU core to itself, and the load came from the other: 50 HTTP/1.1 connections, 10 seconds per test, 3 rounds. The tables show the middle round.
- Every server ran in production mode without access logs, set up as its own documentation says.
- **Laravel PHP** is Laravel 13 on PHP 8.4, with Apache and PHP-FPM. Laravel Octane isn't included; it would make the JSON route much faster.
- **Laravel Go and Laravel Rust** are version 0.4.0. Both are betas, so expect their numbers to change.
- **AdonisJS** is version 6.21 on Node 22. Version 7 needs Node 24.

> [!NOTE]
> No test uses a database or renders a page. In a real app those usually take longer than anything here, so don't pick a framework from this table alone. Compare servers with each other, not with numbers from another machine.

## Run it yourself

In a clone of the [Tylix repository](https://github.com/tylixjs/tylix):

```bash
node bench/frameworks/setup.mjs
node bench/frameworks/run.mjs
```

`setup.mjs` needs PHP with Composer, Apache, Rust and Go. The full run takes about 26 minutes. Every round, the versions and the method in detail are in `bench/frameworks/README.md`.
