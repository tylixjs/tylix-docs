/**
 * Markdown visitors write (the forum), rendered to HTML.
 *
 *   checkUserMarkdown(source)    before saving: throws MarkdownTooComplex
 *   renderUserMarkdown(source)   to show it: { html, text }, never throws
 *
 * It looks like the docs (app/services/Markdown.ts, `untrusted: true`) but
 * runs in a worker thread with a time limit. A few thousand characters of
 * unlucky brackets or stars can keep a Markdown parser or a highlighter busy
 * for a minute, and on the main thread the whole site would wait for it. A
 * text over the limit isn't accepted, so what is stored renders quickly. The
 * most recent results are kept, because a topic is read far more than written.
 */

import { createHash } from "node:crypto";
import { Worker } from "node:worker_threads";
import { escapeHtml } from "./Markdown.js";

export interface UserMarkdown {
    html: string;
    /** The text without markup, for a page's description. */
    text: string;
}

/** The text takes too long to format. The visitor can make it simpler. */
export class MarkdownTooComplex extends Error {}
/** The server can't render now (busy, or the worker crashed). */
export class MarkdownUnavailable extends Error {}

const TIMEOUT_MS = 2000;
const START_TIMEOUT_MS = 30_000;
const MAX_QUEUE = 500;
const CACHE_SIZE = 1000;
const RETRY_MS = 5 * 60_000;
const WORKER_URL = new URL("./forum/markdownWorker.mjs", import.meta.url);

type Job = { id: number; source: string; resolve: (r: UserMarkdown) => void; reject: (e: Error) => void };
type Reply = { ready?: true; id?: number; result?: UserMarkdown; error?: string };

let worker: Worker | null = null;
let ready = false;
let current: Job | null = null;
let timer: NodeJS.Timeout | undefined;
const queue: Job[] = [];
let nextId = 1;

function finish(settle: (job: Job) => void) {
    clearTimeout(timer);
    const job = current;
    current = null;
    if (job) settle(job);
    pump();
}

// Stops the worker; the next job starts a new one.
function drop(w: Worker, error: Error) {
    if (worker !== w) return;
    worker = null;
    ready = false;
    void w.terminate();
    finish((job) => job.reject(error));
}

function spawn(): Worker {
    const w = new Worker(WORKER_URL, { resourceLimits: { maxOldGenerationSizeMb: 256 } });
    w.on("message", (reply: Reply) => {
        if (worker !== w) return;
        if (reply.ready) {
            ready = true;
            clearTimeout(timer);
            return send(w);
        }
        if (!current || reply.id !== current.id) return;
        finish((job) => (reply.result ? job.resolve(reply.result) : job.reject(new MarkdownTooComplex(reply.error ?? "It can't be formatted."))));
    });
    w.on("error", (err) => {
        console.error("[forum] Markdown worker crashed:", err);
        drop(w, new MarkdownUnavailable("The Markdown renderer stopped."));
    });
    w.on("exit", () => drop(w, new MarkdownUnavailable("The Markdown renderer stopped.")));
    // Last: adding a "message" listener makes the worker keep the process
    // alive again.
    w.unref();
    return w;
}

function send(w: Worker) {
    if (!current) return;
    timer = setTimeout(() => drop(w, new MarkdownTooComplex(`It took longer than ${TIMEOUT_MS} ms to format.`)), TIMEOUT_MS);
    w.postMessage({ id: current.id, source: current.source });
}

function pump() {
    if (current || queue.length === 0) return;
    current = queue.shift()!;
    if (worker && ready) return send(worker);
    if (!worker) {
        const w = (worker = spawn());
        timer = setTimeout(() => drop(w, new MarkdownUnavailable("The Markdown renderer didn't start.")), START_TIMEOUT_MS);
    }
}

function render(source: string): Promise<UserMarkdown> {
    if (queue.length >= MAX_QUEUE) return Promise.reject(new MarkdownUnavailable("Too many texts are waiting."));
    return new Promise((resolve, reject) => {
        queue.push({ id: nextId++, source, resolve, reject });
        pump();
    });
}

const cache = new Map<string, { value: Promise<UserMarkdown>; until: number }>();

function cached(source: string): Promise<UserMarkdown> {
    const key = createHash("sha256").update(source).digest("base64");
    const hit = cache.get(key);
    if (hit && hit.until > Date.now()) {
        cache.delete(key); // back in as the newest
        cache.set(key, hit);
        return hit.value;
    }
    const entry = { value: render(source), until: Infinity };
    cache.set(key, entry);
    if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value!);
    entry.value.catch((err) => {
        // A text that is too complex stays so; other failures are worth a new try.
        if (err instanceof MarkdownTooComplex) entry.until = Date.now() + RETRY_MS;
        else if (cache.get(key) === entry) cache.delete(key);
    });
    return entry.value;
}

export async function checkUserMarkdown(source: string): Promise<UserMarkdown> {
    return cached(source);
}

export async function renderUserMarkdown(source: string): Promise<UserMarkdown> {
    try {
        return await cached(source);
    } catch (err) {
        console.warn("[forum] Shown as plain text:", err instanceof Error ? err.message : err);
        return { html: `<p style="white-space:pre-wrap">${escapeHtml(source)}</p>`, text: source.replace(/\s+/g, " ").trim() };
    }
}

/** Starts the renderer (about two seconds) before the first text needs it. */
export function warmUserMarkdown() {
    void cached("").catch(() => {});
}
