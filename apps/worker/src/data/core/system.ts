import { lte } from "drizzle-orm";
import { bucket, type Database, type Orm, orm } from "./database";
import { Forbidden } from "./errors";
import { isProfilePolicy, POLICY, type ProfileTable } from "./policy";
import { idempotencyKeys, members } from "./schema";
import type { ScopeActor } from "./scope";

// The way into system tables: members, invitations and the sign-in
// library's (implementation plan §4.4). No profile scope reaches them. The
// functions in data/core that read or write them take one of these two
// scopes, never the database token, and `pnpm check:data` lists the files
// allowed to make each.

let systemOrmOf: (scope: SystemScope) => Orm;
let systemBucketOf: (scope: SystemScope) => R2Bucket;
let adminOrmOf: (scope: AdminScope) => Orm;

/**
 * For code that acts for the install rather than for a member: the sign-in
 * middleware and the library's hooks, and (from Phase 2) jobs. It says why,
 * so a reader of the call sees the reason.
 */
export class SystemScope {
  readonly reason: string;
  readonly #orm: Orm;
  readonly #bucket: R2Bucket;

  private constructor(db: Orm, blobs: R2Bucket, reason: string) {
    this.#orm = db;
    this.#bucket = blobs;
    this.reason = reason;
  }

  static {
    systemOrmOf = (scope) => scope.#orm;
    systemBucketOf = (scope) => scope.#bucket;
  }

  /** @internal Use `systemScope()`. */
  static open(database: Database, reason: string): SystemScope {
    return new SystemScope(orm(database), bucket(database), reason);
  }
}

/**
 * For the admin routes: an owner or admin managing members and invitations.
 * Being an admin gives no access to anyone's data; this scope reaches system
 * tables only. A read-only credential may read through it and not write.
 */
export class AdminScope {
  readonly actorMemberId: string;
  readonly readOnly: boolean;
  readonly #orm: Orm;

  private constructor(db: Orm, actor: ScopeActor) {
    this.#orm = db;
    this.actorMemberId = actor.member.id;
    this.readOnly = actor.limit === "readOnly";
  }

  static {
    adminOrmOf = (scope) => scope.#orm;
  }

  /** @internal Use `adminScope()`. */
  static open(database: Database, actor: ScopeActor): AdminScope {
    const { role } = actor.member;
    if (role !== "owner" && role !== "admin") {
      throw new Forbidden("Only the owner and admins can do this");
    }
    return new AdminScope(orm(database), actor);
  }
}

/** A scope for the install's own work. `reason` says what for. */
export function systemScope(database: Database, reason: string): SystemScope {
  return SystemScope.open(database, reason);
}

/** A scope for an owner or admin managing the install. Anyone else gets `Forbidden`. */
export function adminScope(database: Database, actor: ScopeActor): AdminScope {
  return AdminScope.open(database, actor);
}

/**
 * The query builder behind a system or admin scope, for data/core only. Asked
 * for writing, an admin scope with a read-only credential is refused.
 */
export function systemOrm(scope: SystemScope | AdminScope, access: "read" | "write"): Orm {
  if (scope instanceof SystemScope) return systemOrmOf(scope);
  if (access === "write" && scope.readOnly) {
    throw new Forbidden("A read-only credential cannot write");
  }
  return adminOrmOf(scope);
}

/** The bucket behind a system scope, for data/core only (the catalog writer, T3.5). */
export function systemBucket(scope: SystemScope): R2Bucket {
  return systemBucketOf(scope);
}

/** How long an idempotency key's answer is kept: a day, as `Scope.recall()` reads it (§3.1). */
const IDEMPOTENCY_KEY_MS = 24 * 60 * 60 * 1000;

/**
 * Deletes every idempotency key older than a day (the daily sweep, T2.3).
 * `recall()` already ignores them; this only stops the table growing. A
 * system table, so one statement for the install.
 */
export async function forgetOldIdempotencyKeys(scope: SystemScope, now: Date): Promise<void> {
  const cutoff = new Date(now.getTime() - IDEMPOTENCY_KEY_MS).toISOString();
  await systemOrmOf(scope).delete(idempotencyKeys).where(lte(idempotencyKeys.createdAt, cutoff));
}

/**
 * Deletes the objects kept under the ID of a member who no longer exists
 * (the daily sweep, T2.3, Phase 2 plan §4.3). Keys are
 * `<table>/<profile ID>/<row ID>`; a member's own objects are swept through
 * their own scope, and this reaches only the prefixes no member row names.
 * Answers how many objects went.
 */
export async function removeObjectsOfFormerMembers(
  scope: SystemScope,
  table: ProfileTable,
): Promise<number> {
  const policy = POLICY[table];
  if (!isProfilePolicy(policy)) throw new Error(`${table} is not a profile table`);
  const blobs = systemBucketOf(scope);
  const db = systemOrmOf(scope);

  const profiles: string[] = [];
  let cursor: string | undefined;
  do {
    const listed = await blobs.list({ prefix: `${table}/`, delimiter: "/", cursor });
    for (const prefix of listed.delimitedPrefixes) {
      profiles.push(prefix.slice(table.length + 1, -1));
    }
    cursor = listed.truncated ? listed.cursor : undefined;
  } while (cursor !== undefined);
  if (profiles.length === 0) return 0;

  const known = new Set((await db.select({ id: members.id }).from(members)).map((row) => row.id));
  let removed = 0;
  for (const profileId of profiles) {
    if (known.has(profileId)) continue;
    let page: string | undefined;
    do {
      const listed = await blobs.list({ prefix: `${table}/${profileId}/`, cursor: page });
      const keys = listed.objects.map((object) => object.key);
      if (keys.length > 0) await blobs.delete(keys);
      removed += keys.length;
      page = listed.truncated ? listed.cursor : undefined;
    } while (page !== undefined);
  }
  return removed;
}
