import { Model } from "@tylix/orm";

export interface ForumTopicRow {
    id: number;
    user_id: number;
    category: string;
    title: string;
    body: string;
    reply_count: number;
    solution_reply_id: number | null;
    pinned: boolean | number;
    locked: boolean | number;
    last_activity_at: string | Date;
    edited_at: string | Date | null;
    created_at: string | Date;
    updated_at: string | Date;
}

export class ForumTopic extends Model {
    static table = "forum_topics";
    static fillable = [
        "user_id",
        "category",
        "title",
        "body",
        "solution_reply_id",
        "pinned",
        "locked",
        "last_activity_at",
        "edited_at",
    ];
}
