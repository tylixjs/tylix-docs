```bash
npm install @tylix/cli@^3.3.1 @tylix/core@^3.3.1 @tylix/compiler@^3.3.1 \
  @tylix/orm@^3.3.1 @tylix/auth@^3.3.1 @tylix/shared@^3.3.1

npx tylix check                           # unclosed blocks, misspelt fields
npx tylix make:auth && npx tylix migrate  # two-factor sign-in
npx tylix build

# Rust: tag = "v3.3.1" in server/Cargo.toml, then
cd server && cargo update                 # Go: go get go.tylix.dev@main
```
