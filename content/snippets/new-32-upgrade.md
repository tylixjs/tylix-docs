```bash
npm install @tylix/cli@^3.2 @tylix/core@^3.2 @tylix/compiler@^3.2 \
  @tylix/orm@^3.2 @tylix/auth@^3.2 @tylix/shared@^3.2

npx tylix make:auth && npx tylix migrate  # apps with sign-in
npx tylix build                           # pages for the stricter policy

# Rust and Go apps follow main
cd server && cargo update                 # or: go get go.tylix.dev@main
```
