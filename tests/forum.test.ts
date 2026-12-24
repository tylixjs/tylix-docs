import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createTestClient, type TestClient } from '@tylix/cli/testing'

// The forum, on a database of its own: these settings win over .env.
const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'tylix-docs-forum-'))
Object.assign(process.env, {
  DATABASE_DRIVER: 'sqlite',
  DATABASE_FILENAME: path.join(dir, 'test.sqlite'),
  STORE_DRIVER: 'memory',
  MAIL_DRIVER: 'log',
  FORUM_MODERATORS: 'mod@example.test, unverified@example.test',
})

const { User } = await import('../app/models/User.js')
const { ForumTopic } = await import('../app/models/ForumTopic.js')
const { createAdapter, createSchema } = await import('@tylix/orm')

type Person = { id: number }
let client: TestClient
let ada: Person, bob: Person, mod: Person, unverified: Person

before(async () => {
  const db = await createAdapter({ driver: 'sqlite', filename: process.env.DATABASE_FILENAME! }).connect()
  for (const file of (await fs.readdir('database/migrations')).sort()) {
    const { up } = await import(path.resolve('database/migrations', file))
    await up(createSchema(db))
  }
  await db.close()
  client = await createTestClient()
  const person = async (name: string, verified = true) => {
    const user = (await User.create({ name, email: `${name.toLowerCase()}@example.test`, password: 'correct horse battery' }))!
    if (verified) await User.markEmailVerified(user.id)
    return { id: user.id }
  }
  ada = await person('Ada')
  bob = await person('Bob')
  mod = await person('Mod')
  unverified = await person('Unverified', false)
})
after(async () => {
  await client.close()
  await fs.rm(dir, { recursive: true, force: true })
})

const topic = (over = {}) => ({ title: 'How do I load a relation?', category: 'help', body: 'I have a `Post` and want its **author**.', ...over })
// Straight into the table: the limits on posting are for people.
const seed = async (over = {}) => {
  const row = await ForumTopic.create({ user_id: ada.id, last_activity_at: new Date().toISOString(), ...topic(), ...over })
  return Number(row!.id)
}

test('anyone reads; posting needs an account with a verified address', async () => {
  const created = await client.post('/api/forum/topics', topic(), { as: ada })
  assert.equal(created.status, 201)
  assert.equal(created.data.url, `/forum/${created.data.id}-how-do-i-load-a-relation`)

  const list = await client.get('/api/forum/topics')
  assert.equal(list.status, 200)
  assert.deepEqual(list.data.topics[0].author, { id: ada.id, name: 'Ada', moderator: false })
  const shown = await client.get(`/api/forum/topics/${created.data.id}`)
  assert.match(shown.data.html, /<code>Post<\/code> and want its <strong>author<\/strong>/)
  assert.equal(shown.data.excerpt, 'I have a Post and want its author.')
  assert.doesNotMatch(JSON.stringify([list.data, shown.data]), /example\.test/, 'no email addresses')

  assert.equal((await client.post('/api/forum/topics', topic())).status, 401)
  assert.equal((await client.post('/api/forum/topics', topic(), { as: unverified })).status, 403)
  assert.equal((await client.get('/api/forum/topics/999999')).status, 404)
  assert.equal((await client.get('/api/forum/topics/abc')).status, 404)
})

test('what a topic must have', async () => {
  const errors = async (over: object) => (await client.post('/api/forum/topics', topic(over), { as: bob })).data.errors
  assert.deepEqual(Object.keys(await errors({ title: 'Short' })), ['title'])
  assert.deepEqual(Object.keys(await errors({ title: ' \u200b'.repeat(10) })), ['title'])
  assert.deepEqual(Object.keys(await errors({ body: '  \n ' })), ['body'])
  assert.deepEqual(Object.keys(await errors({ body: 'x'.repeat(20_001) })), ['body'])
  assert.deepEqual(Object.keys(await errors({ category: 'nope' })), ['category'])
  assert.deepEqual(Object.keys(await errors({ category: 'announcements' })), ['category'])
  assert.deepEqual(Object.keys(await errors({ title: { $gt: '' }, body: ['x'] })), ['title', 'body'])
})

test('the topic list: categories, filters, search and pages', async () => {
  await ForumTopic.query().where('id', '>', 0).delete()
  for (let i = 0; i < 23; i++) await seed({ title: `Topic number ${i}`, category: i % 2 ? 'ideas' : 'help', body: i === 5 ? 'Only here: 100% sure' : 'Nothing', last_activity_at: new Date(Date.now() - i * 60_000).toISOString() })
  const pinned = await seed({ title: 'Read this first', category: 'announcements', pinned: 1, last_activity_at: '2020-01-01T00:00:00.000Z' })
  const list = async (query: string) => (await client.get(`/api/forum/topics?${query}`)).data

  const first = await list('')
  assert.deepEqual([first.total, first.pages, first.topics.length], [24, 2, 20])
  assert.equal(first.topics[0].id, pinned, 'pinned topics come first')
  assert.equal(first.topics[1].title, 'Topic number 0', 'then the most recent')
  assert.equal((await list('page=2')).topics.length, 4)
  assert.equal((await list('page=99')).page, 2)
  assert.equal((await list('page=-1')).page, 1)
  assert.equal((await list('category=ideas')).total, 11)
  assert.equal((await list('filter=solved')).total, 0)
  assert.equal((await list('filter=unanswered')).total, 24)
  assert.deepEqual((await list('q=only%20HERE')).topics.map((t: any) => t.title), ['Topic number 5'])
  assert.equal((await list('q=%25')).total, 1 + 23, '% is any one character, not everything twice')
  assert.equal((await list('q=number%2099')).total, 0)
  assert.equal((await list('q=number%201&category=help')).total, 5)
})

test('replies, the answer that solved it, and what the author may delete', async () => {
  const id = await seed()
  const reply = await client.post(`/api/forum/topics/${id}/replies`, { body: 'Use `with("author")`.' }, { as: bob })
  assert.equal(reply.status, 201)
  assert.equal(reply.data.page, 1)
  const read = async () => (await client.get(`/api/forum/topics/${id}`)).data
  assert.equal((await read()).replies, 1)

  const mark = (reply_id: number | null, as: Person) => client.post(`/api/forum/topics/${id}/solution`, { reply_id }, { as })
  assert.equal((await mark(reply.data.id, bob)).status, 403, 'only the person who asked')
  assert.equal((await mark(reply.data.id, ada)).status, 200)
  assert.deepEqual((await read()).solution, { id: reply.data.id, page: 1 })
  assert.equal((await read()).posts[0].solution, true)
  const other = await seed()
  const elsewhere = await client.post(`/api/forum/topics/${other}/replies`, { body: 'Another topic.' }, { as: bob })
  assert.equal((await mark(elsewhere.data.id, ada)).status, 422)

  assert.equal((await client.delete(`/api/forum/topics/${id}`, { as: ada })).status, 409, 'somebody answered')
  assert.equal((await client.delete(`/api/forum/replies/${reply.data.id}`, { as: ada })).status, 403)
  assert.equal((await client.delete(`/api/forum/replies/${reply.data.id}`, { as: bob })).status, 204)
  assert.deepEqual([(await read()).replies, (await read()).solution], [0, null])
  assert.equal((await client.delete(`/api/forum/topics/${id}`, { as: bob })).status, 403)
  assert.equal((await client.delete(`/api/forum/topics/${id}`, { as: ada })).status, 204)
  assert.equal((await client.get(`/api/forum/topics/${id}`)).status, 404)
})

test('only the author edits, and the topic says so', async () => {
  const id = await seed()
  const edit = topic({ title: 'How do I load two relations?' })
  assert.equal((await client.put(`/api/forum/topics/${id}`, edit, { as: bob })).status, 403)
  assert.equal((await client.put(`/api/forum/topics/${id}`, topic(), { as: ada })).status, 200)
  assert.equal((await client.get(`/api/forum/topics/${id}`)).data.edited_at, null, 'nothing changed')
  assert.equal((await client.put(`/api/forum/topics/${id}`, edit, { as: ada })).data.url, `/forum/${id}-how-do-i-load-two-relations`)
  assert.ok((await client.get(`/api/forum/topics/${id}`)).data.edited_at)
  assert.equal((await client.put(`/api/forum/topics/${id}`, topic({ category: 'announcements' }), { as: ada })).status, 422)
  assert.equal((await client.put(`/api/forum/topics/${id}`, { ...edit, user_id: bob.id, pinned: true }, { as: ada })).status, 200)
  const { author, pinned } = (await client.get(`/api/forum/topics/${id}`)).data
  assert.deepEqual([author.id, pinned], [ada.id, false], 'a body cannot set other columns')
})

test('moderators pin, lock, move and delete; nobody else', async () => {
  const id = await seed()
  const act = (body: object, as: Person) => client.post(`/api/forum/topics/${id}/moderate`, body, { as })
  assert.equal((await act({ pinned: true }, ada)).status, 403)
  assert.equal((await act({ pinned: true, locked: true, category: 'ideas' }, mod)).status, 200)
  const { pinned, locked, category } = (await client.get(`/api/forum/topics/${id}`)).data
  assert.deepEqual([pinned, locked, category], [true, true, 'ideas'])
  assert.equal((await client.post(`/api/forum/topics/${id}/replies`, { body: 'Too late.' }, { as: bob })).status, 403)
  assert.equal((await client.put(`/api/forum/topics/${id}`, topic(), { as: ada })).status, 403, 'locked for its author too')
  assert.equal((await client.post(`/api/forum/topics/${id}/replies`, { body: 'Closing note.' }, { as: mod })).status, 201)
  assert.equal((await client.post('/api/forum/topics', topic({ category: 'announcements' }), { as: mod })).status, 201)
  assert.equal((await client.delete(`/api/forum/topics/${id}`, { as: mod })).status, 204)
})

test('who is signed in, and changing the name', async () => {
  assert.deepEqual((await client.get('/api/auth/viewer')).data, { user: null })
  assert.deepEqual((await client.get('/api/auth/viewer', { as: ada })).data, { user: { id: ada.id, name: 'Ada', moderator: false } })
  assert.equal((await client.get('/api/auth/viewer', { as: mod })).data.user.moderator, true)
  assert.equal((await client.get('/api/auth/viewer', { headers: { cookie: 'tylix_refresh_token=x' } })).status, 401, 'so the page refreshes the session')
  assert.equal((await client.put('/api/forum/me', { name: ' Ada \u202e L. ' }, { as: ada })).data.user.name, 'Ada L.')
  assert.equal((await client.put('/api/forum/me', { name: 'A' }, { as: ada })).status, 422)
})

test('Markdown from visitors cannot carry scripts, trackers or odd links', async () => {
  const preview = async (body: string) => (await client.post('/api/forum/preview', { body }, { as: bob })).data
  const { html } = await preview('<img src=x onerror=alert(1)> [a](javascript:alert(1)) [b](data:text/html,x) [c](//evil.example)\n\n![pixel](https://evil.example/p.gif)\n\n# app\n\n```icon-gallery\n```')
  assert.doesNotMatch(html, /<img|javascript:|data:|id="|data-icon/)
  assert.match(html, /&lt;img src=x/)
  assert.match(html, /<a href="https:\/\/evil\.example\/p\.gif" target="_blank" rel="nofollow ugc noopener noreferrer">pixel<\/a>/)
  assert.match((await preview('```tyx\npage Home\n```')).html, /class="shiki/)
  assert.deepEqual(Object.keys((await preview('[a]('.repeat(5000))).errors), ['body'], 'a text that takes seconds to format')
  assert.match((await preview('Still **here**')).html, /<strong>here<\/strong>/)
})

test('posting has a limit', async () => {
  const statuses = []
  for (let i = 0; i < 6; i++) statuses.push((await client.post('/api/forum/topics', topic(), { as: bob })).status)
  assert.ok(statuses.includes(201))
  assert.equal(statuses.at(-1), 429)
})
