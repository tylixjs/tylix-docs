```bash
# Every @tylix package shares one version
npm install @tylix/cli@^2.5.0 @tylix/core@^2.5.0 @tylix/compiler@^2.5.0 \
  @tylix/orm@^2.5.0 @tylix/auth@^2.5.0 @tylix/shared@^2.5.0

# A Go app: the module follows main
cd server && go get go.tylix.dev@main

# A Rust app: the crate follows main
cd server && cargo update -p tylix

npx tylix doctor   # checks Node, the build and SSR workers
```
