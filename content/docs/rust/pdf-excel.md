---
title: PDF & Excel
description: Invoices, reports and spreadsheets from Rust.
---

## PDF and Excel

```rust title="server/src/pdfs/invoice.rs"
use tylix::documents::{Format, Pdf, column, table};

pub fn invoice(items: &[InvoiceItem]) -> Pdf {
    Pdf::new()
        .title("Invoice")
        .page_numbers()
        .h1("Invoice")
        .table(
            table(items)
                .col("Item", "name")
                .add(column("Price", "price").format(Format::Currency).align("right"))
                .zebra(),
        )
}
```

```rust
async fn download(ctx: Ctx) -> Result<Response, Error> {
    let items = /* ... */;
    ctx.download(&invoice(&items), "invoice.pdf").await
}

let book = Workbook::new().sheet(sheet("Orders").col("Order", "id").rows(&rows));
ctx.download(&book, "orders.xlsx").await
```

A sheet can have comments and protection: `.comment("B2", "Checked by Ada")` and `.protect("secret", &["sort"])`. Add `"locked": false` to the columns people may edit.

Mixed content goes in `items![...]`: `stack(items![h2("Acme"), "1 Main Street", qr(url, 72.0)])`. Anything without a method of its own is set with `.set(key, value)`, using the key the JavaScript description has.

The builders make the same description `@tylix/pdf` and `@tylix/excel` render in Node, so a document comes out the same from every backend. Rendering runs in a Node worker the binary starts on the first document and keeps (two at most, stopped after five idle minutes), so production needs Node next to the binary. `ctx.download_with(&doc, name, DownloadOptions { inline: true, ..Default::default() })` shows it in the browser instead, `ctx.attachment(&doc, name)` makes a mail attachment, and `ctx.documents().read_xlsx(&bytes, None)` reads a workbook back into rows. See [PDF documents](/docs/js/pdf) and [Excel & CSV](/docs/js/excel) for what a document can hold.
