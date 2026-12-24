/**
 * The documentation content: Markdown files in content/docs.
 *
 *   content/docs/installation.md     →  /docs/installation       (every framework)
 *   content/docs/go/index.md         →  /docs/go                 (Tylix Go's overview)
 *   content/docs/go/routes.md        →  /docs/go/routes
 *
 * content/docs/nav.json orders the shared pages; each framework folder
 * (js, rust, go) has its own nav.json with its name, tagline and sections.
 * content/docs/moved.json lists old addresses, so old links still land.
 *
 * Each file may start with front matter:
 *   ---
 *   title: Installation
 *   description: One line, used under the title and in search results.
 *   ---
 *
 * Rendered pages are cached and re-rendered when the file changes, so
 * editing a doc shows up on the next request without a restart.
 */

import { promises as fs } from "node:fs";
import path from "node:path";
import { renderMarkdown, type TocItem } from "./Markdown.js";

const DOCS_DIR = path.resolve(process.cwd(), "content/docs");
const SLUG_RE = /^[a-z0-9][a-z0-9-]*$/;

/** The frameworks, in the order the header lists them. */
export const FRAMEWORK_IDS = ["js", "rust", "go"] as const;
export type FrameworkId = (typeof FRAMEWORK_IDS)[number];

export interface NavItem {
    /** The page's path under /docs: "installation", "go", "go/routes". */
    slug: string;
    title: string;
    badge?: string;
}
export interface NavSection {
    title: string;
    items: NavItem[];
}
export interface Framework {
    id: FrameworkId;
    name: string;
    runtime: string;
    tagline: string;
    /** Its pages, relative to its folder ("" for the overview), so the sidebar's switcher can keep your place. */
    pages?: string[];
}
export interface Nav {
    /** The framework this nav is for, or null for the shared pages. */
    framework: Framework | null;
    frameworks: Framework[];
    sections: NavSection[];
}

export interface DocPage {
    slug: string;
    title: string;
    description: string;
    section: string;
    framework: Framework | null;
    html: string;
    toc: TocItem[];
    prev: NavItem | null;
    next: NavItem | null;
    editUrl: string;
    updatedAt: string;
    /** On a framework's overview: sections of the old one-page docs that moved (anchor → path). */
    movedAnchors?: Record<string, string>;
}

interface Cached {
    mtimeMs: number;
    page: Omit<DocPage, "prev" | "next" | "section" | "framework" | "movedAnchors">;
    sections: { id: string; heading: string; text: string }[];
}

const cache = new Map<string, Cached>();
const jsonCache = new Map<string, { mtimeMs: number; value: unknown }>();

const EDIT_BASE = process.env.DOCS_EDIT_URL ?? "https://github.com/tylixjs/tylix-docs/edit/main/content/docs";

function parseFrontMatter(raw: string): { meta: Record<string, string>; body: string } {
    const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(raw);
    if (!m) return { meta: {}, body: raw };
    const meta: Record<string, string> = {};
    for (const line of m[1].split(/\r?\n/)) {
        const i = line.indexOf(":");
        if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim().replace(/^["']|["']$/g, "");
    }
    return { meta, body: raw.slice(m[0].length) };
}

async function readJson<T>(rel: string): Promise<T | null> {
    const file = path.join(DOCS_DIR, rel);
    const stat = await fs.stat(file).catch(() => null);
    if (!stat) return null;
    const hit = jsonCache.get(rel);
    if (hit && hit.mtimeMs === stat.mtimeMs) return hit.value as T;
    const value = JSON.parse(await fs.readFile(file, "utf-8")) as T;
    jsonCache.set(rel, { mtimeMs: stat.mtimeMs, value });
    return value;
}

export function isFramework(id: string): id is FrameworkId {
    return (FRAMEWORK_IDS as readonly string[]).includes(id);
}

/** "go/routes" → { framework: "go", file: "go/routes.md" }; "go" → its index; null when malformed. */
export function parseDocPath(docPath: string): { framework: FrameworkId | null; file: string } | null {
    const parts = docPath.split("/");
    if (parts.length === 1 && SLUG_RE.test(parts[0])) {
        return isFramework(parts[0]) ? { framework: parts[0], file: `${parts[0]}/index.md` } : { framework: null, file: `${parts[0]}.md` };
    }
    if (parts.length === 2 && isFramework(parts[0]) && SLUG_RE.test(parts[1]) && parts[1] !== "index") {
        return { framework: parts[0], file: `${parts[0]}/${parts[1]}.md` };
    }
    return null;
}

interface FrameworkNavFile extends Framework {
    sections: NavSection[];
}

async function frameworkNav(id: FrameworkId): Promise<FrameworkNavFile | null> {
    const raw = await readJson<FrameworkNavFile>(`${id}/nav.json`);
    if (!raw) return null;
    // Items name pages inside the folder ("" for the overview): make them paths under /docs.
    return {
        ...raw,
        id,
        sections: raw.sections.map((s) => ({ ...s, items: s.items.map((i) => ({ ...i, slug: i.slug ? `${id}/${i.slug}` : id })) })),
    };
}

export async function getFrameworks(): Promise<Framework[]> {
    const out: Framework[] = [];
    for (const id of FRAMEWORK_IDS) {
        const nav = await frameworkNav(id);
        if (!nav) continue;
        const pages = nav.sections.flatMap((s) => s.items.map((i) => (i.slug === id ? "" : i.slug.slice(id.length + 1))));
        out.push({ id, name: nav.name, runtime: nav.runtime, tagline: nav.tagline, pages });
    }
    return out;
}

/** The sidebar: a framework's sections, or the shared pages' with no framework. */
export async function getNav(framework: string | null = null): Promise<Nav> {
    const frameworks = await getFrameworks();
    if (framework && isFramework(framework)) {
        const nav = await frameworkNav(framework);
        if (nav) {
            const { sections, ...meta } = nav;
            return { framework: { id: meta.id, name: meta.name, runtime: meta.runtime, tagline: meta.tagline }, frameworks, sections };
        }
    }
    return { framework: null, frameworks, sections: (await readJson<NavSection[]>("nav.json")) ?? [] };
}

interface Moved {
    pages: Record<string, string>;
    anchors: Record<string, Record<string, string>>;
}

/** Where an old address went ("database" → "js/database"), or null. */
export async function movedTo(docPath: string): Promise<string | null> {
    const moved = await readJson<Moved>("moved.json");
    return moved?.pages[docPath] ?? null;
}

async function load(docPath: string): Promise<Cached | null> {
    const parsed = parseDocPath(docPath);
    if (!parsed) return null;
    const file = path.join(DOCS_DIR, parsed.file);
    const stat = await fs.stat(file).catch(() => null);
    if (!stat) return null;

    const hit = cache.get(docPath);
    if (hit && hit.mtimeMs === stat.mtimeMs) return hit;

    const { meta, body } = parseFrontMatter(await fs.readFile(file, "utf-8"));
    // The H1 is drawn by the page itself from the title.
    const withoutH1 = body.replace(/^\s*#\s+.+\n/, "");
    const titleFromH1 = /^\s*#\s+(.+)\n/.exec(body)?.[1]?.trim();
    const { html, toc, sections } = await renderMarkdown(withoutH1);

    const entry: Cached = {
        mtimeMs: stat.mtimeMs,
        sections,
        page: {
            slug: docPath,
            title: meta.title || titleFromH1 || docPath,
            description: meta.description ?? "",
            html,
            toc,
            editUrl: `${EDIT_BASE}/${parsed.file}`,
            updatedAt: stat.mtime.toISOString(),
        },
    };
    cache.set(docPath, entry);
    return entry;
}

export async function getDoc(docPath: string): Promise<DocPage | null> {
    const entry = await load(docPath);
    if (!entry) return null;

    const parsed = parseDocPath(docPath)!;
    const nav = await getNav(parsed.framework);
    const flat = nav.sections.flatMap((s) => s.items.map((i) => ({ ...i, section: s.title })));
    const at = flat.findIndex((i) => i.slug === docPath);
    const strip = (i: (typeof flat)[number] | undefined) => (i ? { slug: i.slug, title: i.title } : null);

    const doc: DocPage = {
        ...entry.page,
        framework: nav.framework,
        section: at >= 0 ? flat[at].section : "",
        prev: at > 0 ? strip(flat[at - 1]) : null,
        next: at >= 0 ? strip(flat[at + 1]) : null,
    };
    if (parsed.framework && docPath === parsed.framework) {
        const moved = await readJson<Moved>("moved.json");
        const anchors = moved?.anchors[parsed.framework];
        if (anchors) doc.movedAnchors = anchors;
    }
    return doc;
}

const SNIPPETS_DIR = path.resolve(process.cwd(), "content/snippets");
let snippetCache: { signature: string; data: Record<string, string> } | null = null;

/** content/snippets/*.md, highlighted: { page: "<figure…>", … } */
export async function getSnippets(): Promise<Record<string, string>> {
    const files = (await fs.readdir(SNIPPETS_DIR).catch(() => [] as string[])).filter((f) => f.endsWith(".md") && f !== "README.md");
    const stats = await Promise.all(files.map((f) => fs.stat(path.join(SNIPPETS_DIR, f))));
    const signature = files.map((f, i) => `${f}:${stats[i].mtimeMs}`).join("|");
    if (snippetCache && snippetCache.signature === signature) return snippetCache.data;

    const data: Record<string, string> = {};
    for (const f of files) {
        const { html } = await renderMarkdown(await fs.readFile(path.join(SNIPPETS_DIR, f), "utf-8"), { anchors: false });
        data[f.replace(/\.md$/, "")] = html;
    }
    snippetCache = { signature, data };
    return data;
}

export interface SearchHit {
    slug: string;
    page: string;
    section: string;
    heading: string;
    anchor: string;
    snippet: string;
    /** Set for pages outside /docs (/auth, /whats-new, …); the link is href#anchor. */
    href?: string;
}

// --- Site pages in search ---------------------------------------------
//
// The product pages aren't Markdown, so their text is read from the .tyx
// file itself: the template split at each <h2>, anchored to the nearest
// <section id>, plus the strings in the state block (the lists the
// template loops over). Re-read when the file changes, like the docs.

const PAGES_DIR = path.resolve(process.cwd(), "app/pages");

interface SitePage {
    file: string;
    href: string;
    page: string;
    section: string;
    description: string;
}

const SITE_PAGES: SitePage[] = [
    { file: "whats-new.tyx", href: "/whats-new", page: "What's new", section: "Release notes", description: "3.3: two-factor sign-in, file uploads, tracing, read replicas, OpenAPI, the security fixes of 3.3.1 and the fixes of 3.3.2. 3.2: kept and prerendered pages, a stricter policy, passkeys and a safer Tinker. 3.0: one router on every backend, the router engine for client navigation, nested layouts and route groups, route rules, sitemaps and locale prefixes." },
    { file: "Tinker.tyx", href: "/tinker", page: "Tylix Tinker", section: "Tools", description: "A prompt inside your app with its models, routes and jobs loaded, safe to open on production." },
    { file: "Auth.tyx", href: "/auth", page: "Tylix Auth", section: "Packages", description: "Sessions, password hashing, social sign-in, two-factor and rate limits for any JavaScript framework." },
    { file: "Permissions.tyx", href: "/permissions", page: "Roles & permissions", section: "Packages", description: "Roles, wildcards, inheritance, denies, teams and expiring grants, checked on the server and in the browser." },
    { file: "Documents.tyx", href: "/documents", page: "PDF & Excel", section: "Packages", description: "Invoices, reports and spreadsheets from plain objects, with a live demo in the browser." },
    { file: "forum/Index.tyx", href: "/forum", page: "Forum", section: "Community", description: "Ask a question about Tylix, show what you built, suggest an idea, and get help from other people." },
];

const siteCache = new Map<string, { mtimeMs: number; sections: { id: string; heading: string; text: string }[] }>();

function tyxText(html: string): string {
    return html
        .replace(/\{\{[#/][^}]*\}\}/g, " ")
        .replace(/\{\{[\s\S]*?\}\}/g, " ")
        .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
        .replace(/<[^>]+>/g, " ")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&nbsp;|&#160;/g, " ")
        .replace(/&[a-z]+;/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}

async function sitePageSections(page: SitePage): Promise<{ id: string; heading: string; text: string }[]> {
    const file = path.join(PAGES_DIR, page.file);
    const stat = await fs.stat(file).catch(() => null);
    if (!stat) return [];
    const hit = siteCache.get(page.file);
    if (hit && hit.mtimeMs === stat.mtimeMs) return hit.sections;

    const raw = await fs.readFile(file, "utf8");
    const at = raw.search(/^template\s*$/m);
    const template = at >= 0 ? raw.slice(at) : "";
    const head = at >= 0 ? raw.slice(0, at) : raw;
    const stateBlock = /^state\s*$([\s\S]*?)(?=^\S)/m.exec(head)?.[1] ?? "";
    const stateText = [...stateBlock.matchAll(/"((?:[^"\\]|\\.){12,})"/g)].map((m) => m[1]).join(". ");

    const parts = template.split(/(?=<h2[\s>])/);
    const sections: { id: string; heading: string; text: string }[] = [];
    sections.push({ id: "", heading: "", text: `${page.description} ${tyxText(parts[0] ?? "")} ${stateText}` });
    let offset = (parts[0] ?? "").length;
    for (const part of parts.slice(1)) {
        const heading = tyxText(/<h2[^>]*>([\s\S]*?)<\/h2>/.exec(part)?.[1] ?? "");
        // The id of the nearest <section id="…"> that opens before this heading.
        const before = template.slice(0, offset);
        const ids = [...before.matchAll(/<section[^>]*\sid="([a-z0-9-]+)"/g)];
        const opened = ids.length ? ids[ids.length - 1] : null;
        const closedAfter = opened ? before.slice(opened.index!).includes("</section>") : true;
        sections.push({ id: opened && !closedAfter ? opened[1] : "", heading, text: tyxText(part.replace(/<h2[^>]*>[\s\S]*?<\/h2>/, " ")) });
        offset += part.length;
    }
    siteCache.set(page.file, { mtimeMs: stat.mtimeMs, sections });
    return sections;
}

function snippetAround(text: string, terms: string[]): string {
    const clean = text.replace(/\s+/g, " ").trim();
    const lower = clean.toLowerCase();
    const at = Math.min(...terms.map((t) => lower.indexOf(t)).filter((i) => i >= 0), Infinity);
    if (!Number.isFinite(at)) return clean.slice(0, 140);
    const start = Math.max(0, at - 50);
    return (start > 0 ? "…" : "") + clean.slice(start, start + 150) + (start + 150 < clean.length ? "…" : "");
}

// "whats new" finds "What's new": apostrophes are ignored on both sides.
const APOSTROPHES = /['\u2019]/g;

export async function search(query: string, limit = 12): Promise<SearchHit[]> {
    const terms = query.toLowerCase().replace(APOSTROPHES, "").split(/\s+/).filter((t) => t.length > 1).slice(0, 6);
    if (terms.length === 0) return [];

    // The shared pages, then each framework's, labelled with its name.
    const navs = [await getNav(null), ...(await Promise.all(FRAMEWORK_IDS.map((id) => getNav(id)))).filter((n) => n.framework)];
    const scored: { hit: SearchHit; score: number }[] = [];

    for (const nav of navs) {
        for (const section of nav.sections) {
            const sectionLabel = nav.framework ? `${nav.framework.name} · ${section.title}` : section.title;
            for (const item of section.items) {
                const entry = await load(item.slug);
                if (!entry) continue;
                const title = entry.page.title.toLowerCase().replace(APOSTROPHES, "");
                const desc = entry.page.description.toLowerCase().replace(APOSTROPHES, "");

                for (const s of entry.sections) {
                    const heading = s.heading.toLowerCase().replace(APOSTROPHES, "");
                    const text = s.text.toLowerCase().replace(APOSTROPHES, "");
                    let score = 0;
                    let all = true;
                    for (const t of terms) {
                        let hit = 0;
                        if (title.includes(t)) hit += 6;
                        if (heading.includes(t)) hit += 8;
                        if (!s.heading && desc.includes(t)) hit += 3;
                        if (text.includes(t)) hit += 1 + Math.min(text.split(t).length - 1, 4) * 0.25;
                        if (hit === 0) all = false;
                        score += hit;
                    }
                    if (!all || score === 0) continue;
                    if (!s.heading) score += 2; // the page itself ranks above its sections
                    scored.push({
                        score,
                        hit: {
                            slug: item.slug,
                            page: entry.page.title,
                            section: sectionLabel,
                            heading: s.heading,
                            anchor: s.id,
                            snippet: snippetAround(s.heading ? s.text : entry.page.description || s.text, terms),
                        },
                    });
                }
            }
        }
    }

    for (const page of SITE_PAGES) {
        const title = page.page.toLowerCase().replace(APOSTROPHES, "");
        for (const s of await sitePageSections(page)) {
            const heading = s.heading.toLowerCase().replace(APOSTROPHES, "");
            const text = s.text.toLowerCase().replace(APOSTROPHES, "");
            let score = 0;
            let all = true;
            for (const t of terms) {
                let hit = 0;
                // The page's own entry gets the title; its sections only count it a little,
                // so "what's new" lands on the page, not on a section with "new" in its heading.
                if (title.includes(t)) hit += s.heading ? 1 : 6;
                if (heading.includes(t)) hit += 8;
                if (text.includes(t)) hit += 1 + Math.min(text.split(t).length - 1, 4) * 0.25;
                if (hit === 0) all = false;
                score += hit;
            }
            if (!all || score === 0) continue;
            if (!s.heading) score += 2;
            scored.push({
                score,
                hit: {
                    slug: "",
                    href: page.href,
                    page: page.page,
                    section: page.section,
                    heading: s.heading,
                    anchor: s.id,
                    snippet: snippetAround(s.heading ? s.text : page.description || s.text, terms),
                },
            });
        }
    }

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, limit).map((s) => s.hit);
}
