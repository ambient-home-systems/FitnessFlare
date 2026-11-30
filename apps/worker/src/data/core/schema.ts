// The Drizzle schema: every table, for drizzle-kit to compare with the
// migrations. Tables and columns are snake_case. IDs are UUIDv7 text and
// timestamps ISO 8601 UTC text, both set by the Worker (implementation plan §3).
//
// The sign-in library's tables are generated, never edited by hand: run
// `pnpm auth:generate` after changing the library's options or version, then
// `pnpm db:generate --name <what_changed>`.
import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { user } from "./auth-schema";

export * from "./auth-schema";

/**
 * A person with a sign-in, and the profile that holds their data (§6.1). A
 * system table: only `auth/` and the admin routes reach it.
 *
 * `role` and `status` are checked by the shared schema, not with CHECK, since
 * enumerations grow. The row is made by the sign-in middleware on the first
 * request that carries a valid session, never inside the library's sign-up.
 */
export const members = sqliteTable(
  "members",
  {
    id: text("id").primaryKey(),
    /** The sign-in library's user. Null for a member made by the dev provider. */
    authUserId: text("auth_user_id").references(() => user.id, { onDelete: "set null" }),
    /** Lower-cased. */
    email: text("email").notNull(),
    displayName: text("display_name").notNull(),
    role: text("role").notNull(),
    status: text("status").notNull().default("active"),
    timeZone: text("time_zone").notNull().default("UTC"),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("members_email_unique").on(table.email),
    uniqueIndex("members_auth_user_id_unique").on(table.authUserId),
  ],
);

/**
 * An invitation to sign up, made by the owner or an admin for one address
 * (§5.4). Only a hash of its token is kept. At most one invitation per address
 * is open at a time; accepting it records when.
 */
export const invitations = sqliteTable(
  "invitations",
  {
    id: text("id").primaryKey(),
    /** Lower-cased. */
    email: text("email").notNull(),
    role: text("role").notNull(),
    invitedByMemberId: text("invited_by_member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    /** SHA-256 of the link's token, in hex. */
    tokenHash: text("token_hash").notNull(),
    expiresAt: text("expires_at").notNull(),
    acceptedAt: text("accepted_at"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("invitations_token_hash_unique").on(table.tokenHash),
    uniqueIndex("invitations_open_email_unique")
      .on(table.email)
      .where(sql`${table.acceptedAt} IS NULL`),
    index("invitations_invited_by_idx").on(table.invitedByMemberId),
  ],
);
