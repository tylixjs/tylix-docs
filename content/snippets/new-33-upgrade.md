```bash
npm install @tylix/cli@^3.3.2 @tylix/core@^3.3.2 @tylix/compiler@^3.3.2 \
  @tylix/orm@^3.3.2 @tylix/auth@^3.3.2 @tylix/shared@^3.3.2

npx tylix check                           # unclosed blocks, misspelt fields
npx tylix make:auth && npx tylix migrate  # two-factor sign-in
npx tylix build

# Rust: tag = "v3.3.2" in server/Cargo.toml, then
cd server && cargo update                 # Go: go get go.tylix.dev@main
```
