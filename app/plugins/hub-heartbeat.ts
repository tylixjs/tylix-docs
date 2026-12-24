/**
 * Plugin: hub-heartbeat
 *
 * While the site runs, reports to the Ashmif Hub once a minute. /status here
 * and the Hub's own Status page show it. Needs HUB_API_KEY.
 *
 * Only `tylix start` reports. boot() also runs in dev, export and other
 * commands, and a beat from there would make a site that is down look fine.
 */

import { readFileSync } from "node:fs";
import { definePlugin, Log } from "@tylix/core";
import { startHeartbeat } from "../services/Hub.js";

let stop: (() => void) | null = null;

/** The Tylix version the site runs on; the Hub shows it next to the status. */
function tylixVersion(): string {
    try {
        return String(JSON.parse(readFileSync("node_modules/@tylix/core/package.json", "utf-8")).version);
    } catch {
        return "";
    }
}

export default definePlugin({
    name: "hub-heartbeat",

    boot() {
        if (stop || !process.argv.slice(2).includes("start")) return;

        const key = process.env.HUB_API_KEY ?? "";
        if (!key) {
            Log.warning("HUB_API_KEY is not set, so the Hub can't tell whether this site is up.");
            return;
        }
        stop = startHeartbeat({ key, version: tylixVersion(), warn: (message) => Log.warning(message) });
    },

    close() {
        stop?.();
        stop = null;
    },
});
