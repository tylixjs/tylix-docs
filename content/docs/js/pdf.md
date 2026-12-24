---
title: PDF documents
description: Invoices, reports and certificates from plain objects, with tables that span pages, charts, QR codes, Unicode fonts and HTML. In any JavaScript runtime.
---

`@tylix/pdf` builds PDFs from plain JavaScript objects. You describe the content; it lays out the pages, wraps text, breaks tables across pages and numbers them. It runs in Node, Deno, Bun, edge runtimes and the browser, with no dependencies.

```bash
npm install @tylix/pdf
npx tylix make:pdf Invoice   # app/pdfs/InvoicePdf.js
```

## A first document

```js title="app/pdfs/InvoicePdf.js"
import { createPdf } from "@tylix/pdf";

export function invoicePdf(invoice) {
  return createPdf({
    title: `Invoice #${invoice.number}`,
    pageNumbers: true,
    content: [
      { h1: `Invoice #${invoice.number}` },
      { text: ["Billed to ", { text: invoice.customer.name, bold: true }] },
      {
        table: {
          columns: [
            { header: "Item", key: "name", width: "*" },
            { header: "Qty", key: "qty" },
            { header: "Price", key: "price", format: "currency" },
          ],
          rows: invoice.items,
          zebra: true,
        },
      },
      { qr: `https://acme.dev/pay/${invoice.id}`, size: 72, align: "right" },
    ],
  });
}
```

## Sending it

```js title="app/routes/web.ts"
router.get("/api/invoices/:id/pdf", async (req, res) => {
  const invoice = await Invoice.find(req.params.id);
  await res.download(invoicePdf(invoice), `invoice-${invoice.number}.pdf`);
});
```

| Method | |
| --- | --- |
| `toBuffer()` | `Buffer` in Node, `Uint8Array` elsewhere |
| `save(path)` | Node, Deno, Bun |
| `send(res, name)` | Node, Express and Tylix responses |
| `toResponse(name)` | a fetch `Response`: Hono, Next.js routes, Workers |
| `toBlob()`, `download(name)`, `open()` | the browser |
| `toDataUrl()` | anywhere |

`send`, `toResponse` and `download` set `Content-Type` and a `Content-Disposition` that keeps non-ASCII names intact. Pass `{ inline: true }` to show the PDF instead of downloading it.

A PDF can also be a mail attachment: `{ filename: "invoice.pdf", content: invoicePdf(invoice) }`. In the browser, `.tyx` pages import the package from `/_tylix/pdf/index.js`.

## Content

`content` is a list of nodes. A string is a paragraph and an array is a stack.

```js
"A plain paragraph."
{ h1: "Title" }                                   // h1 to h6
{ text: ["Mixed ", { text: "bold", bold: true }, " and ", { text: "a link", link: "https://tylix.dev" }] }
{ text: "Justified…", align: "justify", style: "muted" }
{ ul: ["One", "Two", ["Three", { ul: ["Nested"] }]] }
{ ol: ["First", "Second"], type: "lower-alpha" }
{ columns: [{ image: "logo", width: 60 }, { text: "INVOICE", align: "right" }], gap: 16 }
{ box: ["A callout"], padding: 12, background: "#eff6ff", radius: 6 }
{ hr: true }  { spacer: 24 }  { pageBreak: true }
{ toc: true }                                     // a clickable table of contents
```

Every node takes `margin`, `padding`, `background`, `border`, `radius`, `width`, `id`, `pageBreak`, `unbreakable` and `keepWithNext`. `absolute: [x, y]` puts a node at a fixed spot, for stamps and signatures.

## Tables

```js
{
  table: {
    columns: [
      { header: "#", key: "id", width: 40 },
      { header: "Customer", key: "customer.name", width: "*" },
      { header: "Date", key: "date", format: "date" },
      { header: "Total", key: "total", format: "currency", footer: (rows) => sum(rows, "total") },
      { header: "Status", value: (row) => ({ text: row.status, color: row.paid ? "#16a34a" : "#dc2626" }) },
    ],
    rows: orders,
    borders: "horizontal",     // grid, outer, none
    emptyText: "No orders yet",
  },
}
```

- **Widths:** points, `"25%"`, `"*"` or `"2*"` to share what's left, or `"auto"` (the default).
- **Formats:** `currency`, `number`, `integer`, `decimal`, `percent`, `date`, `datetime`, `time`, or a function. They follow the document's `locale`, `currency` and `timeZone`, and number columns are right-aligned.
- **Page breaks:** the header repeats on every page and tall rows split. `dontBreakRows: true` keeps each row on one page.

## Images, SVG, charts and codes

```js
{ image: "./logo.png", width: 120 }        // path, URL, data: URL or bytes
{ svg: "<svg viewBox='0 0 24 24'>…</svg>", width: 24 }
{ chart: "line", data: series, height: 220 } // any @tylix/charts type
{ qr: "https://tylix.dev", size: 96 }
{ barcode: "400638133393", type: "ean13" }   // code128, ean13, upca, ean8, code39
{ html: "<h2>Terms</h2><p>Payment is due in <b>30 days</b>.</p>" }
```

## Pages, headers and fonts

```js
createPdf({
  size: "A4",                     // A0–A6, B4, B5, Letter, Legal, Tabloid or [w, h]
  margins: [56, 48],              // points, or "2cm", "0.75in"
  header: (page) => (page.page > 1 ? { text: "Acme Report", align: "right" } : null),
  footer: { text: "Page {page} of {pages}", align: "center" },
  watermark: "DRAFT",
  fonts: { Inter: { normal: "./fonts/Inter-Regular.ttf", bold: "./fonts/Inter-Bold.ttf" } },
  fallbackFonts: ["NotoSansJP"],
  defaultStyle: { font: "Inter", size: 11 },
});
```

Helvetica, Times and Courier need no files but only cover Western European text. TrueType fonts are subset to the glyphs you use, so a large CJK font adds only a few kilobytes.

## Arabic, Hebrew, Indic and Thai text

Give the document a font that has the script. A paragraph runs in the direction of its first letter, so Arabic starts at the right without any option:

```js
createPdf({
  fonts: { Naskh: "./fonts/NotoNaskhArabic-Regular.ttf" },
  fallbackFonts: ["Naskh"],
  direction: "rtl", // tables, columns and lists from right to left too
  content: ["فاتورة رقم 1024", { table: { columns, rows } }],
});
```

Arabic, Hebrew, Thai, Lao and nine Indian scripts are shaped. Sinhala, Khmer, Myanmar and Tibetan aren't yet. `direction` is `"auto"` (the default), `"rtl"` or `"ltr"`, for the document or any block; in `html`, use `dir="rtl"`.

## Other PDFs in yours

```js
createPdf({ content, append: "terms.pdf" });
createPdf({ content, prepend: "cover.pdf", append: { pdf: scan, pages: "1-3,5" } });

const bytes = await mergePdfs(["a.pdf", { pdf: b, pages: 2 }], { title: "All" });
```

Pages keep their look and their web links. Bookmarks, forms and scripts aren't copied, and encrypted files are refused. `{pages}` counts the document's own pages only.

## Passwords

```js
createPdf({ content, encrypt: { password: "secret" } });   // asked for when it opens
createPdf({ content, encrypt: { allow: ["print"] } });     // opens for anybody; no copying or editing
```

The file is encrypted with AES-256. PDF viewers are what enforces `allow`, so use a password to keep the contents private.

## Files and URLs

An image or font URL can come from a user, for example an `<img>` in `html`. On a server:

- only public addresses load, checked again after every redirect. `localhost`, your internal network and cloud metadata are refused;
- a download is at most 20 MB and takes at most 15 seconds;
- `<img>` in `html` doesn't read files on the server, unless you set `htmlFiles: true`;
- images over 50 million pixels are refused (`maxImagePixels`);
- an SVG, or a PDF whose pages you copy, is refused when it would take far more work than its size explains (since 3.3.1).

The work still grows with the input. Limit the size of what users send, and make long documents in a [job](/docs/js/background-jobs).

```js
createPdf({ remote: { hosts: ["cdn.example.com", "*.acme.dev"] }, content }); // only these hosts
createPdf({ remote: false, content });                                        // no URLs
createPdf({ remote: { allowPrivate: true }, content });                       // an internal network you trust
```

> [!NOTE]
> The package doesn't fill in forms or edit the text of an existing PDF.
