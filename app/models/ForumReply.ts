import { Model } from "@tylix/orm";

export interface ForumReplyRow {
    id: number;
    topic_id: number;
    user_id: number;
    body: string;
    edited_at: string | Date | null;
    created_at: string | Date;
    updated_at: string | Date;
}

export class ForumReply extends Model {
    static table = "forum_replies";
    static fillable = ["topic_id", "user_id", "body", "edited_at"];
}
