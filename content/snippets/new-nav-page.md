```tyx
page EditPost

state
  post: {}
  dirty: false

onMount {
  // links, navigateTo and Back wait while there are unsaved changes
  return router.block(() => this.dirty && !confirm("Leave without saving?"))
}

action
  async save() {
    await putApi("posts/" + this.post.id, this.post)
    this.dirty = false
    const { status } = await navigateTo({ to: "posts.$id", params: { id: this.post.id } })
    // "completed", "redirected", "blocked", "superseded", …
  }
```
