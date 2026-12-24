/**
 * Markdown → HTML for the docs and for Hub changelog bodies.
 *
 * - Code fences are highlighted on the server by Shiki, using the same
 *   TextMate grammar and colour themes as the Tylix VS Code extension, so a
 *   `.tyx` sample looks exactly like it does in the editor.
 *   Fence meta:  ```tyx title="app/pages/Home.tyx" {3,5-7}
 * - `## Heading` and `### Heading` get ids and anchor links, and are
 *   returned as the page's table of contents.
 * - GitHub-style callouts: `> [!NOTE]`, `> [!TIP]`, `> [!WARNING]`, `> [!DANGER]`.
 * - A fence with the language `icon-gallery` (and no body) renders every
 *   icon in tylix-icons as a searchable grid; Site.tyx filters it and copies
 *   an icon's import line on click.
 * - Raw HTML in the source is escaped, never passed through.
 *
 * Text visitors write (the forum) goes through app/services/UserMarkdown.ts,
 * which calls renderMarkdown() with `untrusted: true` in a worker thread: no
 * heading ids, logos, stacks or icon gallery, pictures as links, and links
 * only to web and mail addresses.
 */

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { Marked, type Tokens } from "marked";
import { createHighlighter, type Highlighter, type ShikiTransformer } from "shiki";
import { icons as iconData } from "tylix-icons/data";

export interface TocItem {
    id: string;
    text: string;
    depth: 2 | 3;
}

export interface RenderResult {
    html: string;
    toc: TocItem[];
    /** Plain text per heading section, for search. */
    sections: { id: string; heading: string; text: string }[];
}

const SHIKI_DIR = path.resolve(process.cwd(), "resources/shiki");

const LANGS = [
    "javascript", "typescript", "jsx", "tsx", "json", "bash", "shellscript", "html", "css",
    "vue", "svelte", "diff", "yaml", "sql", "ini", "dotenv", "markdown", "docker", "toml",
    "rust", "nginx", "go",
] as const;

const ALIASES: Record<string, string> = {
    js: "javascript", ts: "typescript", sh: "bash", shell: "bash", zsh: "bash",
    console: "bash", env: "dotenv", yml: "yaml", md: "markdown", dockerfile: "docker",
    rs: "rust", systemd: "ini", golang: "go",
};

const LANG_LABELS: Record<string, string> = {
    tyx: "Tylix", javascript: "JavaScript", typescript: "TypeScript", jsx: "JSX", tsx: "TSX",
    json: "JSON", bash: "Terminal", html: "HTML", css: "CSS", vue: "Vue", svelte: "Svelte",
    diff: "Diff", yaml: "YAML", sql: "SQL", dotenv: ".env", ini: "INI", text: "Text",
    docker: "Dockerfile", toml: "TOML", markdown: "Markdown", rust: "Rust", nginx: "nginx", go: "Go",
};

let highlighterPromise: Promise<Highlighter> | null = null;

function readJson(file: string) {
    return JSON.parse(readFileSync(path.join(SHIKI_DIR, file), "utf-8"));
}

function highlighter(): Promise<Highlighter> {
    if (!highlighterPromise) {
        const tyx = { ...readJson("tylix.tmLanguage.json"), name: "tyx", embeddedLangs: ["javascript", "css"] };
        const dark = { ...readJson("tylix-dark-color-theme.json"), name: "tylix-dark" };
        const light = { ...readJson("tylix-light-color-theme.json"), name: "tylix-light" };
        highlighterPromise = createHighlighter({
            themes: [light, dark],
            langs: [...LANGS, tyx],
        }).catch((err) => {
            highlighterPromise = null;
            throw err;
        });
    }
    return highlighterPromise;
}

export function escapeHtml(text: string): string {
    return String(text)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

export function slugify(text: string): string {
    return text
        .toLowerCase()
        .replace(/<[^>]+>/g, "")
        .replace(/&[a-z]+;/g, "")
        .replace(/[`*_~]/g, "")
        .replace(/[^a-z0-9\s-]/g, "")
        .trim()
        .replace(/\s+/g, "-")
        .replace(/-+/g, "-");
}

/** `tyx title="a.tyx" {2,4-6}` → { lang, title, lines } */
function parseFenceInfo(info: string | undefined) {
    const raw = (info ?? "").trim();
    const lang = raw.split(/\s+/)[0]?.toLowerCase() || "text";
    const title = /title="([^"]*)"/.exec(raw)?.[1] ?? "";
    const lines = new Set<number>();
    const range = /\{([\d,\s-]+)\}/.exec(raw)?.[1];
    if (range) {
        for (const part of range.split(",")) {
            const [a, b] = part.trim().split("-").map((n) => Number.parseInt(n, 10));
            if (Number.isInteger(a)) for (let n = a; n <= (Number.isInteger(b) ? b : a); n++) lines.add(n);
        }
    }
    return { lang: Object.hasOwn(ALIASES, lang) ? ALIASES[lang] : lang, title, lines };
}

const COPY_ICON =
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>';

const CALLOUTS: Record<string, string> = { NOTE: "Note", TIP: "Tip", WARNING: "Warning", DANGER: "Danger", IMPORTANT: "Important" };

const SEARCH_ICON =
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';

// The frontends an icon's import can be copied for: [id, label].
const ICON_TARGETS = [["tyx", ".tyx"], ["react", "React"], ["vue", "Vue"], ["svelte", "Svelte"], ["angular", "Angular"]];

let galleryCache: string | null = null;

/**
 * Every icon in tylix-icons as a grid of buttons. Each button carries the
 * component name (data-icon) and a lowercase search key (data-icon-key);
 * Site.tyx filters on the key and copies the name. The SVG markup comes
 * from the package itself, so the page always matches the installed version.
 */
function iconGallery(): string {
    if (galleryCache) return galleryCache;
    const names = Object.keys(iconData).sort((a, b) => a.localeCompare(b));
    const cells = names
        .map((name) => {
            const component = `Icon${name}`;
            const key = `${name} ${name.replace(/([a-z0-9])([A-Z])/g, "$1 $2")}`.toLowerCase();
            return (
                `<button type="button" class="doc-icon" data-icon="${component}" data-icon-key="${escapeHtml(key)}" title="Copy the import for ${component}">` +
                `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconData[name]}</svg>` +
                `<span>${component}</span></button>`
            );
        })
        .join("");
    galleryCache =
        `<div class="doc-icons" data-icon-gallery>` +
        `<div class="doc-icons-bar"><label class="doc-icons-search">${SEARCH_ICON}` +
        `<input type="search" data-icon-filter placeholder="Search ${names.length} icons, e.g. bell, arrow, user" aria-label="Search icons" autocomplete="off" spellcheck="false" /></label>` +
        `<span class="doc-icons-count" data-icon-count aria-live="polite">${names.length} icons</span></div>` +
        `<div class="doc-icons-targets" role="group" aria-label="Copy the import for">` +
        ICON_TARGETS.map(([id, label], i) => `<button type="button" data-icon-target="${id}" aria-pressed="${i === 0}">${label}</button>`).join("") +
        `</div>` +
        `<p class="doc-icons-hint">Click an icon to copy its import line for the frontend picked above.</p>` +
        `<div class="doc-icons-grid">${cells}</div>` +
        `<p class="doc-icons-empty" data-icon-empty hidden>No icon matches. Try a shorter word, or draw your own with <code>npx tylix make:icon</code>.</p>` +
        `</div>\n`;
    return galleryCache;
}

// Logos for ![Name](logo:id) and ```stack blocks: [name, src, mono].
// Mono marks are black and are inverted on the dark theme.
const LOGOS: Record<string, [string, string, boolean]> = {
    tylix: ["Tylix", "/logo-mark.svg", false],
    node: ["Node.js", "/logos/nodejs.svg", false],
    rust: ["Rust", "/logos/rust.svg", true],
    go: ["Go", "/logos/go.svg", false],
    react: ["React", "/logos/react.svg", false],
    vue: ["Vue", "/logos/vue.svg", false],
    svelte: ["Svelte", "/logos/svelte.svg", false],
    angular: ["Angular", "/logos/angular.svg", true],
    docker: ["Docker", "/logos/docker.svg", false],
};

function logoImg(id: string, cls = "doc-logo"): string {
    const logo = LOGOS[id];
    if (!logo) return escapeHtml(id);
    return `<img src="${logo[1]}" alt="${escapeHtml(logo[0])}" class="${cls}${logo[2] ? " is-mono" : ""}" width="20" height="20" />`;
}

/**
 * A row of logos, one line per row: ids separated by spaces, then an
 * optional "| caption". "+" between ids draws a plus.
 *
 *   ```stack
 *   tylix react go | React on Go
 *   ```
 */
function stackBlock(text: string): string {
    const rows = text
        .trim()
        .split("\n")
        .map((line) => {
            const [ids, caption] = line.split("|").map((x) => x.trim());
            const items = ids
                .split(/\s+/)
                .filter(Boolean)
                .map((id) =>
                    id === "+"
                        ? `<span class="doc-stack-plus" aria-hidden="true">+</span>`
                        : `<span class="doc-stack-item">${logoImg(id, "doc-stack-logo")}<span>${escapeHtml(LOGOS[id]?.[0] ?? id)}</span></span>`,
                )
                .join("");
            const cap = caption ? `<span class="doc-stack-caption">${escapeHtml(caption)}</span>` : "";
            return `<div class="doc-stack-row">${items}${cap}</div>`;
        })
        .join("");
    return `<div class="doc-stack">${rows}</div>\n`;
}

const PUBLIC_DIR = path.join(process.cwd(), "public");

/**
 * A screenshot: ![alt](/img/docs/x.webp "caption"). When x-dark.webp is
 * next to it, readers on the dark theme see that one.
 */
function figure(href: string, alt: string, caption: string | null): string {
    const img = (src: string, cls: string) =>
        `<img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" class="${cls}" loading="lazy" decoding="async" />`;
    const dark = href.replace(/(\.[a-z0-9]+)$/i, "-dark$1");
    const hasDark = dark !== href && href.startsWith("/") && existsSync(path.join(PUBLIC_DIR, dark));
    const imgs = hasDark ? img(href, "doc-shot is-light") + img(dark, "doc-shot is-dark") : img(href, "doc-shot");
    const cap = caption ? `<figcaption>${escapeHtml(caption)}</figcaption>` : "";
    return `<figure class="doc-figure">${imgs}${cap}</figure>\n`;
}

function plain(text: string) {
    return text.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
}

export async function renderMarkdown(source: string, opts: { anchors?: boolean; untrusted?: boolean } = {}): Promise<RenderResult> {
    const hl = await highlighter();
    const loaded = new Set(hl.getLoadedLanguages());
    const untrusted = opts.untrusted === true;
    const anchors = opts.anchors !== false && !untrusted;

    const toc: TocItem[] = [];
    // "app" is the id of the element Tylix puts every page in.
    const used = new Map<string, number>([["app", 1]]);
    const sections: RenderResult["sections"] = [{ id: "", heading: "", text: "" }];

    const marked = new Marked({ gfm: true });

    marked.use({
        renderer: {
            heading(this: any, { tokens, depth }: Tokens.Heading) {
                const inner = this.parser.parseInline(tokens);
                const text = plain(inner);
                if (untrusted) {
                    // No ids, and below the page's own h1 and h2.
                    sections[sections.length - 1].text += " " + text;
                    const level = depth <= 2 ? 3 : 4;
                    return `<h${level}>${inner}</h${level}>\n`;
                }
                let id = slugify(text) || "section";
                const n = used.get(id) ?? 0;
                used.set(id, n + 1);
                if (n > 0) id = `${id}-${n}`;

                if (depth === 2 || depth === 3) {
                    toc.push({ id, text, depth });
                    sections.push({ id, heading: text, text: "" });
                }
                if (!anchors || depth === 1) return `<h${depth} id="${id}">${inner}</h${depth}>\n`;
                return `<h${depth} id="${id}"><a class="doc-anchor" href="#${id}" aria-label="Link to this section">#</a>${inner}</h${depth}>\n`;
            },

            paragraph(this: any, { tokens }: Tokens.Paragraph) {
                // A paragraph that is one screenshot becomes a figure.
                const solid = tokens.filter((t) => !(t.type === "text" && t.raw.trim() === ""));
                if (!untrusted && solid.length === 1 && solid[0].type === "image" && !(solid[0] as Tokens.Image).href.startsWith("logo:")) {
                    const im = solid[0] as Tokens.Image;
                    sections[sections.length - 1].text += " " + im.text;
                    return figure(im.href, im.text, im.title);
                }
                const inner = this.parser.parseInline(tokens);
                sections[sections.length - 1].text += " " + plain(inner);
                return `<p>${inner}</p>\n`;
            },

            code({ text, lang: info }: Tokens.Code) {
                const { lang, title, lines } = parseFenceInfo(info);
                if (lang === "stack" && !untrusted) {
                    sections[sections.length - 1].text += " " + text.replace(/[|+]/g, " ");
                    return stackBlock(text);
                }
                if (lang === "icon-gallery" && !untrusted) {
                    // Every icon name goes into the search index, so searching
                    // the docs for "bell" finds this page.
                    sections[sections.length - 1].text += " " + Object.keys(iconData).join(" ");
                    return iconGallery();
                }
                const known = lang === "tyx" || loaded.has(lang);
                const isShell = lang === "bash";
                // In a terminal block, a "$ " prompt goes before each command:
                // not before comments, blank lines or a continued line.
                const src = text.replace(/\n$/, "").split("\n");
                const isCmd = (n: number) => {
                    const t = (src[n - 1] ?? "").trim();
                    const prev = (src[n - 2] ?? "").trimEnd();
                    return t !== "" && !t.startsWith("#") && !prev.endsWith("\\");
                };
                const transformers: ShikiTransformer[] = [
                    {
                        line(node, line) {
                            if (lines.has(line)) this.addClassToHast(node, "is-hl");
                            if (isShell && isCmd(line)) this.addClassToHast(node, "is-cmd");
                        },
                    },
                ];
                const highlighted = hl.codeToHtml(text.replace(/\n$/, ""), {
                    lang: known ? lang : "text",
                    themes: { light: "tylix-light", dark: "tylix-dark" },
                    defaultColor: false,
                    transformers,
                    // Very long lines are left uncoloured.
                    ...(untrusted ? { tokenizeMaxLineLength: 1000 } : {}),
                });
                const label = title || (Object.hasOwn(LANG_LABELS, lang) ? LANG_LABELS[lang] : lang);
                sections[sections.length - 1].text += " " + text.slice(0, 400);
                return (
                    `<figure class="doc-code${isShell ? " is-shell" : ""}${lines.size ? " has-hl" : ""}">` +
                    `<figcaption><span class="doc-code-label${title ? " is-file" : ""}">${escapeHtml(label)}</span>` +
                    `<button type="button" class="doc-copy" data-copy aria-label="Copy code">${COPY_ICON}<span>Copy</span></button></figcaption>` +
                    `${highlighted}<textarea class="doc-code-src" hidden aria-hidden="true">${escapeHtml(text.replace(/\n$/, ""))}</textarea></figure>\n`
                );
            },

            image({ href, title, text }: Tokens.Image) {
                // A picture on somebody's server sees who reads the topic, and
                // can change later: a link instead.
                if (untrusted) return userLink(href, escapeHtml(text || href));
                // ![React](logo:react) is the React logo, inline.
                if (href.startsWith("logo:")) return logoImg(href.slice(5));
                const t = title ? ` title="${escapeHtml(title)}"` : "";
                return `<img src="${escapeHtml(href)}" alt="${escapeHtml(text)}"${t} class="doc-img" loading="lazy" decoding="async" />`;
            },

            codespan({ text }: Tokens.Codespan) {
                // marked gives the text as written: `<script>` would end the page.
                return `<code>${escapeHtml(text)}</code>`;
            },

            blockquote(this: any, { tokens }: Tokens.Blockquote) {
                let body = this.parser.parse(tokens);
                const m = /^<p>\[!(NOTE|TIP|WARNING|DANGER|IMPORTANT)\]\s*/.exec(body);
                if (!m) return `<blockquote>${body}</blockquote>\n`;
                body = "<p>" + body.slice(m[0].length);
                body = body.replace(/^<p>\s*<\/p>\n?/, "");
                const kind = m[1].toLowerCase();
                return `<aside class="doc-callout is-${kind}" role="note"><p class="doc-callout-title">${CALLOUTS[m[1]]}</p>${body}</aside>\n`;
            },

            table(this: any, token: Tokens.Table) {
                const cell = (c: Tokens.TableCell, tag: string) => {
                    const align = c.align ? ` style="text-align:${c.align}"` : "";
                    return `<${tag}${align}>${this.parser.parseInline(c.tokens)}</${tag}>`;
                };
                const head = `<tr>${token.header.map((c) => cell(c, "th")).join("")}</tr>`;
                const rows = token.rows.map((r) => `<tr>${r.map((c) => cell(c, "td")).join("")}</tr>`).join("");
                return `<div class="doc-table"><table><thead>${head}</thead><tbody>${rows}</tbody></table></div>\n`;
            },

            link(this: any, { href, title, tokens }: Tokens.Link) {
                const inner = this.parser.parseInline(tokens);
                if (untrusted) return userLink(href, inner);
                const external = /^https?:\/\//.test(href);
                const t = title ? ` title="${escapeHtml(title)}"` : "";
                const ext = external ? ' target="_blank" rel="noopener noreferrer"' : "";
                return `<a href="${escapeHtml(href)}"${t}${ext}>${inner}</a>`;
            },

            html({ text }: Tokens.HTML | Tokens.Tag) {
                return escapeHtml(text);
            },
        },
    });

    const html = await marked.parse(source);
    return { html, toc, sections: sections.filter((s) => s.heading || s.text.trim()) };
}

// A link a visitor wrote: web and mail addresses and pages of this site.
// Anything else (javascript:, data:, a relative path) is just its text.
function userLink(href: string, inner: string): string {
    // Browsers leave tabs and line ends out of a URL: "/<tab>/x" is another
    // site to them.
    href = href.replace(/[\t\r\n]/g, "");
    if (/^\/(?![/\\])/.test(href)) return `<a href="${escapeHtml(href)}">${inner}</a>`;
    if (/^mailto:/i.test(href)) return `<a href="${escapeHtml(href)}" rel="nofollow ugc">${inner}</a>`;
    if (!/^https?:\/\//i.test(href)) return inner;
    return `<a href="${escapeHtml(href)}" target="_blank" rel="nofollow ugc noopener noreferrer">${inner}</a>`;
}

/** Warm Shiki up at boot so the first docs request isn't the slow one. */
export function warmHighlighter() {
    void highlighter().catch((err) => console.error("[docs] Shiki failed to load:", err));
}
