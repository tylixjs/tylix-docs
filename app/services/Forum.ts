/**
 * The forum: topics with replies, in four categories.
 *
 * Reading is public. Writing takes an account with a verified email address.
 * Authors edit and delete their own posts and mark the reply that solved
 * their question. Moderators (FORUM_MODERATORS in .env: the email addresses
 * of their accounts, separated by commas) also pin, lock, move and delete.
 *
 * Who may do what is decided here, not in the controller or the pages. An
 * email address never leaves this file: visitors see names.
 */

import type { DatabaseAdapter, QueryBuilder } from "@tylix/orm";
import { ForumReply, type ForumReplyRow } from "../models/ForumReply.js";
import { ForumTopic, type ForumTopicRow } from "../models/ForumTopic.js";
import { User, type UserAttributes } from "../models/User.js";
import { slugify } from "./Markdown.js";
import { checkUserMarkdown, MarkdownTooComplex, renderUserMarkdown } from "./UserMarkdown.js";

export interface Category {
    id: string;
    name: string;
    description: string;
    /** Only moderators start topics here. */
    staffOnly: boolean;
}

export const CATEGORIES: Category[] = [
    { id: "help", name: "Help", description: "Questions about building with Tylix.", staffOnly: false },
    { id: "show", name: "Show and tell", description: "Apps, packages and articles you made.", staffOnly: false },
    { id: "ideas", name: "Ideas", description: "What Tylix could do better.", staffOnly: false },
    { id: "announcements", name: "Announcements", description: "Releases and news from the Tylix team.", staffOnly: true },
];

export const TOPICS_PER_PAGE = 20;
export const REPLIES_PER_PAGE = 30;
const MAX_PAGE = 1000;
const MAX_MATCHES = 500;

/** A request the forum refuses: the status to answer with, and a message for the person. */
export class ForumError extends Error {
    constructor(public status: number, message: string, public field?: string) {
        super(message);
    }
}

export interface Viewer {
    id: number;
    name: string;
    moderator: boolean;
}

interface Author {
    id: number | null;
    name: string;
    moderator: boolean;
}

// --- People ---------------------------------------------------------------

function isModerator(user: Pick<UserAttributes, "email" | "email_verified_at">): boolean {
    const emails = (process.env.FORUM_MODERATORS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
    return Boolean(user.email_verified_at) && emails.includes(String(user.email).toLowerCase());
}

/** The signed-in person, or a ForumError when their account may not post. */
export async function viewerFor(userId: number): Promise<Viewer> {
    const user = await User.find(userId);
    if (!user) throw new ForumError(401, "Log in first.");
    if (!User.isEmailVerified(user)) throw new ForumError(403, "Verify your email address first. The link is in the email we sent you.");
    return { id: user.id, name: displayName(user), moderator: isModerator(user) };
}

async function authorsOf(rows: { user_id: number }[]): Promise<Map<number, Author>> {
    const ids = [...new Set(rows.map((r) => r.user_id))];
    if (ids.length === 0) return new Map();
    const users = (await User.query().select("id", "name", "email", "email_verified_at").whereIn("id", ids).get()) as unknown as UserAttributes[];
    return new Map(users.map((u) => [u.id, { id: u.id, name: displayName(u), moderator: isModerator(u) }]));
}

// Names from sign-up and from GitHub or Google are kept as they were typed.
const displayName = (user: Pick<UserAttributes, "name">) => oneLine(String(user.name ?? "")).slice(0, 60) || "Member";

const FORMER_MEMBER: Author = { id: null, name: "Former member", moderator: false };

export async function rename(viewer: Viewer, name: string): Promise<Viewer> {
    const clean = oneLine(name);
    await User.update(viewer.id, { name: clean });
    return { ...viewer, name: clean };
}

// --- Reading --------------------------------------------------------------

const iso = (value: string | Date | null) => (value ? new Date(value).toISOString() : null);

// One line, without control characters or the ones that reverse the text after them.
function oneLine(text: string): string {
    return text.replace(/[\p{Cc}\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu, " ").replace(/\s+/g, " ").trim();
}

export function topicPath(topic: { id: number; title: string }): string {
    const slug = slugify(topic.title).slice(0, 60).replace(/-+$/, "");
    return `/forum/${topic.id}${slug ? `-${slug}` : ""}`;
}

function topicSummary(row: ForumTopicRow, authors: Map<number, Author>) {
    return {
        id: row.id,
        url: topicPath(row),
        title: row.title,
        category: row.category,
        author: authors.get(row.user_id) ?? FORMER_MEMBER,
        replies: Number(row.reply_count),
        solved: row.solution_reply_id !== null,
        pinned: Boolean(row.pinned),
        locked: Boolean(row.locked),
        created_at: iso(row.created_at),
        last_activity_at: iso(row.last_activity_at),
    };
}

const SUMMARY_COLUMNS = ["id", "user_id", "category", "title", "reply_count", "solution_reply_id", "pinned", "locked", "last_activity_at", "created_at"];

export interface TopicQuery {
    category?: string;
    filter?: string;
    q?: string;
    page?: number;
}

const clampPage = (page: unknown, last = MAX_PAGE) => Math.min(Math.max(1, Math.trunc(Number(page)) || 1), Math.max(1, last));

// The ids of the newest topics with the text in their title or body.
async function matching(q: string): Promise<number[]> {
    // % and _ stand for any text in LIKE, and \ escapes: here each is any one character.
    const pattern = `%${q.replace(/[%_\\]/g, "_")}%`;
    const find = (field: string) => ForumTopic.query().select("id").where(field, "LIKE", pattern).orderBy("id", "DESC").limit(MAX_MATCHES).get();
    const rows = (await Promise.all([find("title"), find("body")])).flat();
    return [...new Set(rows.map((r) => Number(r.id)))];
}

export async function listTopics({ category, filter, q, page }: TopicQuery) {
    const text = (q ?? "").trim().slice(0, 100);
    const ids = text ? await matching(text) : null;
    const scope = (): QueryBuilder<Record<string, unknown>> => {
        const query = ForumTopic.query();
        if (ids) query.whereIn("id", ids);
        if (category) query.where("category", category);
        if (filter === "unanswered") query.where("reply_count", 0);
        if (filter === "solved") query.whereNotNull("solution_reply_id");
        return query;
    };
    const total = ids && ids.length === 0 ? 0 : await scope().count();
    const pages = Math.max(1, Math.ceil(total / TOPICS_PER_PAGE));
    const current = clampPage(page, pages);
    const rows = total === 0 ? [] : ((await scope()
        .select(SUMMARY_COLUMNS)
        .orderBy("pinned", "DESC")
        .orderBy("last_activity_at", "DESC")
        .orderBy("id", "DESC")
        .limit(TOPICS_PER_PAGE)
        .offset((current - 1) * TOPICS_PER_PAGE)
        .get()) as unknown as ForumTopicRow[]);
    const authors = await authorsOf(rows);
    return { topics: rows.map((row) => topicSummary(row, authors)), total, page: current, pages };
}

async function findTopic(id: number): Promise<ForumTopicRow> {
    const topic = Number.isSafeInteger(id) && id > 0 && id < 2 ** 31 ? await ForumTopic.find(id) : null;
    if (!topic) throw new ForumError(404, "That topic doesn't exist, or it was deleted.");
    return topic as unknown as ForumTopicRow;
}

async function findReply(id: number): Promise<{ reply: ForumReplyRow; topic: ForumTopicRow }> {
    const reply = Number.isSafeInteger(id) && id > 0 && id < 2 ** 31 ? ((await ForumReply.find(id)) as unknown as ForumReplyRow | null) : null;
    if (!reply) throw new ForumError(404, "That reply doesn't exist, or it was deleted.");
    return { reply, topic: await findTopic(reply.topic_id) };
}

/** The page of a topic a reply is on. */
async function pageOfReply(topicId: number, replyId: number): Promise<number> {
    const before = await ForumReply.query().where("topic_id", topicId).where("id", "<", replyId).count();
    return Math.floor(before / REPLIES_PER_PAGE) + 1;
}

export async function showTopic(id: number, page: unknown) {
    const topic = await findTopic(id);
    const total = await ForumReply.query().where("topic_id", topic.id).count();
    const pages = Math.max(1, Math.ceil(total / REPLIES_PER_PAGE));
    const current = clampPage(page, pages);
    const replies = (await ForumReply.query()
        .where("topic_id", topic.id)
        .orderBy("id", "ASC")
        .limit(REPLIES_PER_PAGE)
        .offset((current - 1) * REPLIES_PER_PAGE)
        .get()) as unknown as ForumReplyRow[];
    const [authors, body, solutionPage, ...bodies] = await Promise.all([
        authorsOf([topic, ...replies]),
        renderUserMarkdown(topic.body),
        topic.solution_reply_id === null ? null : pageOfReply(topic.id, topic.solution_reply_id),
        ...replies.map((r) => renderUserMarkdown(r.body)),
    ]);
    return {
        ...topicSummary(topic, authors),
        body: topic.body,
        html: body.html,
        excerpt: body.text.length > 160 ? `${body.text.slice(0, 157).trimEnd()}…` : body.text,
        edited_at: iso(topic.edited_at),
        solution: topic.solution_reply_id === null ? null : { id: topic.solution_reply_id, page: solutionPage },
        posts: replies.map((reply, i) => ({
            id: reply.id,
            author: authors.get(reply.user_id) ?? FORMER_MEMBER,
            body: reply.body,
            html: bodies[i].html,
            solution: reply.id === topic.solution_reply_id,
            created_at: iso(reply.created_at),
            edited_at: iso(reply.edited_at),
        })),
        page: current,
        pages,
    };
}

// --- Writing --------------------------------------------------------------

function checkOwn(viewer: Viewer, row: { user_id: number }, topic: ForumTopicRow) {
    if (viewer.moderator) return;
    if (row.user_id !== viewer.id) throw new ForumError(403, "Only the author can change this.");
    if (topic.locked) throw new ForumError(403, "This topic is locked.");
}

function checkCategory(viewer: Viewer, id: string) {
    const category = CATEGORIES.find((c) => c.id === id);
    if (!category) throw new ForumError(422, "Choose a category.", "category");
    if (category.staffOnly && !viewer.moderator) throw new ForumError(422, `Only the Tylix team posts in ${category.name}.`, "category");
}

// Refuses a text that can't be formatted in time, so every stored one can.
async function checkBody(source: string): Promise<string> {
    const body = source.replace(/\r\n?/g, "\n").replace(/\0/g, "").trim();
    try {
        await checkUserMarkdown(body);
    } catch (err) {
        if (!(err instanceof MarkdownTooComplex)) throw new ForumError(503, "Your text can't be checked right now. Try again in a moment.");
        throw new ForumError(422, "This text is too complex to format. Take out long rows of symbols, or make it shorter.", "body");
    }
    return body;
}

const database = () => ForumTopic.getAdapter() as DatabaseAdapter;
const now = () => new Date().toISOString();

// Counted from the replies, not added up, so two at once can't leave it wrong.
async function recount(topicId: number, lastActivityAt: string) {
    await database().run(
        "UPDATE forum_topics SET reply_count = (SELECT COUNT(*) FROM forum_replies WHERE topic_id = ?), last_activity_at = ? WHERE id = ?",
        [topicId, lastActivityAt, topicId],
    );
}

export async function createTopic(viewer: Viewer, input: { title: string; category: string; body: string }) {
    checkCategory(viewer, input.category);
    const body = await checkBody(input.body);
    const topic = (await ForumTopic.create({
        user_id: viewer.id,
        category: input.category,
        title: oneLine(input.title),
        body,
        last_activity_at: now(),
    })) as unknown as ForumTopicRow;
    return { id: topic.id, url: topicPath(topic) };
}

export async function updateTopic(viewer: Viewer, id: number, input: { title: string; category: string; body: string }) {
    const topic = await findTopic(id);
    checkOwn(viewer, topic, topic);
    // Staying in a category is always fine; moving into one takes the right to post there.
    if (input.category !== topic.category) checkCategory(viewer, input.category);
    const body = await checkBody(input.body);
    const title = oneLine(input.title);
    const edited = body !== topic.body || title !== topic.title;
    const updated = (await ForumTopic.update(topic.id, { title, category: input.category, body, ...(edited && { edited_at: now() }) })) as unknown as ForumTopicRow;
    return { id: updated.id, url: topicPath(updated) };
}

export async function deleteTopic(viewer: Viewer, id: number) {
    const topic = await findTopic(id);
    checkOwn(viewer, topic, topic);
    // Other people's answers are theirs.
    if (!viewer.moderator && Number(topic.reply_count) > 0) {
        throw new ForumError(409, "People have replied, so this topic stays. You can still edit it.");
    }
    const remove = async () => {
        await ForumReply.query().where("topic_id", topic.id).delete();
        await ForumTopic.delete(topic.id);
    };
    const db = database();
    await (db.transaction ? db.transaction(remove) : remove());
}

export async function addReply(viewer: Viewer, topicId: number, source: string) {
    const topic = await findTopic(topicId);
    if (topic.locked && !viewer.moderator) throw new ForumError(403, "This topic is locked.");
    const body = await checkBody(source);
    const reply = (await ForumReply.create({ topic_id: topic.id, user_id: viewer.id, body })) as unknown as ForumReplyRow;
    await recount(topic.id, now());
    return { id: reply.id, page: await pageOfReply(topic.id, reply.id) };
}

export async function updateReply(viewer: Viewer, id: number, source: string) {
    const { reply, topic } = await findReply(id);
    checkOwn(viewer, reply, topic);
    const body = await checkBody(source);
    if (body !== reply.body) await ForumReply.update(reply.id, { body, edited_at: now() });
    return { id: reply.id };
}

export async function deleteReply(viewer: Viewer, id: number) {
    const { reply, topic } = await findReply(id);
    checkOwn(viewer, reply, topic);
    await ForumReply.delete(reply.id);
    await ForumTopic.updateWhere({ id: topic.id, solution_reply_id: reply.id }, { solution_reply_id: null });
    const last = (await ForumReply.query().where("topic_id", topic.id).orderBy("id", "DESC").first()) as unknown as ForumReplyRow | null;
    await recount(topic.id, iso(last ? last.created_at : topic.created_at)!);
}

export async function markSolution(viewer: Viewer, topicId: number, replyId: number | null) {
    const topic = await findTopic(topicId);
    checkOwn(viewer, topic, topic);
    if (replyId !== null) {
        const { reply } = await findReply(replyId);
        if (reply.topic_id !== topic.id) throw new ForumError(422, "That reply belongs to another topic.");
    }
    await ForumTopic.update(topic.id, { solution_reply_id: replyId });
}

export async function moderate(viewer: Viewer, topicId: number, input: { pinned?: boolean | null; locked?: boolean | null; category?: string | null }) {
    if (!viewer.moderator) throw new ForumError(403, "Only moderators can do that.");
    const topic = await findTopic(topicId);
    const changes = Object.fromEntries(Object.entries(input).filter(([, value]) => value !== null && value !== undefined));
    if (Object.keys(changes).length > 0) await ForumTopic.update(topic.id, changes);
}
