```ts
export default defineConfig({
  backend: "go",              // or "rust"; leave it out for Node
  frontend: {
    driver: "react",          // "vue", "svelte", "angular"
    ssr: true,                // pages arrive with their markup and data
    protected: ["/dashboard/**"],
  },
})
```
