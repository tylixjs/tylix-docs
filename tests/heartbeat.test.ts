import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { startHeartbeat } from "../app/services/Hub.js";
import plugin from "../app/plugins/hub-heartbeat.js";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A Hub that answers with `status` and keeps what it was sent. */
async function fakeHub(status: () => number) {
    const beats: { path?: string; auth?: string; body: string }[] = [];
    const server = createServer((req, res) => {
        let body = "";
        req.on("data", (chunk) => (body += chunk));
        req.on("end", () => {
            beats.push({ path: req.url, auth: req.headers.authorization, body });
            res.statusCode = status();
            res.end();
        });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    return { beats, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, close: () => server.close() };
}

test("reports at once and then again, with the key, until it is stopped", async () => {
    const hub = await fakeHub(() => 204);
    const warnings: string[] = [];
    const stop = startHeartbeat({ url: hub.url, key: "hub_test", version: "3.3.2", everyMs: 40, warn: (m) => warnings.push(m) });
    await wait(220);
    stop();
    await wait(60);
    const sent = hub.beats.length;
    assert.ok(sent >= 2, `${sent} beats`);
    assert.deepEqual(hub.beats[0], { path: "/api/v1/ingest/heartbeat", auth: "Bearer hub_test", body: '{"version":"3.3.2"}' });
    await wait(120);
    assert.equal(hub.beats.length, sent);
    assert.deepEqual(warnings, []);
    hub.close();
});

test("a refused key is logged once, not every minute", async () => {
    const hub = await fakeHub(() => 401);
    const warnings: string[] = [];
    const stop = startHeartbeat({ url: hub.url, key: "old", version: "", everyMs: 30, warn: (m) => warnings.push(m) });
    await wait(200);
    stop();
    assert.ok(hub.beats.length >= 2);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /HUB_API_KEY/);
    hub.close();
});

test("a Hub that can't be reached doesn't stop the site", async () => {
    const warnings: string[] = [];
    const stop = startHeartbeat({ url: "http://127.0.0.1:1", key: "k", version: "", everyMs: 30, warn: (m) => warnings.push(m) });
    await wait(150);
    stop();
    assert.equal(warnings.length, 1);
});

test("only tylix start reports", async () => {
    const real = globalThis.fetch;
    const argv = process.argv;
    const key = process.env.HUB_API_KEY;
    let calls = 0;
    globalThis.fetch = (async () => {
        calls++;
        return new Response(null, { status: 204 });
    }) as typeof fetch;
    process.env.HUB_API_KEY = "hub_test";
    try {
        for (const [command, expected] of [["dev", 0], ["routes:types", 0], ["start", 1]] as const) {
            process.argv = [argv[0], "tylix", command];
            calls = 0;
            await plugin.boot?.();
            await wait(20);
            await plugin.close?.();
            assert.equal(calls, expected, command);
        }
    } finally {
        globalThis.fetch = real;
        process.argv = argv;
        if (key === undefined) delete process.env.HUB_API_KEY;
        else process.env.HUB_API_KEY = key;
    }
});
