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
 * The household library kind (foods and meals every member may read unless
 * marked private) arrives with its first table, in T1.8.
 */
export type ProfileTablePolicy = {
  readonly owner: string;
};

/**
 * A table no profile scope may touch: members, invitations, the sign-in
 * library's tables. Reached only through `systemScope()` and `adminScope()`,
 * and by the scope's own bookkeeping (idempotency keys).
 */
export type SystemTablePolicy = { readonly system: true };

export type TablePolicy = ProfileTablePolicy | SystemTablePolicy;

const system: SystemTablePolicy = { system: true };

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
  // Read and written by nothing since T0.15; T0.18 drops them, a release after
  // the code that stopped reading them (§6.1).
  family_grants: system,
  audit_events: system,

  // Profile data (§6.1): each member's own.
  assets: { owner: "member_id" },
  water_entries: { owner: "member_id" },
} as const satisfies Record<string, TablePolicy>;

/** The name of a table with an entry in the policy. */
export type PolicyTable = keyof typeof POLICY;

/** The name of a table whose rows belong to a profile. */
export type ProfileTable = {
  [K in PolicyTable]: (typeof POLICY)[K] extends ProfileTablePolicy ? K : never;
}[PolicyTable];

export function isProfilePolicy(entry: TablePolicy): entry is ProfileTablePolicy {
  return !("system" in entry);
}

/** A table's entry, or undefined for a table the policy does not name. */
export function policyFor(tableName: string): TablePolicy | undefined {
  return Object.hasOwn(POLICY, tableName) ? POLICY[tableName as PolicyTable] : undefined;
}

export type PolicyKind = "system" | "private";

/** Which of the kinds in §4.2 an entry is. */
export function kindOf(entry: TablePolicy): PolicyKind {
  return isProfilePolicy(entry) ? "private" : "system";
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
    return parts.join("  ");
  });
  return `${lines.join("\n")}\n`;
}
