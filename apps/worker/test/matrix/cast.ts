import { env } from "cloudflare:workers";
import { newId } from "@fitnessflare/schema";
import type { ScopeActor } from "../../src/data";
import type { TablePolicy } from "../../src/data/core/policy";

// The permission matrix's fixed cast (implementation plan §4.7): one profile
// under test and everyone who might reach for it. Seeded straight into the
// database, so the matrix does not depend on sign-in.
//
// Each member sees only their own data (the owner's decision of 1 Dec 2026,
// built in T0.15). So the profile's owner, signed in, is the only actor who
// gets anything, and every other member, whatever their role, gets nothing.

export const ACTORS = [
  "owner",
  "readOnlyOwner",
  "otherMember",
  "admin",
  "readOnlyAdmin",
  "installOwner",
  "readOnlyInstallOwner",
  "grantHolder",
  "anonymous",
] as const;
export type ActorName = (typeof ACTORS)[number];

/** Everyone but `anonymous`, who has no member and no scope. */
export const MEMBER_ACTORS = ACTORS.filter(
  (name): name is Exclude<ActorName, "anonymous"> => name !== "anonymous",
);
export type MemberActorName = (typeof MEMBER_ACTORS)[number];

/** The day the fixtures log on. */
export const FIXTURE_DATE = "2026-11-30";

/**
 * What every permission name T0.8 knew, written as `family_grants` stored
 * them: the widest grant there was. `grantHolder` holds it, and must get
 * nothing for it. It goes when T0.18 drops the table.
 */
const EVERY_OLD_PERMISSION = JSON.stringify([
  "diary",
  "checkin",
  "medications",
  "symptoms",
  "reports",
  "foodLibrary",
  "exerciseLibrary",
  "integrations",
]);

/** What the policy says an actor should be able to do to the table in the owner's profile. */
export type Expected = { opens: boolean; read: boolean; write: boolean };

/**
 * - `owner`: their own profile, every profile table, no system table.
 * - `readOnlyOwner`: the same, reading only.
 * - Everyone else: the profile does not open (404), whatever their role and
 *   whatever an old grant says.
 */
export function expected(name: ActorName, entry: TablePolicy): Expected {
  const profileTable = !("system" in entry);
  if (name === "owner") return { opens: true, read: profileTable, write: profileTable };
  if (name === "readOnlyOwner") return { opens: true, read: profileTable, write: false };
  return { opens: false, read: false, write: false };
}

export type CastMember = { id: string; email: string; actor: ScopeActor };
export type Cast = { [K in MemberActorName]: CastMember } & { ownerId: string };

type Person = Exclude<MemberActorName, "readOnlyOwner" | "readOnlyAdmin" | "readOnlyInstallOwner">;
type Role = "owner" | "admin" | "member";

/**
 * Seeds a fresh cast: new members, so each table and route has its own. `tag`
 * keeps the addresses apart. Invented people at example.com.
 *
 * - `owner` owns the profile under test. They are a member to the install,
 *   so that the owner of the install is someone else (`installOwner`).
 * - `otherMember` is another member of the household.
 * - `admin` manages the install, and sees no one's data for it.
 * - `installOwner` owns the install, and sees no one's data for it either.
 * - `readOnlyAdmin` and `readOnlyInstallOwner` are those two with a read-only
 *   credential: they may read the admin routes and write nothing (issue #20).
 * - `grantHolder` holds a grant from the owner in `family_grants`, made before
 *   T0.15 with every permission there was, never revoked and never ending.
 */
export async function seedCast(tag: string): Promise<Cast> {
  const now = new Date().toISOString();
  const roles: Record<Person, Role> = {
    owner: "member",
    otherMember: "member",
    admin: "admin",
    installOwner: "owner",
    grantHolder: "member",
  };
  const people = Object.fromEntries(
    Object.entries(roles).map(([name, role]) => {
      const id = newId();
      const email = `${name.toLowerCase()}.${tag.replaceAll("_", "-")}@example.com`;
      return [name, { id, email, role }];
    }),
  ) as Record<Person, { id: string; email: string; role: Role }>;

  const statements = Object.entries(people).map(([name, person]) =>
    env.DB.prepare(
      `INSERT INTO members (id, email, display_name, role, status, time_zone, version, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'active', 'UTC', 1, ?, ?)`,
    ).bind(person.id, person.email, `${name} ${tag}`, person.role, now, now),
  );
  statements.push(
    env.DB.prepare(
      `INSERT INTO family_grants (id, owner_member_id, grantee_member_id, permissions, ends_on, revoked_at, version, created_at, updated_at)
       VALUES (?, ?, ?, ?, NULL, NULL, 1, ?, ?)`,
    ).bind(newId(), people.owner.id, people.grantHolder.id, EVERY_OLD_PERMISSION, now, now),
  );
  await env.DB.batch(statements);

  const member = (name: Person, limit: "full" | "readOnly" = "full"): CastMember => ({
    id: people[name].id,
    email: people[name].email,
    actor: { member: { id: people[name].id, role: people[name].role }, limit },
  });
  return {
    ownerId: people.owner.id,
    owner: member("owner"),
    readOnlyOwner: member("owner", "readOnly"),
    otherMember: member("otherMember"),
    admin: member("admin"),
    readOnlyAdmin: member("admin", "readOnly"),
    installOwner: member("installOwner"),
    readOnlyInstallOwner: member("installOwner", "readOnly"),
    grantHolder: member("grantHolder"),
  };
}
