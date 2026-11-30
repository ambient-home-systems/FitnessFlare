import type { Permission } from "@fitnessflare/schema";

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

/**
 * A table whose rows belong to one profile. `owner` is the column that names
 * the profile. The owner may always read and write their own rows (unless
 * their credential is read-only). Family may read with any permission in
 * `read`, and write with any in `write`; every permission in `write` is also
 * in `read`.
 *
 * - Private: `read` and `write` are both empty.
 * - Shared, owner writes: `read` lists permissions, `write` is empty.
 * - Shared, family writes: both list permissions.
 *
 * The household library kind (foods and meals every member may read unless
 * marked private) arrives with its first table, in T1.8.
 */
export type ProfileTablePolicy = {
  readonly owner: string;
  readonly read: readonly Permission[];
  readonly write: readonly Permission[];
};

/**
 * A table no profile scope may touch: members, invitations, grants, the
 * sign-in library's tables. Reached only through `systemScope()` and
 * `adminScope()`, and by the scope's own bookkeeping (audit rows, idempotency
 * keys, reading grants).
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

  // Members and how they share (§6.1).
  members: system,
  invitations: system,
  family_grants: system,
  audit_events: system,
  idempotency_keys: system,

  // Profile data (§6.1).
  // Private: the owner alone, whatever a grant holds (§9).
  assets: { owner: "member_id", read: [], write: [] },
  water_entries: { owner: "member_id", read: ["diary", "reports"], write: ["diary"] },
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

export type PolicyKind = "system" | "private" | "shared, owner writes" | "shared, family writes";

/** Which of the kinds in §4.2 an entry is. */
export function kindOf(entry: TablePolicy): PolicyKind {
  if (!isProfilePolicy(entry)) return "system";
  if (entry.write.length > 0) return "shared, family writes";
  if (entry.read.length > 0) return "shared, owner writes";
  return "private";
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
    if (isProfilePolicy(entry)) {
      parts.push(
        `owner ${entry.owner}`,
        `read [${entry.read.join(", ")}]`,
        `write [${entry.write.join(", ")}]`,
      );
    }
    return parts.join("  ");
  });
  return `${lines.join("\n")}\n`;
}
