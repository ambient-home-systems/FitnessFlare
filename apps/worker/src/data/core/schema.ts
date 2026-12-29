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
 * The answer to a command that is not one row, kept for a day under the key
 * its client sent, so that sending it again returns the same answer (§3.1).
 * Keyed by the member who sent it. Written in the same batch as the command.
 */
/**
 * A password reset link made for a member by the owner or an admin (§5.4, as
 * built in T0.13). Whoever holds a link can set the member's password, so a
 * link is never made without a row here, and the member is shown their rows
 * from the last `PASSWORD_RESET_NOTICE_DAYS` by `GET /api/v1/me`. Nothing
 * dismisses or deletes one, so someone who used a link to sign in as the
 * member cannot hide it either. A system table, written through an admin
 * scope and read through a system scope, for the member's own rows only.
 */
export const passwordResets = sqliteTable(
  "password_resets",
  {
    id: text("id").primaryKey(),
    /** The member whose password the link sets. */
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    /** Who made the link. Null once that member is removed. */
    madeByMemberId: text("made_by_member_id").references(() => members.id, {
      onDelete: "set null",
    }),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("password_resets_member_idx").on(table.memberId, table.createdAt),
    index("password_resets_made_by_idx").on(table.madeByMemberId),
  ],
);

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
 * Water drunk on a day (§6.1), the member's own. `amount_ml` is what counts
 * towards the day, a container's share already applied (T1.12).
 * `container_id` names the `water_containers` row it was logged with; it has
 * no foreign key, because SQLite adds one only by rebuilding the table, and
 * a deleted container leaves its entries as they were (feature spec §13.5).
 * `created_by_member_id` is always the owner since T0.15; it becomes null if
 * that member is removed.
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
    importJobId: text("import_job_id"),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("water_entries_member_import_idx").on(table.memberId, table.importJobId),
    index("water_entries_member_date_idx").on(table.memberId, table.localDate),
  ],
);

/**
 * A water container (T1.12, feature spec §13.5): a name, a volume, and the
 * share of it that counts as water (`hydration_factor`, more than 0 and at
 * most 1, checked by the shared schema). Logging one stores its volume times
 * that share on the entry, once; changing or deleting the container later
 * changes no entry. `sort` is the member's order; the first three are Today's
 * quick-add buttons.
 */
export const waterContainers = sqliteTable(
  "water_containers",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    volumeMl: real("volume_ml").notNull(),
    hydrationFactor: real("hydration_factor").notNull().default(1),
    sort: integer("sort").notNull(),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [index("water_containers_member_idx").on(table.memberId)],
);

/**
 * A nutrient of the member's own (T1.14, feature spec §13.4), keyed
 * `custom:<id>` in every nutrient amount. `unit` is `g`, `mg` or `ug`,
 * checked by the shared schema, and is never changed once made.
 */
export const customNutrients = sqliteTable(
  "custom_nutrients",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    unit: text("unit").notNull(),
    sort: integer("sort").notNull(),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [index("custom_nutrients_member_idx").on(table.memberId)],
);

/** The goal columns a goal and a preset share (T1.14). `energy_kcal` null means Calculated. */
const goalColumns = () => ({
  energyKcal: real("energy_kcal"),
  macroMode: text("macro_mode").notNull(),
  protein: real("protein").notNull(),
  carbs: real("carbs").notNull(),
  fat: real("fat").notNull(),
  /** Goals for other nutrients: a JSON list of `{ key, amount }`, in the member's order. */
  nutrients: text("nutrients").notNull().default("[]"),
  waterMl: real("water_ml"),
});

/**
 * Goals (T1.14): the member's usual goal from `effective_from`, or, with
 * `for_date`, the goal for that one day (one a day). `preset_id` names the
 * preset a goal was made from with "Use from today"; it keeps its own
 * numbers, and has no foreign key because a preset is a set of versions.
 */
export const goalSets = sqliteTable(
  "goal_sets",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    effectiveFrom: text("effective_from").notNull(),
    forDate: text("for_date"),
    ...goalColumns(),
    presetId: text("preset_id"),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("goal_sets_member_from_idx").on(table.memberId, table.effectiveFrom),
    uniqueIndex("goal_sets_member_day_unique")
      .on(table.memberId, table.forDate)
      .where(sql`${table.forDate} IS NOT NULL`),
  ],
);

/**
 * Goal presets (T1.14), kept as dated versions: each row is a preset
 * (`preset_id`) from `effective_from`, so editing one changes the days that
 * use it from then on, and earlier days keep the version they had. A
 * deleted preset is a version with `deleted` set. One version a day.
 */
export const goalPresets = sqliteTable(
  "goal_presets",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    presetId: text("preset_id").notNull(),
    effectiveFrom: text("effective_from").notNull(),
    name: text("name").notNull(),
    ...goalColumns(),
    deleted: integer("deleted", { mode: "boolean" }).notNull().default(false),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("goal_presets_member_preset_from_unique").on(
      table.memberId,
      table.presetId,
      table.effectiveFrom,
    ),
  ],
);

/**
 * The weekly plan (T1.14), as dated versions: the plan in force on a day is
 * the latest row from on or before it. `days` is a JSON object of the seven
 * weekdays, each a preset's ID or null for the usual goal.
 */
export const weeklyGoalPlans = sqliteTable(
  "weekly_goal_plans",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    effectiveFrom: text("effective_from").notNull(),
    startDate: text("start_date").notNull(),
    days: text("days").notNull(),
    active: integer("active", { mode: "boolean" }).notNull(),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [index("weekly_goal_plans_member_from_idx").on(table.memberId, table.effectiveFrom)],
);

/**
 * Calculation settings (T1.14), dated: the shared `CalculationSettings` as
 * JSON, checked against it on every write and read.
 */
export const calculationSettings = sqliteTable(
  "calculation_settings",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    effectiveFrom: text("effective_from").notNull(),
    settings: text("settings").notNull(),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("calculation_settings_member_from_idx").on(table.memberId, table.effectiveFrom),
  ],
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

// PHASE 1 (implementation plan §6.2). Each member's own, unless it says so.

/**
 * What the energy formulas need about the member (T1.7). Dated: a change
 * applies from `effective_from`, and earlier days keep the row they had, so
 * the profile for a day is the latest row on or before it. Every field may
 * be empty. `sex` is checked by the shared schema.
 */
export const profiles = sqliteTable(
  "profiles",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    effectiveFrom: text("effective_from").notNull(),
    birthDate: text("birth_date"),
    sex: text("sex"),
    heightCm: real("height_cm"),
    goalWeightKg: real("goal_weight_kg"),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [index("profiles_member_from_idx").on(table.memberId, table.effectiveFrom)],
);

/**
 * The member's settings (T1.7): one JSON object, checked against the shared
 * schema on every write and every read. The latest row is the one in force.
 */
export const memberSettings = sqliteTable(
  "member_settings",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    settings: text("settings").notNull(),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [index("member_settings_member_idx").on(table.memberId, table.createdAt)],
);

/** A body weight on a day (T1.7): one per member per day; saving again replaces it. */
export const weightEntries = sqliteTable(
  "weight_entries",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    localDate: text("local_date").notNull(),
    weightKg: real("weight_kg").notNull(),
    loggedAt: text("logged_at").notNull(),
    importJobId: text("import_job_id"),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("weight_entries_member_import_idx").on(table.memberId, table.importJobId),
    uniqueIndex("weight_entries_member_date_unique").on(table.memberId, table.localDate),
  ],
);

/**
 * A food in the household library (T1.8): seen by every member unless its
 * maker marks it private, and changed by its maker alone. Nutrients are
 * stated once, against the basis. Energy is required; protein, carbs and fat
 * are null when the food does not state them (unknown, not zero), and every
 * other nutrient is a key of `nutrients` or absent. `portions` is a JSON list
 * (at most 20), each a name and a size in the basis unit. A provider's food
 * keeps its `source` and `source_id`, so one maker never saves it twice.
 * Searched through `foods_fts`, kept in step by triggers (a custom migration).
 */
export const foods = sqliteTable(
  "foods",
  {
    id: text("id").primaryKey(),
    ownerMemberId: text("owner_member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    brand: text("brand"),
    barcode: text("barcode"),
    source: text("source").notNull(),
    sourceId: text("source_id"),
    visibility: text("visibility").notNull().default("household"),
    basisAmount: real("basis_amount").notNull(),
    basisUnit: text("basis_unit").notNull(),
    basisLabel: text("basis_label"),
    basisPlural: text("basis_plural"),
    energyKcal: real("energy_kcal").notNull(),
    proteinG: real("protein_g"),
    carbsG: real("carbs_g"),
    fatG: real("fat_g"),
    nutrients: text("nutrients").notNull().default("{}"),
    portions: text("portions").notNull().default("[]"),
    notes: text("notes"),
    importJobId: text("import_job_id"),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("foods_owner_import_idx").on(table.ownerMemberId, table.importJobId),
    uniqueIndex("foods_owner_source_unique").on(table.ownerMemberId, table.source, table.sourceId),
    index("foods_owner_barcode_idx").on(table.ownerMemberId, table.barcode),
    index("foods_barcode_idx").on(table.barcode),
    index("foods_visibility_idx").on(table.visibility),
  ],
);

/**
 * A meal in the household library (T1.11): seen by every member unless its
 * maker marks it private, and changed by its maker alone. `items` is a JSON
 * list (at most 50), each a food at an amount or a meal at a number of
 * servings, with the name it had when the meal was saved. An item whose food
 * or meal is gone, or made private by another member, is no longer
 * available: found missing when the meal is read, never rewritten by another
 * member's change.
 */
export const meals = sqliteTable(
  "meals",
  {
    id: text("id").primaryKey(),
    ownerMemberId: text("owner_member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    notes: text("notes"),
    visibility: text("visibility").notNull().default("household"),
    items: text("items").notNull().default("[]"),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("meals_owner_idx").on(table.ownerMemberId),
    index("meals_visibility_idx").on(table.visibility),
  ],
);

/** A meal the member starred (T1.11); foods are in `favorites`. */
export const mealFavorites = sqliteTable(
  "meal_favorites",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    mealId: text("meal_id")
      .notNull()
      .references(() => meals.id, { onDelete: "cascade" }),
    createdAt: text("created_at").notNull(),
  },
  (table) => [uniqueIndex("meal_favorites_member_meal_unique").on(table.memberId, table.mealId)],
);

/** A food the member starred (T1.8). Starred meals are in `meal_favorites` (T1.11). */
export const favorites = sqliteTable(
  "favorites",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    foodId: text("food_id")
      .notNull()
      .references(() => foods.id, { onDelete: "cascade" }),
    createdAt: text("created_at").notNull(),
  },
  (table) => [uniqueIndex("favorites_member_food_unique").on(table.memberId, table.foodId)],
);

/**
 * A meal type (T1.10). Four built-in ones per member (`system_key`), made
 * on the member's first diary read or write; they can be hidden, not renamed
 * or deleted. `default_time` (`HH:MM`) may be empty: never suggested.
 */
export const mealTypes = sqliteTable(
  "meal_types",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    systemKey: text("system_key"),
    defaultTime: text("default_time"),
    sort: integer("sort").notNull(),
    hidden: integer("hidden", { mode: "boolean" }).notNull().default(false),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("meal_types_member_system_unique")
      .on(table.memberId, table.systemKey)
      .where(sql`${table.systemKey} IS NOT NULL`),
  ],
);

/**
 * A diary entry (T1.10): a snapshot of what was eaten. `basis` is the food
 * as it was (basis, nutrients per basis, portions), and the four totals are
 * columns so reports can sum them; protein, carbs and fat are null when the
 * food did not state them. `unit_label` is the measure's unit, `count`, or
 * `portion` with `portion_id`. A meal type in use cannot be deleted without
 * moving or deleting its entries first (no cascade).
 */
export const diaryEntries = sqliteTable(
  "diary_entries",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    localDate: text("local_date").notNull(),
    mealTypeId: text("meal_type_id")
      .notNull()
      .references(() => mealTypes.id),
    sort: integer("sort").notNull(),
    foodId: text("food_id").references(() => foods.id, { onDelete: "set null" }),
    portionId: text("portion_id"),
    mealLogId: text("meal_log_id"),
    // The meal it was logged from (T1.11): kept by name and servings when the meal goes.
    mealId: text("meal_id").references(() => meals.id, { onDelete: "set null" }),
    mealName: text("meal_name"),
    mealServings: real("meal_servings"),
    quantity: real("quantity").notNull(),
    unitLabel: text("unit_label").notNull(),
    factor: real("factor").notNull(),
    name: text("name").notNull(),
    brand: text("brand"),
    basis: text("basis").notNull(),
    energyKcal: real("energy_kcal").notNull(),
    proteinG: real("protein_g"),
    carbsG: real("carbs_g"),
    fatG: real("fat_g"),
    note: text("note"),
    loggedAt: text("logged_at").notNull(),
    importJobId: text("import_job_id"),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("diary_entries_member_import_idx").on(table.memberId, table.importJobId),
    index("diary_entries_member_date_idx").on(table.memberId, table.localDate),
    index("diary_entries_meal_type_idx").on(table.mealTypeId),
    index("diary_entries_food_idx").on(table.foodId),
  ],
);

/**
 * Install-wide settings the owner and admins set in the app (after T1.9): the
 * food providers' USDA key and contact address, by `key`. A system table:
 * written through an admin scope, read through a system scope. A secret's
 * `value` is encrypted with a key derived from `AUTH_SECRET`
 * (data/core/install-settings.ts) and never sent back to a client.
 */
export const installSettings = sqliteTable("install_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedByMemberId: text("updated_by_member_id").references(() => members.id, {
    onDelete: "set null",
  }),
  updatedAt: text("updated_at").notNull(),
});

// PHASE 2 (Phase 2 plan §5).

/**
 * A job (T2.3, Phase 2 plan §4): work that runs outside a request, a stage
 * per queue message. Its member's own, like every profile table: the
 * consumer opens that member's profile to run it. `kind` and `status` are
 * checked by the shared schema. `input`, `work` and `result` are JSON and
 * stay small: rows a job reads or writes in bulk live in R2, never here.
 * `work` holds the runner's cursor and step count beside what the stages
 * have gathered. `attempts` counts the tries of the current stage.
 */
export const jobs = sqliteTable(
  "jobs",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    status: text("status").notNull(),
    stage: text("stage"),
    input: text("input").notNull(),
    work: text("work").notNull(),
    result: text("result"),
    errorCode: text("error_code"),
    errorMessage: text("error_message"),
    attempts: integer("attempts").notNull().default(0),
    finishedAt: text("finished_at"),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [index("jobs_member_created_idx").on(table.memberId, table.createdAt)],
);

/**
 * A member's own thing to measure (T2.5, Phase 2 plan §5, feature spec
 * §29.2): a name, a unit that is only a label, numbers or text, once or
 * several times a day. The unit, the type and how often are set when it is
 * made and never changed. `value_type` and `per_day` are checked by the
 * shared schema. Deleting one leaves its readings stored and unread.
 */
export const measurementCategories = sqliteTable(
  "measurement_categories",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    unit: text("unit").notNull(),
    valueType: text("value_type").notNull(),
    perDay: text("per_day").notNull(),
    sort: integer("sort").notNull(),
    archived: integer("archived", { mode: "boolean" }).notNull().default(false),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [index("measurement_categories_member_idx").on(table.memberId)],
);

/**
 * A dated reading of any kind but weight (T2.5, Phase 2 plan §5): a built-in
 * kind from the shared package's list, or `custom:<category id>`. Values are
 * in the kind's stored unit. `value2` is a pair's second number (blood
 * pressure's diastolic); `text` a text category's reading; `method` how a
 * body fat estimate was made, null when typed. For a kind taken once a day
 * `once_key` is the kind, so the unique index keeps one a day; for one taken
 * several times it is null, and SQLite lets any number of nulls stand.
 * `import_job_id` names the import that wrote it (T2.14), with no foreign key.
 */
export const measurements = sqliteTable(
  "measurements",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    localDate: text("local_date").notNull(),
    localTime: text("local_time"),
    kind: text("kind").notNull(),
    value: real("value"),
    value2: real("value2"),
    text: text("text"),
    method: text("method"),
    note: text("note"),
    onceKey: text("once_key"),
    importJobId: text("import_job_id"),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("measurements_member_import_idx").on(table.memberId, table.importJobId),
    index("measurements_member_kind_date_idx").on(table.memberId, table.kind, table.localDate),
    uniqueIndex("measurements_member_date_once_unique").on(
      table.memberId,
      table.localDate,
      table.onceKey,
    ),
  ],
);

/**
 * A fast (T2.6, Phase 2 plan §5 and §6.3, feature spec §24): a start, an end
 * and a target in hours. `local_date` is the day it started, as the phone
 * saw it. `ended_at` is null while it is open, and the partial unique index
 * keeps one open a member, so two phones starting at once leave one.
 * `import_job_id` names the import that wrote it (T2.14), with no foreign key.
 */
export const fasts = sqliteTable(
  "fasts",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    localDate: text("local_date").notNull(),
    startedAt: text("started_at").notNull(),
    endedAt: text("ended_at"),
    targetHours: real("target_hours"),
    note: text("note"),
    importJobId: text("import_job_id"),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("fasts_member_import_idx").on(table.memberId, table.importJobId),
    index("fasts_member_date_idx").on(table.memberId, table.localDate),
    uniqueIndex("fasts_member_open_unique").on(table.memberId).where(sql`${table.endedAt} IS NULL`),
  ],
);

/**
 * A mood entry (T2.6, feature spec §25): a time, a mood and an energy level
 * from 1 to 5, tags as words (a JSON list) and a note, at least one of them.
 * An entry keeps its tags as words, so changing the member's list changes none.
 */
export const moodEntries = sqliteTable(
  "mood_entries",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    localDate: text("local_date").notNull(),
    localTime: text("local_time").notNull(),
    mood: integer("mood"),
    energy: integer("energy"),
    tags: text("tags").notNull().default("[]"),
    note: text("note"),
    importJobId: text("import_job_id"),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("mood_entries_member_import_idx").on(table.memberId, table.importJobId),
    index("mood_entries_member_date_idx").on(table.memberId, table.localDate),
  ],
);

/**
 * A mindfulness session (T2.6, feature spec §26): minutes, a kind checked by
 * the shared schema, the time it started and a note.
 */
export const mindfulSessions = sqliteTable(
  "mindful_sessions",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    localDate: text("local_date").notNull(),
    localTime: text("local_time").notNull(),
    minutes: real("minutes").notNull(),
    kind: text("kind").notNull(),
    note: text("note"),
    importJobId: text("import_job_id"),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("mindful_sessions_member_import_idx").on(table.memberId, table.importJobId),
    index("mindful_sessions_member_date_idx").on(table.memberId, table.localDate),
  ],
);

/**
 * A sleep session (T2.6, Phase 2 plan §6.5, feature spec §27): a bedtime and
 * a wake time, on the day the member woke (`local_date`). The summary
 * minutes and the stages (a JSON list of spans) come only from an import;
 * the summaries let Trends sum in SQL, and the spans are drawn on a night's
 * own screen. Changing either time removes them.
 */
export const sleepSessions = sqliteTable(
  "sleep_sessions",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    localDate: text("local_date").notNull(),
    startedAt: text("started_at").notNull(),
    endedAt: text("ended_at").notNull(),
    asleepMinutes: real("asleep_minutes"),
    awakeMinutes: real("awake_minutes"),
    lightMinutes: real("light_minutes"),
    deepMinutes: real("deep_minutes"),
    remMinutes: real("rem_minutes"),
    stages: text("stages"),
    note: text("note"),
    importJobId: text("import_job_id"),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("sleep_sessions_member_import_idx").on(table.memberId, table.importJobId),
    index("sleep_sessions_member_date_idx").on(table.memberId, table.localDate),
  ],
);

/**
 * Progress photos (T2.7, Phase 2 plan §5 and §6.6): at most one photo for each
 * pose on a day. Each image is a row of `assets`, its object under the scope's
 * key rule. Deleting the photo as sent deletes the photo; deleting a copy
 * leaves the photo showing as sent. `width` and `height` are the display
 * copy's. Private, as every Phase 2 table.
 */
export const progressPhotos = sqliteTable(
  "progress_photos",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    localDate: text("local_date").notNull(),
    pose: text("pose").notNull(),
    assetId: text("asset_id")
      .notNull()
      .references(() => assets.id, { onDelete: "cascade" }),
    displayAssetId: text("display_asset_id").references(() => assets.id, {
      onDelete: "set null",
    }),
    thumbAssetId: text("thumb_asset_id").references(() => assets.id, { onDelete: "set null" }),
    width: integer("width"),
    height: integer("height"),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("progress_photos_member_day_pose_unique").on(
      table.memberId,
      table.localDate,
      table.pose,
    ),
    uniqueIndex("progress_photos_asset_unique").on(table.assetId),
  ],
);

/**
 * A member's own exercise (T3.6, Phase 3 plan §4.1 and §5): in the household
 * library as a food is, seen by every member unless its maker marks it
 * private, and changed by its maker alone. `primary_muscles` and
 * `secondary_muscles` are JSON lists of the shared package's muscle keys.
 * Deleting one in the app archives it, since routines and workouts name it.
 * No pictures in Phase 3.
 */
export const exercises = sqliteTable(
  "exercises",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    visibility: text("visibility").notNull().default("household"),
    name: text("name").notNull(),
    category: text("category").notNull(),
    equipment: text("equipment").notNull(),
    records: text("records").notNull(),
    primaryMuscles: text("primary_muscles").notNull().default("[]"),
    secondaryMuscles: text("secondary_muscles").notNull().default("[]"),
    instructions: text("instructions").notNull().default(""),
    archived: integer("archived", { mode: "boolean" }).notNull().default(false),
    /** The workout import that made it (T3.26), with no foreign key; null for one made in the app. */
    importJobId: text("import_job_id"),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("exercises_member_idx").on(table.memberId),
    index("exercises_visibility_idx").on(table.visibility),
    index("exercises_member_import_idx").on(table.memberId, table.importJobId),
  ],
);

/**
 * A member's own settings for an exercise, a catalog one or anyone's (T3.6,
 * Phase 3 plan §4.1): one row a member and exercise reference. Private.
 */
export const exerciseSettings = sqliteTable(
  "exercise_settings",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    exerciseRef: text("exercise_ref").notNull(),
    starred: integer("starred", { mode: "boolean" }).notNull().default(false),
    restSeconds: integer("rest_seconds"),
    stepKg: real("step_kg"),
    records: text("records"),
    note: text("note"),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("exercise_settings_member_ref_unique").on(table.memberId, table.exerciseRef),
  ],
);

/**
 * A routine (T3.6, Phase 3 plan §5): a saved workout to start from, the
 * member's own. `items` is a JSON list of the shared `RoutineItem`, as a
 * meal's items are, each with a copy of its exercise's name and of what its
 * sets record; `timer` is a JSON `TimerShape` or null.
 */
export const routines = sqliteTable(
  "routines",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    note: text("note"),
    items: text("items").notNull().default("[]"),
    timer: text("timer"),
    archived: integer("archived", { mode: "boolean" }).notNull().default(false),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [index("routines_member_idx").on(table.memberId)],
);

/**
 * A training plan (T3.6, Phase 3 plan §5 and §6.5), dated like the weekly
 * goal plan: the plan in force on a day is the latest that starts on or
 * before it. `weeks` is a JSON list of the shared `PlanWeek`: a routine's ID
 * or null on each weekday, one entry a week of the cycle.
 */
export const trainingPlans = sqliteTable(
  "training_plans",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    weeks: text("weeks").notNull(),
    startsOn: text("starts_on").notNull(),
    endsOn: text("ends_on"),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [index("training_plans_member_starts_idx").on(table.memberId, table.startsOn)],
);

/**
 * The exercise catalog (T3.5, Phase 3 plan §4.1 and §5): exercises brought
 * in from Free Exercise DB and wger by the catalog import, read by every
 * member and written by nothing but the import (the `catalog` policy kind).
 * Nothing in a row is any member's. A row is matched again by its source
 * and the source's ID; one the source no longer has is `retired`, never
 * deleted, since routines and workouts name it. `seen_at` is when an import
 * last found it at its source. Lists are JSON: the muscles as the shared
 * package's keys, the instructions as their steps, unchanged from the
 * source. `license` and `author` are those of the words shown.
 */
export const catalogExercises = sqliteTable(
  "catalog_exercises",
  {
    id: text("id").primaryKey(),
    source: text("source").notNull(),
    sourceId: text("source_id").notNull(),
    name: text("name").notNull(),
    category: text("category").notNull(),
    equipment: text("equipment").notNull(),
    level: text("level"),
    records: text("records").notNull(),
    primaryMuscles: text("primary_muscles").notNull().default("[]"),
    secondaryMuscles: text("secondary_muscles").notNull().default("[]"),
    instructions: text("instructions").notNull().default("[]"),
    license: text("license").notNull(),
    author: text("author"),
    sourceUrl: text("source_url"),
    retired: integer("retired", { mode: "boolean" }).notNull().default(false),
    seenAt: text("seen_at").notNull(),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("catalog_exercises_source_unique").on(table.source, table.sourceId),
    index("catalog_exercises_name_idx").on(table.name),
  ],
);

/**
 * A picture of a catalog exercise (T3.5), with its own license and author,
 * kept as one R2 object under `catalog_exercise_images/<id>`. The import
 * writes the row when it reads the exercise, and stores the picture in a
 * later stage: until then `sha256`, `bytes` and `content_type` are null and
 * nothing serves it. A picture is matched again by its source and the
 * source's ID; one the source no longer has is removed with its object, as
 * nothing else names a picture. `source_url` is the picture's own address.
 */
export const catalogExerciseImages = sqliteTable(
  "catalog_exercise_images",
  {
    id: text("id").primaryKey(),
    exerciseId: text("exercise_id")
      .notNull()
      .references(() => catalogExercises.id, { onDelete: "cascade" }),
    source: text("source").notNull(),
    sourceId: text("source_id").notNull(),
    sort: integer("sort").notNull().default(0),
    contentType: text("content_type"),
    bytes: integer("bytes"),
    sha256: text("sha256"),
    width: integer("width"),
    height: integer("height"),
    license: text("license").notNull(),
    author: text("author"),
    sourceUrl: text("source_url").notNull(),
    seenAt: text("seen_at").notNull(),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("catalog_exercise_images_source_unique").on(table.source, table.sourceId),
    index("catalog_exercise_images_exercise_idx").on(table.exerciseId, table.sort),
  ],
);

/**
 * A workout (T3.7, Phase 3 plan §5 and §7.3): the member's own. Written only
 * through `PUT /workouts/:id` with `upsertNewer()`: a row is replaced only by
 * one with a higher `rev`, and deleting is a change, `deleted_at` set, so a
 * write arriving late cannot bring a deleted row back. `sets_done` and
 * `volume_kg` are worked out from the sets in the batch that writes them;
 * `duration_s` from the row's own start and end. `result` is a timed
 * workout's JSON `TimedResult`, or null.
 */
export const workouts = sqliteTable(
  "workouts",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    localDate: text("local_date").notNull(),
    startedAt: text("started_at").notNull(),
    endedAt: text("ended_at"),
    name: text("name").notNull(),
    kind: text("kind").notNull(),
    routineId: text("routine_id"),
    result: text("result"),
    note: text("note"),
    setsDone: integer("sets_done").notNull().default(0),
    volumeKg: real("volume_kg").notNull().default(0),
    durationS: real("duration_s"),
    rev: integer("rev").notNull(),
    deletedAt: text("deleted_at"),
    importJobId: text("import_job_id"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("workouts_member_date_idx").on(table.memberId, table.localDate),
    index("workouts_member_import_idx").on(table.memberId, table.importJobId),
  ],
);

/**
 * An exercise in a workout (T3.7): its reference, and copies of its name and
 * of what its sets record, taken when it was added. Synced as a workout is,
 * by `rev`.
 */
export const workoutExercises = sqliteTable(
  "workout_exercises",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    workoutId: text("workout_id")
      .notNull()
      .references(() => workouts.id, { onDelete: "cascade" }),
    sort: integer("sort").notNull(),
    exerciseRef: text("exercise_ref").notNull(),
    name: text("name").notNull(),
    records: text("records").notNull(),
    superset: text("superset"),
    note: text("note"),
    rev: integer("rev").notNull(),
    deletedAt: text("deleted_at"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [index("workout_exercises_member_workout_idx").on(table.memberId, table.workoutId)],
);

/**
 * A set in a workout (T3.7). `exercise_ref` and `local_date` are copies of
 * its exercise's reference and its workout's day, kept by the batch that
 * writes either, so an exercise's history and records start from one index.
 * Weights are kilograms (added, or below 0 taken off, for a bodyweight
 * exercise), distances metres, times seconds. Planned until `done_at`.
 */
export const workoutSets = sqliteTable(
  "workout_sets",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    workoutId: text("workout_id")
      .notNull()
      .references(() => workouts.id, { onDelete: "cascade" }),
    workoutExerciseId: text("workout_exercise_id")
      .notNull()
      .references(() => workoutExercises.id, { onDelete: "cascade" }),
    exerciseRef: text("exercise_ref").notNull(),
    localDate: text("local_date").notNull(),
    sort: integer("sort").notNull(),
    kind: text("kind").notNull(),
    weightKg: real("weight_kg"),
    reps: integer("reps"),
    durationS: real("duration_s"),
    distanceM: real("distance_m"),
    effort: integer("effort"),
    doneAt: text("done_at"),
    rev: integer("rev").notNull(),
    deletedAt: text("deleted_at"),
    importJobId: text("import_job_id"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("workout_sets_member_ref_date_idx").on(
      table.memberId,
      table.exerciseRef,
      table.localDate,
    ),
    index("workout_sets_member_workout_idx").on(table.memberId, table.workoutId),
    index("workout_sets_member_import_idx").on(table.memberId, table.importJobId),
  ],
);

/**
 * A pair of shoes (T3.17, Phase 3 plan §5 and §9.6, feature spec §68). Its
 * distance is not stored: it is its start plus the distance of every
 * activity naming it, summed when read. `usual` is the sport it is the usual
 * pair for, one pair a sport, held by a partial unique index. Private.
 */
export const shoes = sqliteTable(
  "shoes",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    startedOn: text("started_on").notNull(),
    retiredOn: text("retired_on"),
    startDistanceM: real("start_distance_m").notNull().default(0),
    targetDistanceM: real("target_distance_m"),
    usual: text("usual"),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("shoes_member_idx").on(table.memberId),
    uniqueIndex("shoes_member_usual_unique")
      .on(table.memberId, table.usual)
      .where(sql`${table.usual} IS NOT NULL`),
  ],
);

/**
 * An activity (T3.17, Phase 3 plan §5 and §9): a run, walk, hike, ride, swim
 * or other on a day, from a file or typed. D1 holds its summary; its track
 * and the track's display copy are assets in R2, and so is the file as sent,
 * kept so it can be read again. The same file twice is one activity, by its
 * SHA-256. `laps`, `splits` and `zone_seconds` are JSON of the shared
 * `Lap[]`, `Splits` and `ZoneSeconds`. `energy_kcal` is the figure in use
 * when `energy_source` is the device's or typed, and null for an estimate,
 * which is worked out when read; `device_kcal` keeps the file's own figure.
 * `name` is null when the app names it by the part of the day and the sport.
 * `weather` (T3.27) and `test_kind` (T3.18) are empty until their tasks.
 * Private.
 */
export const activities = sqliteTable(
  "activities",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    localDate: text("local_date").notNull(),
    startedAt: text("started_at").notNull(),
    endedAt: text("ended_at").notNull(),
    sport: text("sport").notNull(),
    name: text("name"),
    source: text("source").notNull(),
    fileAssetId: text("file_asset_id").references(() => assets.id, { onDelete: "set null" }),
    trackAssetId: text("track_asset_id").references(() => assets.id, { onDelete: "set null" }),
    displayAssetId: text("display_asset_id").references(() => assets.id, {
      onDelete: "set null",
    }),
    fileSha256: text("file_sha256"),
    hasPlaces: integer("has_places", { mode: "boolean" }).notNull().default(false),
    distanceM: real("distance_m"),
    movingS: real("moving_s").notNull(),
    elapsedS: real("elapsed_s").notNull(),
    ascentM: real("ascent_m"),
    descentM: real("descent_m"),
    avgHr: real("avg_hr"),
    maxHr: real("max_hr"),
    avgCadence: real("avg_cadence"),
    avgPower: real("avg_power"),
    energyKcal: real("energy_kcal"),
    energySource: text("energy_source").notNull(),
    deviceKcal: real("device_kcal"),
    laps: text("laps").notNull().default("[]"),
    splits: text("splits"),
    zoneSeconds: text("zone_seconds"),
    weather: text("weather"),
    shoeId: text("shoe_id").references(() => shoes.id, { onDelete: "set null" }),
    testKind: text("test_kind"),
    note: text("note"),
    importJobId: text("import_job_id"),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("activities_member_file_unique").on(table.memberId, table.fileSha256),
    index("activities_member_date_idx").on(table.memberId, table.localDate),
    index("activities_member_shoe_idx").on(table.memberId, table.shoeId),
    index("activities_member_import_idx").on(table.memberId, table.importJobId),
  ],
);

/**
 * A fitness test's result (T3.18, Phase 3 plan §5 and §9.6, feature spec
 * §69): a number in its test's unit on a day, typed or worked out from one of
 * the member's activities (`activity_id`), which goes when the activity is
 * deleted. `exercise_ref` names a one-rep maximum's exercise and is null for
 * every other test. The plan's `value2` is not built: no test of the spec's
 * has a second number. Private.
 */
export const fitnessTests = sqliteTable(
  "fitness_tests",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    localDate: text("local_date").notNull(),
    kind: text("kind").notNull(),
    value: real("value").notNull(),
    activityId: text("activity_id").references(() => activities.id, { onDelete: "cascade" }),
    exerciseRef: text("exercise_ref"),
    note: text("note"),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("fitness_tests_member_kind_date_idx").on(table.memberId, table.kind, table.localDate),
    index("fitness_tests_member_activity_idx").on(table.memberId, table.activityId),
  ],
);

/**
 * A member's time on a run program (T3.18, Phase 3 plan §5 and §9.7, feature
 * spec §70). The programs are data in the shared package (`programs.ts`), not
 * rows: `program` is a key of its list. `weekdays` is JSON of exactly three
 * weekdays; `done` is JSON of the shared `ProgramDone`, each marked session's
 * mark by its key. One program at a time: the partial unique index on the
 * member where `ended_on` is null, so two starts racing leave one. Private.
 */
export const programEnrolments = sqliteTable(
  "program_enrolments",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    program: text("program").notNull(),
    startsOn: text("starts_on").notNull(),
    weekdays: text("weekdays").notNull(),
    done: text("done").notNull().default("{}"),
    endedOn: text("ended_on"),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("program_enrolments_member_idx").on(table.memberId),
    uniqueIndex("program_enrolments_member_open_unique")
      .on(table.memberId)
      .where(sql`${table.endedOn} IS NULL`),
  ],
);

/**
 * A phone's Web Push subscription (Phase 3 plan §8.1, T3.32): where the push
 * service takes a member's alerts for that phone, and the two keys the alert
 * is encrypted to. One a phone; a member keeps at most
 * `LIMITS.pushSubscriptions`. The same endpoint twice is one row (the
 * member's), replaced in place. One the push service says is gone is
 * deleted. Private.
 */
export const pushSubscriptions = sqliteTable(
  "push_subscriptions",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    device: text("device"),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("push_subscriptions_member_endpoint_unique").on(table.memberId, table.endpoint),
  ],
);

/**
 * An alert waiting to be sent at a rest's or a timer's end (Phase 3 plan
 * §8.1, T3.32), with the phone's ID. Moving it changes `due_at`; the queue's
 * message for the old moment then finds it changed and sends nothing.
 * Sending deletes it first, so a message delivered twice sends once. What it
 * is for (`rest`, `timer`) decides its fixed words; nothing typed. Private.
 */
export const timerAlerts = sqliteTable(
  "timer_alerts",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    dueAt: text("due_at").notNull(),
    kind: text("kind").notNull(),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [index("timer_alerts_member_due_idx").on(table.memberId, table.dueAt)],
);
