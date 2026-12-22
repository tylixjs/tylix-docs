```js
tylix> show(Post.where("status", "published"))
id  title           views  created_at
──  ──────────────  ─────  ────────────────
12  Hello, Tylix      418  2026-12-19 09:12
11  Passkeys         1204  2026-12-17 16:40

tylix> const ann = await User.where("email", "ann@example.com").first()
tylix> request("DELETE", "/api/posts/12", { as: ann })
{ status: 403, data: { error: "You don't have permission to delete this post." } }

tylix> failedJobs()          // what went wrong, and why
tylix> retryJob(31)          // back on the queue
```
