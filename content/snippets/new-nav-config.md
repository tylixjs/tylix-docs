```ts
export default defineConfig({
  // 3.0: client navigation runs on the Tylix router
  navigation: { mode: "client", viewTransitions: true },

  // the 2.x engine, kept through 3.x:
  // navigation: { mode: "client", engine: "classic" },
})
```
