```ts
import { upload } from "@tylix/core";

// app/routes/web.ts, for signed-in visitors
router.post(
  "/api/covers",
  upload({ maxBytes: "2mb", types: ["image/png", "image/jpeg"] }),
  async (req, res) => {
    // the type comes from the file's bytes, not from its name
    const cover = req.file("cover");
    if (!cover) return res.json({ url: null });

    // public/uploads, or an S3 bucket
    const { url } = await cover.store("covers");
    return res.json({ url });
  },
);
```
