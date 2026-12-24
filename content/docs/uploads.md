---
title: File uploads
description: Routes that take files, on Node, Rust and Go. Size and type limits, storage on disk or in an S3 bucket, and what the browser gets back when a file is refused.
---

A route says which files it takes. Tylix checks them, writes them to disk as they arrive and gives them to your handler.

> [!NOTE]
> New in 3.3. The starters use it for the cover image of a post.

## A route that takes a file

Node:

```ts title="app/routes/web.ts"
import { upload, type Router } from "@tylix/core";

const covers = upload({ maxBytes: "2mb", maxFiles: 1, types: ["image/png", "image/jpeg"] });

export async function protectedRoutes(router: Router) {
  router.post("/api/covers", covers, async (req, res) => {
    const cover = req.file("cover"); // null when there is none
    if (!cover) {
      res.status(422);
      return res.json({ errors: { cover: ["Choose an image."] } });
    }
    const { url } = await cover.store("covers");
    res.status(201);
    return res.json({ url });
  });
}
```

Rust:

```rust title="server/src/routes/covers.rs"
r.post("/api/covers", store).auth().upload(
    UploadRules::new().max_bytes(2 << 20).max_files(1).types(["image/png", "image/jpeg"]),
);

async fn store(ctx: Ctx, upload: Upload) -> Result<(StatusCode, Json<Uploaded>), Error> {
    let cover = upload
        .file("cover")
        .ok_or_else(|| Error::validation([("cover", "Choose an image.")]))?;
    let stored = cover.store(&ctx, "covers").await?;
    Ok((StatusCode::CREATED, Json(Uploaded { url: stored.url })))
}
```

Go:

```go title="server/routes/covers.go"
tylix.Post(r, "/api/covers", storeCover).Auth().Upload(tylix.UploadRules{
	MaxBytes: 2 << 20,
	MaxFiles: 1,
	Types:    []string{"image/png", "image/jpeg"},
})

func storeCover(c *tylix.Ctx) (Uploaded, error) {
	cover := c.File("cover") // nil when there is none
	if cover == nil {
		return Uploaded{}, tylix.Invalid("cover", "Choose an image.")
	}
	stored, err := cover.Store("covers")
	if err != nil {
		return Uploaded{}, err
	}
	c.Status(201)
	return Uploaded{URL: stored.URL}, nil
}
```

| Rule | Default | |
| --- | --- | --- |
| `maxBytes` | 10 MB | Per file. On Node also as text, such as `"2mb"` |
| `maxFiles` | 10 | Per request |
| `types` | any | `"image/png"`, or `"image/*"` for a whole family |

The text fields of the form are the body (`req.body` on Node), always as strings.

> [!IMPORTANT]
> Put `upload()` after sign-in and permission checks. Then nobody can fill your disk without an account: a refused request's body is never read. In `protectedRoutes` the sign-in check already comes first. On Node the app doesn't start when a check comes after `upload()`.

## Sending it from the browser

Send a `FormData`, without setting a content type:

```ts
const form = new FormData();
form.append("cover", input.files[0]);

const result = await api.post("/api/covers", form); // from @tylix/client
```

The [typed API client](/docs/js/typed-api-client) knows these routes too: their body is `FormData`.

## The file

| | |
| --- | --- |
| `field` | The form field it came in |
| `name` | What the visitor called it. Show it, but never use it as a path |
| `type` | What it is, from its first bytes |
| `size`, `sha256` | Its size in bytes, and its hash |
| `path` | Where it is until the request is done. Then it is deleted, unless you stored it |

A web page renamed to `cover.png` has the type `text/html`, so a route that takes images refuses it.

> [!WARNING]
> `image/*` includes SVG, and an SVG can contain scripts. List the types you want for images that other people see.

## When a file is refused

| Status | When |
| --- | --- |
| `422` | Too large, too many, or a type you don't take: `{ "errors": { "cover": ["The file must be 2 MB or smaller."] } }` |
| `413` | The whole request is larger than all its files may be together |
| `408` | It arrives too slowly. Each megabyte has `BODY_TIMEOUT_MS` (60 seconds) |
| `400` | The body isn't valid form data |

A `422` has the shape of every other [validation error](/docs/js/validation), so the message shows on the field.

## Where files go

`store("covers")` saves the file under a random name and gives `{ key, url, size, type }`. Keep the `url` to show it, and the `key` to delete it later.

By default files are in `public/uploads`. For an S3 bucket, also at Cloudflare R2, MinIO or DigitalOcean Spaces:

```dotenv title=".env"
STORAGE_DRIVER=s3
S3_BUCKET=acme-uploads
S3_REGION=eu-west-1
S3_ACCESS_KEY_ID=
S3_SECRET_ACCESS_KEY=
# R2, MinIO, Spaces, ...
S3_ENDPOINT=
# where the files are served, if not from the bucket's own address
STORAGE_URL=https://cdn.example.com
```

| Setting | Default | |
| --- | --- | --- |
| `STORAGE_DRIVER` | `local` | `local` or `s3` |
| `STORAGE_PATH` | `public/uploads` | `local`: the folder |
| `STORAGE_URL` | `/uploads`, or the bucket's address | What a file's `url` starts with |
| `S3_REGION` | `us-east-1` | `AWS_REGION` works too |
| `S3_PATH_STYLE` | `true` with `S3_ENDPOINT` | The bucket's name in the path instead of the host |
| `S3_SESSION_TOKEN` | | For temporary keys. The `AWS_*` names work for all three keys |

HTML, SVG and files of an unknown type are saved as `.bin`, so a stored file can't open as a page of your site.

> [!TIP]
> With several servers use `s3`: a file in `public/uploads` is only on the server that took it. When you deploy to a new folder each time, keep `public/uploads` outside it.

## Private files and your own

```ts
import { storage } from "@tylix/core";

await storage.put("reports/2026-12.pdf", bytes);
storage.signedUrl("reports/2026-12.pdf", 600); // S3: a link that works for 10 minutes
await storage.delete("covers/3f9c….png");
```

In Rust the storage is `ctx.storage()?`, in Go `c.Storage()`.

On `local`, everybody who has the address can open a file, and `signedUrl()` gives the plain address. For private files use a private bucket, or a `STORAGE_PATH` outside `public/` and a route that checks who asks.

## Apps made before 3.3

They keep working: the starter sent its images as base64 text in JSON, up to `MAX_BODY_BYTES`. To move one over, add `upload()` to the route, send `FormData`, and lower `MAX_BODY_BYTES` to `1048576`.
