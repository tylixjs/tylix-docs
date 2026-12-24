import type { Schema, CreateTableBuilder } from "@tylix/shared";

export const up = async (schema: Schema) => {
    await schema.createTable("forum_topics", (table: CreateTableBuilder) => {
        table.increments("id");
        table.integer("user_id").notNullable().index();
        // One of the ids in app/services/Forum.ts.
        table.string("category", 40).notNullable();
        table.string("title", 160).notNullable();
        // Markdown, rendered when it is read.
        table.text("body").notNullable();
        table.integer("reply_count").notNullable().default(0);
        table.integer("solution_reply_id");
        table.boolean("pinned").notNullable().default(false);
        table.boolean("locked").notNullable().default(false);
        table.datetime("last_activity_at").notNullable();
        table.datetime("edited_at");
        table.timestamps();
        table.index(["pinned", "last_activity_at"]);
        table.index(["category", "last_activity_at"]);
    });
};

export const down = async (schema: Schema) => {
    await schema.dropTable("forum_topics");
};
