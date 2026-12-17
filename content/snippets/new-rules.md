```ts
export default defineConfig({
  router: {
    redirects: [{ from: "/blog/:slug", to: "posts.$slug", status: 301 }],
    rules: [
      { path: "/api/uploads", methods: ["POST"], bodyLimit: "20mb", rateLimit: "10/m" },
      { path: "/docs/**", cache: "public, max-age=300" },
    ],
  },
  sitemap: true,                                   // sitemap.xml and robots.txt
  i18n: { locales: ["en", "fr"], prefix: true },   // /about and /fr/about
})
```
