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

`HasMany` in a loop is one query per row. For a list, load the relation once with `db.HasManyIn[Comment](ctx, d, "post_id", ids)` or `db.BelongsToIn[User](ctx, d, ids)`, and look rows up with `db.KeyOf(id)`:

```go
ids := make([]any, len(posts))
for i, p := range posts {
	ids[i] = p.ID
}
comments, err := db.HasManyIn[Comment](c.Context(), c.DB(), "post_id", ids)
first := comments[db.KeyOf(posts[0].ID)] // []Comment
```

Also: `FirstOrCreate`, `UpdateOrCreate`, `UpdateWhere`, `BelongsTo`, `HasMany`, `WithTrashed`, `Restore`, `ForceDelete`, and `db.Decode[T](row)`. Queries slower than `SLOW_QUERY_MS` (200 ms) are logged. Migrations stay in `database/migrations`: `npx tylix make:migration` and `npx tylix migrate`, as for Node.

### Read replicas

With `DATABASE_REPLICA_HOSTS=db2,db3:5433` in `.env`, `Replica()` reads from one of them:

```go
rows, err := c.DB().Replica().Table("posts").OrderBy("created_at", db.Desc).Get(c.Context())
```

See [Read replicas](/docs/js/database#read-replicas) for what happens when one is down.

### Prepared statements

A query that a connection sees twice is prepared, on PostgreSQL, CockroachDB, MySQL and MariaDB. A join took 0.26 ms instead of 1.2 ms. There is nothing to turn on. Behind a pooler that can't keep prepared statements, such as PgBouncer before 1.21, it turns itself off with a warning. `DATABASE_PREPARE=false` turns it off yourself.
