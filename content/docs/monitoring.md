---
title: Monitoring & tracing
description: Prometheus metrics and OpenTelemetry traces on Node, Rust and Go. See which routes are slow, what a request waited for, and count what matters to you.
---

Metrics say that something is slow. A trace says why. Both are built in, with the same names on every backend.

> [!NOTE]
> Tracing is new in 3.3, and so are the metrics of requests, statements and jobs on Rust and Go.

## Metrics

```dotenv title=".env"
METRICS=true
METRICS_TOKEN=a-long-random-text
```

`/metrics` then answers in the Prometheus format, to requests with `Authorization: Bearer <METRICS_TOKEN>`. Without a token, only the server itself can read it.

| Metric | |
| --- | --- |
| `http_requests_total` | Requests by method, route and status |
| `http_request_duration_seconds` | How long they took, by method and route |
| `http_requests_in_flight` | Requests being answered now |
| `http_requests_shed` | Requests refused [under too much load](/docs/performance#under-too-much-load) |
| `db_query_duration_seconds` | How long statements took |
| `db_pool_connections`, `db_pool_max` | Open database connections, and the most there can be |
| `tylix_jobs_pending` | Jobs waiting for a worker |
| `process_resident_memory_bytes`, `process_uptime_seconds` | Memory and uptime |

Good first alerts are `db_pool_connections` close to `db_pool_max`, and a `tylix_jobs_pending` that keeps growing. Server rendering on Rust and Go adds [its own](/docs/frontends#health-and-metrics).

### Your own

```ts
import { metrics } from "@tylix/core";

const sent = metrics.counter("invoices_sent_total", "Invoices sent", ["plan"]);
sent.inc({ plan: "pro" });
```

```rust
use tylix::core::metrics;

metrics::counter("invoices_sent_total", "Invoices sent", &["plan"]).inc(&["pro"]);
```

```go
import "go.tylix.dev/metrics"

var sent = metrics.NewCounter("invoices_sent_total", "Invoices sent", "plan")

sent.Inc("pro")
```

There are gauges and histograms too. Label with a few fixed values, such as a plan. A user's id would make one series per user.

## Traces

```dotenv title=".env"
OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318
OTEL_SERVICE_NAME=acme-api
```

Each request is then sent as one trace to your collector: Jaeger, Tempo, Honeycomb, Datadog or anything else that speaks OpenTelemetry over HTTP. It shows the server render, every database statement and the jobs the request queued, and how long each took.

- Statements are sent **without their values**, so no personal data leaves with them.
- A caller's `traceparent` header is continued, so a trace can start in another service.
- Without the endpoint nothing is recorded.

| Setting | |
| --- | --- |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | Where traces go |
| `OTEL_SERVICE_NAME` | The app's name in them. Default: `APP_NAME` |
| `OTEL_EXPORTER_OTLP_HEADERS` | Headers for the collector, such as an API key: `x-api-key=abc` |
| `OTEL_TRACES_SAMPLER_ARG` | Which part of the requests, from `0` to `1`. Default `1`. `0.1` is every tenth |
| `OTEL_SDK_DISABLED` | `true` turns it off |

To try it on your computer, start Jaeger, set the endpoint above and open `http://localhost:16686`:

```bash
docker run --rm -p 16686:16686 -p 4318:4318 jaegertracing/jaeger
```

### Time your own work

```ts
import { trace } from "@tylix/core";

const rates = await trace("fetch rates", () => fetchRates());
```

```rust
let rates = tylix::trace::span("fetch rates", fetch_rates()).await;
```

```go
import "go.tylix.dev/trace"

ctx, span := trace.Start(c.Context(), "fetch rates", "currency", "EUR")
defer span.End()
```

### Jobs in an app made before 3.3

A job belongs to the trace of the request that queued it. An app made before 3.3 needs a column for that:

```bash
npx tylix make:queue-tracing && npx tylix migrate
```

## Slow requests and statements

You get these without any setup: a request slower than `SLOW_REQUEST_MS` (1 second) and a statement slower than `SLOW_QUERY_MS` (200 ms) are warnings in the [log](/docs/js/logging), on every backend.
