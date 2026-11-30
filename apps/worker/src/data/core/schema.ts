// The Drizzle schema: every table, for drizzle-kit to compare with the
// migrations. Tables and columns are snake_case. IDs are UUIDv7 text and
// timestamps ISO 8601 UTC text, both set by the Worker (implementation plan §3).
//
// The sign-in library's tables are generated, never edited by hand: run
// `pnpm auth:generate` after changing the library's options or version, then
// `pnpm db:generate --name <what_changed>`.
import { sql } from "drizzle-orm";
import {
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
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

/**
 * One member letting another into their profile (§4.1, §6.1): a JSON list of
 * permissions, checked by the shared schema on write and on read, an optional
 * last day (a local date in the owner's time zone) and a revocation time. One
 * grant per owner and grantee. A system table: only `openProfile()` and the
 * lists of profiles a member may open read it, and the sharing screens of
 * Phase 4 will write it.
 */
export const familyGrants = sqliteTable(
  "family_grants",
  {
    id: text("id").primaryKey(),
    ownerMemberId: text("owner_member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    granteeMemberId: text("grantee_member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    permissions: text("permissions").notNull(),
    endsOn: text("ends_on"),
    revokedAt: text("revoked_at"),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("family_grants_owner_grantee_unique").on(
      table.ownerMemberId,
      table.granteeMemberId,
    ),
    index("family_grants_grantee_idx").on(table.granteeMemberId),
  ],
);

/**
 * A write made in someone's profile by a member who is not its owner (§4.8),
 * added in the same batch as the write. Reads are not recorded. `at` is the
 * row's creation time. The actor has no foreign key, so the record outlives a
 * member who is removed; the profile's rows go with the profile.
 */
export const auditEvents = sqliteTable(
  "audit_events",
  {
    id: text("id").primaryKey(),
    at: text("at").notNull(),
    actorMemberId: text("actor_member_id").notNull(),
    profileMemberId: text("profile_member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    tableName: text("table_name").notNull(),
    rowId: text("row_id").notNull(),
    /** `create`, `update` or `delete`. */
    action: text("action").notNull(),
  },
  (table) => [index("audit_events_profile_at_idx").on(table.profileMemberId, table.at)],
);

/**
 * The answer to a command that is not one row, kept for a day under the key
 * its client sent, so that sending it again returns the same answer (§3.1).
 * Keyed by the member who sent it. Written in the same batch as the command.
 */
export const idempotencyKeys = sqliteTable(
  "idempotency_keys",
  {
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    /** The method and path the key was first used for. */
    route: text("route").notNull(),
    status: integer("status").notNull(),
    /** The answer's JSON body. */
    body: text("body").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.memberId, table.key] })],
);

/**
 * Water drunk on a day (§6.1). Shared, and written by family holding `diary`.
 * `container_id` gets its foreign key with `water_containers` in T1.12; until
 * then it is always null. `created_by_member_id` is who logged it, which is
 * not always the owner; it becomes null if that member is removed.
 */
export const waterEntries = sqliteTable(
  "water_entries",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    localDate: text("local_date").notNull(),
    amountMl: real("amount_ml").notNull(),
    containerId: text("container_id"),
    loggedAt: text("logged_at").notNull(),
    createdByMemberId: text("created_by_member_id").references(() => members.id, {
      onDelete: "set null",
    }),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [index("water_entries_member_date_idx").on(table.memberId, table.localDate)],
);

/**
 * A large record kept in R2 (§9): GPS tracks now; photos, series, documents
 * and exports later. The row says whose it is; the object's key is derived
 * from it, `assets/<member id>/<asset id>`, never stored. Private: no family
 * permission reads or writes it.
 *
 * `bytes` and `sha256` are what the client declared when it made the row;
 * the content must match both before `status` moves from `pending` to
 * `stored`. `content_type` is what the stored bytes were found to be, set
 * when they are stored. `kind` and `status` are checked by the shared schema.
 * A member removed takes their rows with them; their objects are left for the
 * sweep (Phase 2).
 */
export const assets = sqliteTable(
  "assets",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    contentType: text("content_type"),
    bytes: integer("bytes").notNull(),
    sha256: text("sha256").notNull(),
    status: text("status").notNull().default("pending"),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [index("assets_member_idx").on(table.memberId)],
);
