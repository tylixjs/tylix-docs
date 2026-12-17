```bash
app/pages/
  _layout.tyx              # the site: header and footer
  _marketing/              # a route group: not in the URL
    Pricing.tyx            # /pricing
  dashboard/
    _layout.tyx            # meta nested true: inside the site layout
    _loading.tyx           # shown while dashboard pages load
    Index.tyx              # /dashboard
    projects/[id].tyx      # /dashboard/projects/:id
```
