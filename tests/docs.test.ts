import { test } from 'node:test'
import assert from 'node:assert/strict'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { FRAMEWORK_IDS, getDoc, getFrameworks, getNav, movedTo, parseDocPath, search } from '../app/services/Docs.js'

// The docs: shared pages, one section per framework (Tylix JS, Rust, Go),
// old addresses, and every link between them. Runs from the app folder
// (npm test), as the server does.

async function allNavs() {
  return [await getNav(null), ...(await Promise.all(FRAMEWORK_IDS.map((id) => getNav(id))))]
}

test('paths: shared pages, framework overviews and framework pages', () => {
  assert.deepEqual(parseDocPath('pages'), { framework: null, file: 'pages.md' })
  assert.deepEqual(parseDocPath('go'), { framework: 'go', file: 'go/index.md' })
  assert.deepEqual(parseDocPath('rust/routes'), { framework: 'rust', file: 'rust/routes.md' })
  for (const bad of ['go/index', 'pages/x', 'go/a/b', '../etc', 'go/../x', '', 'Go']) assert.equal(parseDocPath(bad), null, bad)
})

test('three frameworks, each with its own nav, and every nav page renders', async () => {
  const frameworks = await getFrameworks()
  assert.deepEqual(frameworks.map((f) => [f.id, f.name]), [['js', 'Tylix JS'], ['rust', 'Tylix Rust'], ['go', 'Tylix Go']])
  for (const nav of await allNavs()) {
    const slugs = nav.sections.flatMap((s) => s.items.map((i) => i.slug))
    assert.equal(new Set(slugs).size, slugs.length, `a page twice in ${nav.framework?.id ?? 'shared'}`)
    for (const slug of slugs) {
      const doc = await getDoc(slug)
      assert.ok(doc, `${slug} is in a nav but has no file`)
      assert.equal(doc.framework?.id ?? null, nav.framework?.id ?? null, slug)
      assert.ok(doc.title && doc.description, `${slug} needs a title and description`)
    }
  }
})

test('every Markdown file is in a nav', async () => {
  const listed = new Set((await allNavs()).flatMap((n) => n.sections.flatMap((s) => s.items.map((i) => i.slug))))
  const root = path.resolve('content/docs')
  for (const entry of await fs.readdir(root, { withFileTypes: true, recursive: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.md')) continue
    const rel = path.relative(root, path.join(entry.parentPath, entry.name)).replace(/\.md$/, '').replace(/\/index$/, '')
    assert.ok(listed.has(rel), `content/docs/${rel}.md is in no nav`)
  }
})

// `<script>` in a sentence once ended the page there: it has to be text.
test('a tag in inline code is shown as text, on every page', async () => {
  for (const nav of await allNavs()) {
    for (const { slug } of nav.sections.flatMap((s) => s.items)) {
      const { html } = (await getDoc(slug))!
      const inline = html.replace(/<pre[\s\S]*?<\/pre>/g, '')
      for (const [, code] of inline.matchAll(/<code>([\s\S]*?)<\/code>/g)) assert.doesNotMatch(code, /</, slug)
    }
  }
  assert.match((await getDoc('security'))!.html, /<code>&lt;script&gt;<\/code>/)
})

test('prev and next stay inside a framework', async () => {
  const doc = await getDoc('go/routes')
  assert.equal(doc?.prev?.slug.startsWith('go/'), true)
  assert.equal(doc?.next?.slug.startsWith('go/'), true)
  assert.equal(doc?.section, 'Server')
  const overview = await getDoc('rust')
  assert.equal(overview?.prev, null)
  assert.equal(overview?.framework?.name, 'Tylix Rust')
})

test('old addresses: moved pages and sections of the one-page Rust and Go docs', async () => {
  assert.equal(await getDoc('database'), null)
  assert.equal(await movedTo('database'), 'js/database')
  assert.equal(await movedTo('coming-from-gin'), 'go/coming-from-gin')
  assert.equal(await movedTo('pages'), null)
  const rust = await getDoc('rust')
  assert.equal(rust?.movedAnchors?.systemd, 'rust/deployment')
  for (const id of ['rust', 'go'] as const) {
    for (const [anchor, target] of Object.entries((await getDoc(id))?.movedAnchors ?? {})) {
      const doc = await getDoc(target)
      assert.ok(doc?.toc.some((t) => t.id === anchor) || doc?.html.includes(`id="${anchor}"`), `${id}#${anchor} -> ${target}`)
    }
  }
  const moved = JSON.parse(await fs.readFile('content/docs/moved.json', 'utf8'))
  for (const target of Object.values(moved.pages) as string[]) assert.ok(await getDoc(target), target)
})

test('every /docs link in the docs and the site lands on a page and a section that exist', async () => {
  const files: string[] = []
  for (const dir of ['content', 'app/pages']) {
    for (const entry of await fs.readdir(dir, { withFileTypes: true, recursive: true })) {
      if (entry.isFile() && /\.(md|tyx)$/.test(entry.name)) files.push(path.join(entry.parentPath, entry.name))
    }
  }
  const broken: string[] = []
  let checked = 0
  for (const file of files) {
    const text = await fs.readFile(file, 'utf8')
    for (const m of text.matchAll(/(?:\]\(|href=")\/docs\/([a-z0-9/-]+?)(?:#([a-z0-9-]+))?[)"]/g)) {
      const [, slug, anchor] = m
      checked++
      const doc = await getDoc(slug)
      if (!doc) broken.push(`${file}: /docs/${slug}`)
      else if (anchor && !doc.html.includes(`id="${anchor}"`)) broken.push(`${file}: /docs/${slug}#${anchor}`)
    }
  }
  assert.deepEqual(broken, [])
  assert.ok(checked > 150, `only ${checked} links found: the pattern is wrong`)
})

test('search covers every framework and names it', async () => {
  const hits = await search('systemd')
  const hit = hits.find((h) => h.slug === 'rust/deployment')
  assert.ok(hit, JSON.stringify(hits.map((h) => h.slug)))
  assert.match(hit.section, /^Tylix Rust · /)
  const go = await search('go.tylix.dev')
  assert.ok(go.some((h) => h.slug.startsWith('go')), JSON.stringify(go.map((h) => h.slug)))
})
