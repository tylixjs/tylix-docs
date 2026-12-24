/**
 * Controller: ForumController
 *
 *   GET    /api/forum/topics?category=&filter=&q=&page=   a page of topics, and the categories
 *   GET    /api/forum/topics/:id?page=                    a topic and a page of its replies
 *   GET    /api/auth/viewer                               who is signed in, or null
 *
 * For signed-in people (app/routes/web.ts):
 *
 *   POST   /api/forum/topics              { title, category, body }
 *   PUT    /api/forum/topics/:id          { title, category, body }
 *   DELETE /api/forum/topics/:id
 *   POST   /api/forum/topics/:id/replies  { body }
 *   POST   /api/forum/topics/:id/solution { reply_id: number or null }
 *   POST   /api/forum/topics/:id/moderate { pinned, locked, category }   moderators
 *   PUT    /api/forum/replies/:id         { body }
 *   DELETE /api/forum/replies/:id
 *   POST   /api/forum/preview             { body }
 *   PUT    /api/forum/me                  { name }
 *
 * The rules (who may do what) are in app/services/Forum.ts.
 */

import { createRateLimiter, type TylixRequest, type TylixResponse } from "@tylix/core";
import type { Validated } from "@tylix/shared/validation";
import { ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE } from "@tylix/auth";
import * as forum from "../services/Forum.js";
import { ForumError, type Viewer } from "../services/Forum.js";
import { checkUserMarkdown, MarkdownTooComplex, warmUserMarkdown } from "../services/UserMarkdown.js";
import type { moderationSchema, nameSchema, replySchema, solutionSchema, topicSchema } from "../validators/ForumValidator.js";

type Limiter = (key: string) => Promise<{ allowed: boolean; retryAfterSeconds: number }>;
const limiter = (name: string, max: number, minutes: number) =>
    createRateLimiter({ name: `forum-${name}`, max, windowMs: minutes * 60_000, store: "shared" }) as Limiter;

const LIMITS = {
    topic: limiter("topic", 5, 60),
    reply: limiter("reply", 20, 10),
    edit: limiter("edit", 60, 10),
    preview: limiter("preview", 60, 10),
    name: limiter("name", 5, 60),
};
// Reading, per address and process: a search reads every topic's text.
const readLimit = createRateLimiter({ max: 240, windowMs: 60_000 }) as (key: string) => { allowed: boolean; retryAfterSeconds: number };

function clientKey(req: TylixRequest): string {
    const ip = Reflect.get(req, "ip");
    return typeof ip === "string" && ip ? ip : String(req.socket?.remoteAddress ?? "unknown");
}

function tooMany(res: TylixResponse, seconds: number) {
    res.setHeader("Retry-After", String(seconds));
    const wait = seconds < 90 ? `${seconds} seconds` : `${Math.ceil(seconds / 60)} minutes`;
    return res.status(429).json({ error: `That's a lot at once. Try again in ${wait}.` });
}

// The body as validated() left it: checked, and only the schema's fields.
type Topic = Validated<typeof topicSchema>;
type Reply = Validated<typeof replySchema>;

const text = (value: unknown) => (typeof value === "string" ? value : "");
const userId = (req: TylixRequest) => Number((req.user as { userId: number }).userId);
const idOf = (req: TylixRequest) => (/^\d{1,10}$/.test(req.params.id ?? "") ? Number(req.params.id) : NaN);

// Answers a ForumError with its status and message; anything else is a bug and goes on.
async function answer(res: TylixResponse, work: () => Promise<unknown>) {
    try {
        return await work();
    } catch (err) {
        if (!(err instanceof ForumError)) throw err;
        return res.status(err.status).json(err.field ? { errors: { [err.field]: [err.message] } } : { error: err.message });
    }
}

export class ForumController {
    async index(req: TylixRequest, res: TylixResponse) {
        const verdict = readLimit(clientKey(req));
        if (!verdict.allowed) return tooMany(res, verdict.retryAfterSeconds);
        const { category, filter, q, page } = req.query ?? {};
        // A topic is what most people open next.
        warmUserMarkdown();
        const data = await forum.listTopics({ category: text(category), filter: text(filter), q: text(q), page: Number(page) });
        return res.json({ ...data, categories: forum.CATEGORIES });
    }

    async show(req: TylixRequest, res: TylixResponse) {
        const verdict = readLimit(clientKey(req));
        if (!verdict.allowed) return tooMany(res, verdict.retryAfterSeconds);
        return answer(res, async () => res.json({ ...(await forum.showTopic(idOf(req), req.query?.page)), categories: forum.CATEGORIES }));
    }

    // Under /api/auth, where the browser also sends the refresh cookie. So a
    // visitor without a session gets a plain null, and one whose access token
    // ran out gets the 401 that makes useApi refresh it.
    viewer(auth: (handler: (req: TylixRequest, res: TylixResponse) => unknown) => (req: TylixRequest, res: TylixResponse) => unknown) {
        const signedIn = auth(async (req, res) => {
            try {
                return res.json({ user: await forum.viewerFor(userId(req)) });
            } catch (err) {
                if (!(err instanceof ForumError)) throw err;
                return res.json({ user: null });
            }
        });
        return (req: TylixRequest, res: TylixResponse) => {
            res.setHeader("Cache-Control", "no-store");
            const cookies = req.cookies ?? {};
            const maybe = cookies[ACCESS_TOKEN_COOKIE] || cookies[REFRESH_TOKEN_COOKIE] || req.headers.authorization;
            return maybe ? signedIn(req, res) : res.json({ user: null });
        };
    }

    // One signed-in request that changes something: the limit, the person, the work.
    private write(req: TylixRequest, res: TylixResponse, limit: Limiter, work: (viewer: Viewer) => Promise<unknown>) {
        return answer(res, async () => {
            const viewer = await forum.viewerFor(userId(req));
            const verdict = await limit(String(viewer.id));
            if (!verdict.allowed && !viewer.moderator) return tooMany(res, verdict.retryAfterSeconds);
            return work(viewer);
        });
    }

    async store(req: TylixRequest, res: TylixResponse) {
        return this.write(req, res, LIMITS.topic, async (viewer) => res.status(201).json(await forum.createTopic(viewer, req.body as Topic)));
    }

    async update(req: TylixRequest, res: TylixResponse) {
        return this.write(req, res, LIMITS.edit, async (viewer) => res.json(await forum.updateTopic(viewer, idOf(req), req.body as Topic)));
    }

    async destroy(req: TylixRequest, res: TylixResponse) {
        return this.write(req, res, LIMITS.edit, async (viewer) => {
            await forum.deleteTopic(viewer, idOf(req));
            return res.status(204).send();
        });
    }

    async reply(req: TylixRequest, res: TylixResponse) {
        return this.write(req, res, LIMITS.reply, async (viewer) => res.status(201).json(await forum.addReply(viewer, idOf(req), (req.body as Reply).body)));
    }

    async updateReply(req: TylixRequest, res: TylixResponse) {
        return this.write(req, res, LIMITS.edit, async (viewer) => res.json(await forum.updateReply(viewer, idOf(req), (req.body as Reply).body)));
    }

    async destroyReply(req: TylixRequest, res: TylixResponse) {
        return this.write(req, res, LIMITS.edit, async (viewer) => {
            await forum.deleteReply(viewer, idOf(req));
            return res.status(204).send();
        });
    }

    async solution(req: TylixRequest, res: TylixResponse) {
        return this.write(req, res, LIMITS.edit, async (viewer) => {
            await forum.markSolution(viewer, idOf(req), (req.body as Validated<typeof solutionSchema>).reply_id ?? null);
            return res.json({ ok: true });
        });
    }

    async moderate(req: TylixRequest, res: TylixResponse) {
        return this.write(req, res, LIMITS.edit, async (viewer) => {
            await forum.moderate(viewer, idOf(req), req.body as Validated<typeof moderationSchema>);
            return res.json({ ok: true });
        });
    }

    async preview(req: TylixRequest, res: TylixResponse) {
        return this.write(req, res, LIMITS.preview, async () => {
            try {
                return res.json({ html: (await checkUserMarkdown((req.body as Reply).body)).html });
            } catch (err) {
                if (!(err instanceof MarkdownTooComplex)) throw new ForumError(503, "The preview isn't available right now.");
                throw new ForumError(422, "This text is too complex to format.", "body");
            }
        });
    }

    async rename(req: TylixRequest, res: TylixResponse) {
        return this.write(req, res, LIMITS.name, async (viewer) => res.json({ user: await forum.rename(viewer, (req.body as Validated<typeof nameSchema>).name) }));
    }
}
