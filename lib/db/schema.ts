import { sql } from "drizzle-orm";
import {
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

import type { DocContent } from "@/lib/editor/content";

/**
 * Six tables. A document's current content lives on `documents`; `document_versions` keeps
 * the states worth going back to, grouped into editing sessions so history stays readable.
 */

const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();

export const users = pgTable("users", {
  id: uuid().primaryKey().defaultRandom(),
  /** Always stored lower-cased and trimmed, so lookups can use plain equality. */
  email: text().notNull().unique(),
  name: text().notNull(),
  passwordHash: text().notNull(),
  createdAt: createdAt(),
});

export const sessions = pgTable(
  "sessions",
  {
    /** SHA-256 of the cookie's token. A database leak gives no usable session. */
    id: text().primaryKey(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.userId)],
);

/**
 * Failed sign-ins, keyed by a hash of email and IP address together: enough to slow password
 * guessing, without storing either in the clear or letting a stranger lock someone out.
 */
export const signInFailures = pgTable(
  "sign_in_failures",
  {
    id: uuid().primaryKey().defaultRandom(),
    key: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.key, t.createdAt)],
);

export const documents = pgTable(
  "documents",
  {
    id: uuid().primaryKey().defaultRandom(),
    ownerId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text().notNull(),
    /** ProseMirror JSON, checked against the editor's schema before it is stored. */
    content: jsonb().$type<DocContent>().notNull(),
    /** The first words of the text, for the document list. Derived from content on save. */
    excerpt: text().notNull().default(""),
    /** Goes up by one on every content save. A save names the revision it started from. */
    revision: integer().notNull().default(1),
    updatedBy: uuid().references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: createdAt(),
  },
  (t) => [index().on(t.ownerId, t.updatedAt.desc())],
);

export const shareRole = pgEnum("share_role", ["editor", "viewer"]);

export const documentShares = pgTable(
  "document_shares",
  {
    documentId: uuid()
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: shareRole().notNull(),
    createdBy: uuid().references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.documentId, t.userId] }), index().on(t.userId)],
);

export const versionReason = pgEnum("version_reason", ["edit", "import", "restore"]);

export const documentVersions = pgTable(
  "document_versions",
  {
    id: uuid().primaryKey().defaultRandom(),
    documentId: uuid()
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    /** The document revision this version holds. A session's row moves forward as it grows. */
    revision: integer().notNull(),
    title: text().notNull(),
    content: jsonb().$type<DocContent>().notNull(),
    reason: versionReason().notNull(),
    /** For imports, the file name. For restores, when the restored version was made. */
    detail: text(),
    createdBy: uuid().references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: createdAt(),
  },
  (t) => [index().on(t.documentId, t.updatedAt.desc())],
);

export const commentThreads = pgTable(
  "comment_threads",
  {
    /** Chosen by the browser, so the anchor can be placed in the text as the thread is made. */
    id: uuid().primaryKey(),
    documentId: uuid()
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    /** The words commented on, as they were, for when the text has since changed or gone. */
    quote: text().notNull(),
    createdBy: uuid().references(() => users.id, { onDelete: "set null" }),
    resolvedAt: timestamp({ withTimezone: true }),
    resolvedBy: uuid().references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: createdAt(),
  },
  (t) => [index().on(t.documentId)],
);

export const comments = pgTable(
  "comments",
  {
    id: uuid().primaryKey().defaultRandom(),
    threadId: uuid()
      .notNull()
      .references(() => commentThreads.id, { onDelete: "cascade" }),
    authorId: uuid().references(() => users.id, { onDelete: "set null" }),
    body: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.threadId, t.createdAt)],
);

/** Writing-assistant requests per person per day, so a public demo can't drain the quota. */
export const assistantUsage = pgTable(
  "assistant_usage",
  {
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    day: text().notNull(),
    count: integer().notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.userId, t.day] })],
);

export const presenceMode = pgEnum("presence_mode", ["viewing", "editing"]);

export const presence = pgTable(
  "presence",
  {
    documentId: uuid()
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    mode: presenceMode().notNull(),
    lastSeenAt: timestamp({ withTimezone: true })
      .notNull()
      .default(sql`now()`),
  },
  (t) => [primaryKey({ columns: [t.documentId, t.userId] })],
);

export type User = typeof users.$inferSelect;
export type Document = typeof documents.$inferSelect;
export type ShareRole = (typeof shareRole.enumValues)[number];
export type DocumentVersion = typeof documentVersions.$inferSelect;
export type PresenceMode = (typeof presenceMode.enumValues)[number];
