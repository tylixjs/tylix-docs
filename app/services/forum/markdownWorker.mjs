// The worker thread behind app/services/UserMarkdown.ts. It loads the site's
// own Markdown renderer (TypeScript, so tsx first, as `tylix start` does) and
// renders one text per message.
import { readFile } from "node:fs/promises";
import { parentPort } from "node:worker_threads";
import { register } from "tsx/esm/api";

register();
const { renderMarkdown } = await import("../Markdown.ts");
// Grammars load as they are first used, which is slow, and a line that takes
// too long loses its colours: use the common ones now.
for (const page of ["templates", "js/database", "installation"]) {
    const source = await readFile(new URL(`../../../content/docs/${page}.md`, import.meta.url), "utf8").catch(() => "```tyx\npage Home\n```");
    await renderMarkdown(source);
}
parentPort.postMessage({ ready: true });

parentPort.on("message", async ({ id, source }) => {
    try {
        const { html, sections } = await renderMarkdown(source, { untrusted: true });
        const text = sections.map((s) => s.text).join(" ").replace(/\s+/g, " ").trim();
        parentPort.postMessage({ id, result: { html, text } });
    } catch (err) {
        parentPort.postMessage({ id, error: err instanceof Error ? err.message.split("\n")[0] : String(err) });
    }
});
