```js
// npx tylix tinker --file scripts/fix-orders.js
const stuck = await Order
  .where("status", "processing")
  .where("updated_at", "<", "2026-12-01")
  .get()

await transaction(async () => {
  for (const order of stuck) {
    await Order.update(order.id, { status: "failed" })
  }
})

await exportRows(stuck, "exports/stuck-orders.csv")
return `${stuck.length} orders fixed`
```
