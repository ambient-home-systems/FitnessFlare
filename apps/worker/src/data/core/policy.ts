// WHO MAY READ AND WRITE EACH TABLE (implementation plan §4.2).
//
// A change to this file is a change to who can see a member's health data.
// It has a snapshot (apps/worker/test/matrix/policy.snapshot.txt), so every
// change shows in a pull request as a diff of that file. An entry that is
// loosened needs the owner's approval in the same pull request (CLAUDE.md).
//
// Every table in the database has an entry here, and nothing else decides who
// may touch a row: the scope helpers (./scope.ts) read it before building any
// SQL, and the permission matrix (apps/worker/test/matrix/) works out what
// every actor should be allowed from it. A table with no entry fails a test.
//
// Each member sees only their own data (the owner's decision of 1 Dec 2026,
// built in T0.15): a profile is opened only by its own member, so a profile
// table's rows are read and written by that member and nobody else.

/**
 * A table whose rows belong to one profile. `owner` is the column that names
 * the profile. Its own member reads and writes its rows (reads only, with a
 * read-only credential); nobody else reaches them, the owner of the install
 * and admins included.
 *
 * A household library table (§4.2, from T1.8) also names `household`: the
 * column that says whether a row is the household's (`'household'`) or its
 * maker's alone (`'private'`). Every member reads the household's rows,
 * through their own scope's `library()`; only the maker writes them, and
 * nobody else ever sees a private one.
 */
export type ProfileTablePolicy = {
  readonly owner: string;
  readonly household?: string;
};

/**
 * A full-text index over a table (§6.3), kept in step by triggers. No helper
 * reads it as a table; the scope's `search()` joins it to the table it indexes
 * and applies that table's rule.
 */
export type IndexTablePolicy = { readonly indexOf: string };

/**
 * A table no profile scope may touch: members, invitations, the sign-in
 * library's tables. Reached only through `systemScope()` and `adminScope()`,
 * and by the scope's own bookkeeping (idempotency keys).
 */
export type SystemTablePolicy = { readonly system: true };

/**
 * The exercise catalog (Phase 3 plan §4.1, decision 2; T3.5): rows that are
 * nobody's, brought in from public sources by the catalog import. Every
 * member reads them through their own scope's `catalog()`; no profile scope
 * writes them, the owner's and admins' included. Only the catalog writer
 * (`data/core/catalog.ts`) writes them, which the job runner makes for a
 * `catalog_import` job of the owner's or an admin's, and nothing else makes.
 */
export type CatalogTablePolicy = { readonly catalog: true };

export type TablePolicy =
  | ProfileTablePolicy
  | SystemTablePolicy
  | IndexTablePolicy
  | CatalogTablePolicy;

const system: SystemTablePolicy = { system: true };
const catalog: CatalogTablePolicy = { catalog: true };

export const POLICY = {
  // The sign-in library's own tables (§5.3).
  user: system,
  session: system,
  account: system,
  verification: system,
  passkey: system,
  two_factor: system,
  rate_limit: system,

  // Members (§6.1).
  members: system,
  invitations: system,
  // Made by the admin route with each reset link; shown to its member by /me (T0.13).
  password_resets: system,
  idempotency_keys: system,
  // Install-wide settings set in the app: the food providers' key and contact.
  install_settings: system,

  // Profile data (§6.1, §6.2): each member's own.
  assets: { owner: "member_id" },
  water_entries: { owner: "member_id" },
  water_containers: { owner: "member_id" },
  custom_nutrients: { owner: "member_id" },
  goal_sets: { owner: "member_id" },
  goal_presets: { owner: "member_id" },
  weekly_goal_plans: { owner: "member_id" },
  calculation_settings: { owner: "member_id" },
  profiles: { owner: "member_id" },
  member_settings: { owner: "member_id" },
  weight_entries: { owner: "member_id" },
  favorites: { owner: "member_id" },
  meal_favorites: { owner: "member_id" },
  meal_types: { owner: "member_id" },
  diary_entries: { owner: "member_id" },

  // Phase 2 (Phase 2 plan §5): every table private. A job is its member's
  // (T2.3): the consumer runs it in that member's own scope.
  jobs: { owner: "member_id" },
  // Check-in (T2.5): a member's own categories and readings.
  measurement_categories: { owner: "member_id" },
  measurements: { owner: "member_id" },
  // Check-in (T2.6): a member's own fasts, mood, mindfulness and sleep.
  fasts: { owner: "member_id" },
  mood_entries: { owner: "member_id" },
  mindful_sessions: { owner: "member_id" },
  sleep_sessions: { owner: "member_id" },
  // Progress photos (T2.7): a member's own, never anyone else's, the owner
  // and admins included.
  progress_photos: { owner: "member_id" },

  // The household library (§4.2, T1.8): the household reads a food unless
  // its maker marks it private; only its maker writes it.
  foods: { owner: "owner_member_id", household: "visibility" },
  // Its search index (§6.3), read only through the scope's search().
  foods_fts: { indexOf: "foods" },
  // Meals are the household library's too (§4.2, T1.11), by the same rule.
  meals: { owner: "owner_member_id", household: "visibility" },

  // Phase 3 (Phase 3 plan §4.1, §5; T3.6). A member's own exercises are the
  // household library's, by the foods' rule; their settings for an
  // exercise, their routines and their plans are theirs alone (decision 3).
  exercises: { owner: "member_id", household: "visibility" },
  exercise_settings: { owner: "member_id" },
  routines: { owner: "member_id" },
  training_plans: { owner: "member_id" },
  // Workouts (T3.7): the member's own, written only by `upsertNewer()`.
  workouts: { owner: "member_id" },
  workout_exercises: { owner: "member_id" },
  workout_sets: { owner: "member_id" },
  shoes: { owner: "member_id" },
  activities: { owner: "member_id" },
  // Fitness tests and run programs (T3.18): the member's alone.
  fitness_tests: { owner: "member_id" },
  program_enrolments: { owner: "member_id" },
  // Alerts on a locked phone (plan §8.1, T3.32): a member's phones and the
  // alerts waiting for them, theirs alone.
  push_subscriptions: { owner: "member_id" },
  timer_alerts: { owner: "member_id" },

  // The exercise catalog (Phase 3 plan §4.1, decision 2; T3.5): read by
  // every member, written only by the catalog import. Nobody's data.
  catalog_exercises: catalog,
  catalog_exercise_images: catalog,
} as const satisfies Record<string, TablePolicy>;

/** The name of a table with an entry in the policy. */
export type PolicyTable = keyof typeof POLICY;

/** The name of a table whose rows belong to a profile. */
export type ProfileTable = {
  [K in PolicyTable]: (typeof POLICY)[K] extends ProfileTablePolicy ? K : never;
}[PolicyTable];

/** The name of a catalog table: read by every member, written only by the import. */
export type CatalogTable = {
  [K in PolicyTable]: (typeof POLICY)[K] extends CatalogTablePolicy ? K : never;
}[PolicyTable];

export function isCatalogPolicy(entry: TablePolicy): entry is CatalogTablePolicy {
  return "catalog" in entry;
}

export function isProfilePolicy(entry: TablePolicy): entry is ProfileTablePolicy {
  return "owner" in entry;
}

export function isIndexPolicy(entry: TablePolicy): entry is IndexTablePolicy {
  return "indexOf" in entry;
}

/** A table's entry, or undefined for a table the policy does not name. */
export function policyFor(tableName: string): TablePolicy | undefined {
  return Object.hasOwn(POLICY, tableName) ? POLICY[tableName as PolicyTable] : undefined;
}

export type PolicyKind = "system" | "private" | "household" | "index" | "catalog";

/** Which of the kinds in §4.2 an entry is. */
export function kindOf(entry: TablePolicy): PolicyKind {
  if (isIndexPolicy(entry)) return "index";
  if (isCatalogPolicy(entry)) return "catalog";
  if (!isProfilePolicy(entry)) return "system";
  return entry.household === undefined ? "private" : "household";
}

/**
 * The policy as text, one table to a line, sorted by name: what the snapshot
 * holds, so that a person reads every change to it.
 */
export function describePolicy(): string {
  const names = (Object.keys(POLICY) as PolicyTable[]).sort();
  const width = Math.max(...names.map((name) => name.length));
  const lines = names.map((name) => {
    const entry: TablePolicy = POLICY[name];
    const parts = [name.padEnd(width), kindOf(entry)];
    if (isProfilePolicy(entry)) parts.push(`owner ${entry.owner}`);
    if (isProfilePolicy(entry) && entry.household !== undefined) {
      parts.push(`household when ${entry.household} = 'household', else its owner alone`);
    }
    if (isIndexPolicy(entry)) parts.push(`of ${entry.indexOf}, read as ${entry.indexOf} is`);
    if (isCatalogPolicy(entry)) {
      parts.push("read by every member, written only by the catalog import");
    }
    return parts.join("  ");
  });
  return `${lines.join("\n")}\n`;
}
