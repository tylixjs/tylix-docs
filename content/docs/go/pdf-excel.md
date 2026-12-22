---
title: PDF & Excel
description: Invoices, reports and spreadsheets from Go.
---

## PDF and Excel

```go title="server/pdfs/invoice.go"
func Invoice(items []Item) *documents.PDF {
	return documents.NewPDF().Title("Invoice").PageNumbers().
		H1("Invoice").
		Table(documents.Table(items).
			Col("Item", "name").
			ColFmt("Price", "price", documents.Currency).
			Zebra())
}
```

```go
return c.Download(pdfs.Invoice(items), "invoice.pdf")   // or DownloadOptions{Inline: true}

book := documents.NewWorkbook().Sheet(documents.NewSheet("Orders").Col("Order", "id").Rows(rows))
return c.Download(book, "orders.xlsx")
```

A sheet can have comments and protection: `.Comment("B2", "Checked by Ada")` and `.Protect("secret", "sort")`.

The builders make the same description `@tylix/pdf` and `@tylix/excel` render in Node, so a document comes out the same from every backend. Rendering runs in a Node worker the binary starts on the first document and keeps (two at most, stopped after five idle minutes), so production needs Node next to the binary. `c.Documents().ReadXLSX(ctx, data, "")` reads a workbook back into rows. See [PDF documents](/docs/js/pdf) and [Excel & CSV](/docs/js/excel) for what a document can hold.
