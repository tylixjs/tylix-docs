// What the forum accepts. The routes check requests with these schemas, and
// the forms on the forum pages take their rules from the routes.
import { required, isString, isInteger, isBoolean, nullable, minLength, maxLength, oneOf, withMessage } from "@tylix/shared/validation";

export const CATEGORY_IDS = ["help", "show", "ideas", "announcements"] as const;

// A TEXT column in MySQL holds 65,535 bytes, and a character takes up to 3.
export const MAX_BODY = 20_000;

// Spaces and invisible characters are not text.
const notBlank = (message: string) => (value: unknown) =>
    typeof value === "string" && value.replace(/[\s\p{C}\p{Z}]/gu, "") === "" ? message : null;

const body = [
    withMessage(required, "Write something first."),
    isString,
    maxLength(MAX_BODY, `Keep it under ${MAX_BODY.toLocaleString("en-US")} characters.`),
    notBlank("Write something first."),
];

export const topicSchema = {
    title: [
        withMessage(required, "Give your topic a title."),
        isString,
        minLength(8, "Use at least 8 characters, so people can tell what it's about."),
        maxLength(140, "Keep the title under 140 characters."),
        notBlank("Give your topic a title."),
    ],
    category: [withMessage(required, "Choose a category."), oneOf(CATEGORY_IDS, "Choose a category.")],
    body,
};

export const replySchema = { body };

export const solutionSchema = { reply_id: [nullable, isInteger] };

export const moderationSchema = {
    pinned: [nullable, isBoolean],
    locked: [nullable, isBoolean],
    category: [nullable, oneOf(CATEGORY_IDS, "Choose a category.")],
};

export const nameSchema = {
    name: [
        withMessage(required, "Enter a name."),
        isString,
        minLength(2, "Use at least 2 characters."),
        maxLength(40, "Keep it under 40 characters."),
        notBlank("Enter a name."),
    ],
};
