import type { Schema, CreateTableBuilder } from "@tylix/shared";

export const up = async (schema: Schema) => {
    await schema.createTable("forum_replies", (table: CreateTableBuilder) => {
        table.increments("id");
        table.integer("topic_id").notNullable().index();
        table.integer("user_id").notNullable().index();
        table.text("body").notNullable();
        table.datetime("edited_at");
        table.timestamps();
    });
};

export const down = async (schema: Schema) => {
    await schema.dropTable("forum_replies");
};
