import { env } from "cloudflare:workers";
import { newId, PERMISSIONS, type Permission } from "@fitnessflare/schema";
import type { ScopeActor } from "../../src/data";
import type { ProfileTablePolicy, TablePolicy } from "../../src/data/core/policy";

// The permission matrix's fixed cast (implementation plan §4.7): one profile
// under test and everyone who might reach for it. Seeded straight into the
// database, so the matrix does not depend on sign-in.

export const ACTORS = [
  "owner",
  "writer",
  "reader",
  "otherArea",
  "expired",
  "revoked",
  "stranger",
  "admin",
  "readOnlyOwner",
  "anonymous",
] as const;
export type ActorName = (typeof ACTORS)[number];

/** Everyone but `anonymous`, who has no member and no scope. */
export const MEMBER_ACTORS = ACTORS.filter(
  (name): name is Exclude<ActorName, "anonymous"> => name !== "anonymous",
);
export type MemberActorName = (typeof MEMBER_ACTORS)[number];

/** The day the fixtures log on, and the day before the grants' "today". */
export const FIXTURE_DATE = "2026-11-30";

/**
 * The grant each actor holds from the owner, worked out from the table's
 * entry so that the same cast tests every table:
 *
 * - `writer`, `expired` and `revoked` hold the table's write permissions; for
 *   a table family may not write, every permission, the widest grant there is.
 * - `reader` holds `reports` only.
 * - `otherArea` holds one permission that neither reads nor writes the table.
 */
export function grantsFor(entry: ProfileTablePolicy) {
  const writer: Permission[] = entry.write.length > 0 ? [...entry.write] : [...PERMISSIONS];
  const touches = new Set<Permission>([...entry.read, ...entry.write]);
  const unrelated = PERMISSIONS.find((permission) => !touches.has(permission));
  if (unrelated === undefined) throw new Error("Every permission touches this table");
  return {
    writer,
    reader: ["reports"] as Permission[],
    otherArea: [unrelated],
    expired: writer,
    revoked: writer,
  };
}

/** What the policy says an actor should be able to do to the table in the owner's profile. */
export type Expected = { opens: boolean; read: boolean; write: boolean };

export function expected(name: ActorName, entry: TablePolicy): Expected {
  if (name === "anonymous") return { opens: false, read: false, write: false };
  if (name === "owner") return { opens: true, read: true, write: true };
  if (name === "readOnlyOwner") return { opens: true, read: true, write: false };
  if (name === "expired" || name === "revoked" || name === "stranger" || name === "admin") {
    return { opens: false, read: false, write: false };
  }
  if ("system" in entry) return { opens: true, read: false, write: false };
  const held = new Set(grantsFor(entry)[name]);
  return {
    opens: true,
    read: entry.read.some((permission) => held.has(permission)),
    write: entry.write.some((permission) => held.has(permission)),
  };
}

export type CastMember = { id: string; email: string; actor: ScopeActor };
export type Cast = { [K in MemberActorName]: CastMember } & { ownerId: string };

/** The date before today in UTC, which is the owner's time zone in the cast. */
function yesterday(): string {
  return new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
}

/**
 * Seeds the cast for one table: fresh members, so each table's cast has its
 * own grants, and the grants worked out from the table's entry. `tag` keeps
 * the addresses apart. Invented people at example.com.
 */
export async function seedCast(tag: string, entry: TablePolicy): Promise<Cast> {
  const now = new Date().toISOString();
  const roles: Record<Exclude<MemberActorName, "readOnlyOwner">, string> = {
    owner: "member",
    writer: "member",
    reader: "member",
    otherArea: "member",
    expired: "member",
    revoked: "member",
    stranger: "member",
    admin: "admin",
  };
  const people = Object.fromEntries(
    Object.entries(roles).map(([name, role]) => {
      const id = newId();
      const email = `${name.toLowerCase()}.${tag.replaceAll("_", "-")}@example.com`;
      return [name, { id, email, role }];
    }),
  ) as Record<keyof typeof roles, { id: string; email: string; role: string }>;

  const statements = Object.entries(people).map(([name, person]) =>
    env.DB.prepare(
      `INSERT INTO members (id, email, display_name, role, status, time_zone, version, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'active', 'UTC', 1, ?, ?)`,
    ).bind(person.id, person.email, `${name} ${tag}`, person.role, now, now),
  );

  const grants = "system" in entry ? grantsFor(SYSTEM_GRANT_BASIS) : grantsFor(entry);
  const grant = (name: keyof typeof grants, endsOn: string | null, revokedAt: string | null) =>
    env.DB.prepare(
      `INSERT INTO family_grants (id, owner_member_id, grantee_member_id, permissions, ends_on, revoked_at, version, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`,
    ).bind(
      newId(),
      people.owner.id,
      people[name].id,
      JSON.stringify(grants[name]),
      endsOn,
      revokedAt,
      now,
      now,
    );
  statements.push(
    grant("writer", null, null),
    grant("reader", null, null),
    grant("otherArea", null, null),
    grant("expired", yesterday(), null),
    grant("revoked", null, now),
  );
  await env.DB.batch(statements);

  const member = (name: keyof typeof roles, limit: "full" | "readOnly" = "full"): CastMember => ({
    id: people[name].id,
    email: people[name].email,
    actor: {
      member: { id: people[name].id, role: people[name].role as "member" | "admin" },
      limit,
    },
  });
  return {
    ownerId: people.owner.id,
    owner: member("owner"),
    writer: member("writer"),
    reader: member("reader"),
    otherArea: member("otherArea"),
    expired: member("expired"),
    revoked: member("revoked"),
    stranger: member("stranger"),
    admin: member("admin"),
    readOnlyOwner: member("owner", "readOnly"),
  };
}

/**
 * For a system table, the grants are those of a family-written table: every
 * family member then holds a real grant, and must still reach nothing.
 */
const SYSTEM_GRANT_BASIS: ProfileTablePolicy = {
  owner: "member_id",
  read: ["diary", "reports"],
  write: ["diary"],
};
