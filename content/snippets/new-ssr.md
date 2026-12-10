```dotenv
# Server rendering on Rust and Go (all optional)

# Node render workers (default: half the CPUs)
TYLIX_RENDER_WORKERS=4

# Slower renders go out client-rendered
TYLIX_RENDER_TIMEOUT_MS=2000

# Recycle a worker after this many renders...
TYLIX_RENDER_MAX_RENDERS=10000

# ...or when it grows past this (off by default)
TYLIX_RENDER_MAX_RSS=512M

# Node for the workers, if not on the PATH
TYLIX_NODE=/usr/bin/node
```
