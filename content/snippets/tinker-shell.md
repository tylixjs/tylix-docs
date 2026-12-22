```bash
# A number for a shell script
POSTS=$(npx tylix tinker -e 'Post.count()')

# JSON for another tool
npx tylix tinker -e 'JSON.stringify(await Post.latest().limit(5).get())' | jq '.[].title'

# Stop a deploy when something is missing
npx tylix tinker -e 'if (await User.count() === 0) throw new Error("no users")'

# Production, where it can only read
npx tylix tinker --production -e 'User.count()'
```
