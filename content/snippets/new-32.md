```ts
export default defineConfig({
  ssr: true,          // pages that are the same for everybody
                      // are now rendered at build time
  router: {
    rules: [
      // rendered once, answered for 30 s, then for 5 min more
      // while the next one is rendered
      { path: "/posts/**", cache: { server: "30s", stale: "5m" } },
    ],
  },
  server: {
    csp: { mode: "enforce" },  // inline scripts are blocked
  },
})
```
