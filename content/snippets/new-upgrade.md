```bash
# Every @tylix package shares one version
npm install @tylix/cli@^3 @tylix/core@^3 @tylix/compiler@^3 \
  @tylix/orm@^3 @tylix/auth@^3 @tylix/shared@^3

npx tylix router:compat           # the pages that behave differently now
npx tylix routes:check --compare  # the old and new matcher must agree
npx tylix build                   # 2.x page bundles are rebuilt

# Go and Rust apps follow main
cd server && go get go.tylix.dev@main     # or: cargo update -p tylix
```
