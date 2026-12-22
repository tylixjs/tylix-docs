```text
$ npx tylix tinker --production --write
This is the production database (shop).
Type the app's name (shop) to continue: shop

tylix> Post.where("status", "spam").delete()
About to DELETE 318 rows
  Model:       Post (posts)
  Condition:   where status = 'spam'
  Environment: production (shop)
Continue? [y/N]
```
