```go
package routes

import "go.tylix.dev/tylix"

func All(r *tylix.Router) {
	tylix.Get(r, "/api/hello", hello)
}

type Hello struct {
	Message string `json:"message"`
}

// Hello becomes a TypeScript type in the typed client.
func hello(c *tylix.Ctx) (Hello, error) {
	return Hello{Message: "Hello from Go"}, nil
}
```
