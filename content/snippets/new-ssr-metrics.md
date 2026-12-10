```text
# METRICS=true: loopback, or METRICS_TOKEN as a bearer token

tylix_ssr_renders_total{result="ok"}
tylix_ssr_renders_total{result="fallback"}
tylix_ssr_renders_total{result="redirect"}
tylix_ssr_render_duration_seconds
tylix_ssr_workers_ready
tylix_ssr_workers_replaced_total{reason="max_renders"}
tylix_ssr_workers_replaced_total{reason="max_rss"}
tylix_ssr_workers_replaced_total{reason="unresponsive"}

# GET /ready while no worker is up: 200, "status": "degraded"
```
