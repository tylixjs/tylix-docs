---
title: Database
description: Queries, models and migrations from Go.
---

## Database

The database is `DATABASE_DRIVER` and friends from `.env`, as Node reads them. Values come back the way Node's drivers give them: dates as ISO text, JSON parsed.

```go
type Post struct {
	tylix.Model `table:"posts" fillable:"title,body,user_id" softDeletes:"true"`
	ID          int64   `json:"id"`
	Title       string  `json:"title"`
	UserID      int64   `json:"user_id"`
	Published   db.Bool `json:"published"` // 0/1 on SQLite and MySQL, true/false everywhere
	DeletedAt   *string `json:"deleted_at"`
}

page, err := tylix.Query[Post](c).Where("user_id", id).Latest().Paginate(c.Context(), 1, 20)
post, err := tylix.Create[Post](c, tylix.Map{"title": "Hi", "user_id": id})
post, err = tylix.Update[Post](c, post.ID, tylix.Map{"title": "Hello"})
_, err = tylix.Destroy[Post](c, post.ID)

rows, err := c.DB().Table("posts").Where("status", "draft").OrderBy("created_at", db.Desc).Get(c.Context())
rows, err = c.DB().All(c.Context(), "SELECT * FROM posts WHERE title LIKE ?", "%go%")

err = c.Transaction(func(c *tylix.Ctx) error { // rolled back on an error or a panic
	_, err := tylix.Create[Post](c, tylix.Map{"title": "Inside"})
	return err
})
```

Also: `FirstOrCreate`, `UpdateOrCreate`, `UpdateWhere`, `BelongsTo`, `HasMany`, `WithTrashed`, `Restore`, `ForceDelete`, and `db.Decode[T](row)`. Queries slower than `SLOW_QUERY_MS` (200 ms) are logged. Migrations stay in `database/migrations`: `npx tylix make:migration` and `npx tylix migrate`, as for Node.
