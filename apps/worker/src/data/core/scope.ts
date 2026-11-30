import {
  GrantPermissions,
  Id,
  type MemberRole,
  newId,
  type Permission,
} from "@fitnessflare/schema";
import {
  and,
  eq,
  getTableColumns,
  getTableName,
  type InferInsertModel,
  type InferSelectModel,
  type SQL,
  sql,
} from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import type { SQLiteColumn, SQLiteTable } from "drizzle-orm/sqlite-core";
import { bucket, type Database, type Orm, orm } from "./database";
import { ContentMismatch, Forbidden, IdempotencyKeyReused, NotFound } from "./errors";
import { isProfilePolicy, type ProfileTable, type ProfileTablePolicy, policyFor } from "./policy";
import { familyGrants, idempotencyKeys, members } from "./schema";

// SCOPES: an actor's opened view of one profile (implementation plan §4.3,
// §4.4). Every repository function takes one, and reaches rows only through
// its helpers, which read the policy table before building any SQL.

/** What a credential allows: everything, or reading only (an API key, from Phase 4). */
export type CredentialLimit = "full" | "readOnly";

/**
 * What the data layer needs to know about who is asking. The sign-in
 * middleware's actor (`src/auth/types.ts`) is one of these.
 */
export type ScopeActor = {
  readonly member: { readonly id: string; readonly role: MemberRole };
  readonly limit: CredentialLimit;
};

/** The word a route may use for the actor's own profile. */
export const OWN_PROFILE = "me";

/** How long an idempotency key's answer is kept (§3.1). */
const IDEMPOTENCY_KEY_MS = 24 * 60 * 60 * 1000;

/** Keys a caller can never pass to `insert()` or `update()`: owners, and what the helpers set. */
type ManagedKeys =
  | "memberId"
  | "ownerMemberId"
  | "createdByMemberId"
  | "createdAt"
  | "updatedAt"
  | "version";

type Column = { readonly key: string; readonly column: SQLiteColumn };

/** A profile table as the helpers need it: its policy and the columns they fill or filter on. */
type ProfileTableInfo = {
  readonly name: string;
  readonly policy: ProfileTablePolicy;
  readonly id: Column;
  readonly owner: Column;
  readonly createdBy: Column | undefined;
  readonly createdAt: Column | undefined;
  readonly updatedAt: Column | undefined;
  readonly version: Column | undefined;
};

const tableInfo = new WeakMap<SQLiteTable, ProfileTableInfo | null>();

/** A table's policy and columns, or null for a system table or one with no entry. */
function profileTable(table: SQLiteTable): ProfileTableInfo | null {
  const known = tableInfo.get(table);
  if (known !== undefined) return known;

  const name = getTableName(table);
  const policy = policyFor(name);
  let info: ProfileTableInfo | null = null;
  if (policy !== undefined && isProfilePolicy(policy)) {
    const columns = Object.entries(getTableColumns(table) as Record<string, SQLiteColumn>);
    const find = (sqlName: string): Column | undefined => {
      const found = columns.find(([, column]) => column.name === sqlName);
      return found ? { key: found[0], column: found[1] } : undefined;
    };
    const id = find("id");
    const owner = find(policy.owner);
    if (id === undefined || owner === undefined) {
      throw new Error(`The table ${name} has no id or no ${policy.owner} column`);
    }
    info = {
      name,
      policy,
      id,
      owner,
      createdBy: find("created_by_member_id"),
      createdAt: find("created_at"),
      updatedAt: find("updated_at"),
      version: find("version"),
    };
  }
  tableInfo.set(table, info);
  return info;
}

/** Refuses values that name an owner or a column the helpers set. */
function checkValues(info: ProfileTableInfo, values: Record<string, unknown>) {
  for (const key of Object.keys(values)) {
    if (key === info.owner.key) {
      throw new Error(`${info.name}: the scope sets ${info.policy.owner} itself`);
    }
    for (const managed of [info.createdBy, info.createdAt, info.updatedAt, info.version]) {
      if (managed !== undefined && key === managed.key) {
        throw new Error(`${info.name}: the scope sets ${managed.column.name} itself`);
      }
    }
  }
}

type BatchStatement = BatchItem<"sqlite">;

let statementOf: (write: Write) => {
  scope: Scope;
  statement: BatchStatement;
  audit: BatchStatement | null;
};
let makeWrite: <R>(
  scope: Scope,
  statement: BatchStatement,
  audit: BatchStatement | null,
) => Write<R>;

/**
 * One statement made by a scope's helper, to be run by that scope's
 * `write()`. `R` is what the statement answers. A repository cannot make one
 * any other way, so everything it writes has passed the policy check.
 */
export class Write<R = unknown> {
  readonly #scope: Scope;
  readonly #statement: BatchStatement;
  readonly #audit: BatchStatement | null;
  /** Never set: carries the answer's type. */
  declare readonly answer: R;

  private constructor(scope: Scope, statement: BatchStatement, audit: BatchStatement | null) {
    this.#scope = scope;
    this.#statement = statement;
    this.#audit = audit;
  }

  static {
    statementOf = (write) => ({
      scope: write.#scope,
      statement: write.#statement,
      audit: write.#audit,
    });
    makeWrite = (scope, statement, audit) => new Write(scope, statement, audit);
  }
}

type Answers<W extends readonly Write[]> = { -readonly [K in keyof W]: W[K]["answer"] };

let makeScope: (
  db: Orm,
  blobs: R2Bucket,
  actor: ScopeActor,
  profileId: string,
  permissions: ReadonlySet<Permission> | "all",
) => Scope;

/**
 * An actor's view of one profile, with its rights already worked out. Made
 * only by `openProfile()`. It never changes who the actor is: a write by
 * someone other than the owner records them, in an audit row and in the
 * row's `created_by_member_id`.
 */
export class Scope {
  /** The profile's ID, which is its owner's member ID. */
  readonly profileId: string;
  /** The member making the request. */
  readonly actorMemberId: string;
  /** Whether the profile is the actor's own. */
  readonly own: boolean;
  /** Whether the actor's credential allows reading only. */
  readonly readOnly: boolean;
  /** What the actor's grant allows, or `all` in their own profile. */
  readonly permissions: ReadonlySet<Permission> | "all";
  readonly #orm: Orm;
  readonly #bucket: R2Bucket;

  private constructor(
    db: Orm,
    blobs: R2Bucket,
    actor: ScopeActor,
    profileId: string,
    permissions: ReadonlySet<Permission> | "all",
  ) {
    this.#orm = db;
    this.#bucket = blobs;
    this.profileId = profileId;
    this.actorMemberId = actor.member.id;
    this.own = profileId === actor.member.id;
    this.readOnly = actor.limit === "readOnly";
    this.permissions = permissions;
  }

  static {
    makeScope = (db, blobs, actor, profileId, permissions) =>
      new Scope(db, blobs, actor, profileId, permissions);
  }

  /** Whether this scope may read the table's rows. A system table: never. */
  canRead(table: ProfileTable | string): boolean {
    const policy = policyFor(table);
    if (policy === undefined || !isProfilePolicy(policy)) return false;
    return this.#holdsAny(policy.read);
  }

  /** Whether this scope may write the table's rows. A system table: never. */
  canWrite(table: ProfileTable | string): boolean {
    const policy = policyFor(table);
    if (policy === undefined || !isProfilePolicy(policy) || this.readOnly) return false;
    return this.#holdsAny(policy.write);
  }

  #holdsAny(list: readonly Permission[]): boolean {
    if (this.permissions === "all") return true;
    const held = this.permissions;
    return list.some((permission) => held.has(permission));
  }

  /** The table's policy and columns, once the right has been checked. */
  #check(table: SQLiteTable, access: "read" | "write"): ProfileTableInfo {
    const info = profileTable(table);
    const name = getTableName(table);
    if (info === null) throw new Forbidden(`No profile may reach ${name}`);
    if (access === "read" ? !this.canRead(name) : !this.canWrite(name)) {
      throw new Forbidden(`You cannot ${access} ${name} in this profile`);
    }
    return info;
  }

  /** The profile's own rows of a table, as a condition. */
  #own(info: ProfileTableInfo): SQL {
    return eq(info.owner.column, this.profileId);
  }

  /**
   * Starts a select of the profile's rows of a table, filtered to the
   * profile and to any further conditions. Throws `Forbidden` if the scope
   * may not read the table.
   */
  rows<T extends SQLiteTable>(table: T, ...where: (SQL | undefined)[]) {
    const info = this.#check(table, "read");
    return this.#orm
      .select()
      .from(table)
      .where(and(this.#own(info), ...where));
  }

  /**
   * Inserts a row into the profile, with the client's ID. The scope sets the
   * owner, who made it and when; a caller cannot name another owner. Sending
   * it again does nothing (`ON CONFLICT DO NOTHING`); the answer is then
   * empty, and the repository reads the row back through the scope.
   */
  insert<T extends SQLiteTable>(
    table: T,
    values: Omit<InferInsertModel<T>, ManagedKeys>,
  ): Write<InferSelectModel<T>[]> {
    const info = this.#check(table, "write");
    const given = values as Record<string, unknown>;
    checkValues(info, given);
    const id = given[info.id.key];
    if (typeof id !== "string") throw new Error(`${info.name}: a create takes the client's ID`);

    const now = new Date().toISOString();
    const row: Record<string, unknown> = { ...given, [info.owner.key]: this.profileId };
    if (info.createdBy) row[info.createdBy.key] = this.actorMemberId;
    if (info.createdAt) row[info.createdAt.key] = now;
    if (info.updatedAt) row[info.updatedAt.key] = now;

    const statement = this.#orm
      .insert(table as SQLiteTable)
      // Cast: the row is the caller's values plus the columns set above.
      .values(row as never)
      .onConflictDoNothing({ target: info.id.column })
      .returning();
    return makeWrite(this, statement, this.#audit(info, id, "create"));
  }

  /**
   * Changes a row of the profile if it is still at the version the caller
   * read, and moves it to the next version. The answer is the changed row, or
   * nothing when the row is missing, belongs elsewhere or has moved on.
   */
  update<T extends SQLiteTable>(
    table: T,
    id: string,
    version: number,
    values: Partial<Omit<InferInsertModel<T>, ManagedKeys | "id">>,
  ): Write<InferSelectModel<T>[]> {
    const info = this.#check(table, "write");
    const given = values as Record<string, unknown>;
    checkValues(info, given);
    if (info.id.key in given) throw new Error(`${info.name}: an update cannot change the ID`);
    if (info.version === undefined || info.updatedAt === undefined) {
      throw new Error(`${info.name} is not versioned`);
    }

    const statement = this.#orm
      .update(table as SQLiteTable)
      // Cast: the caller's values plus the version and time set here.
      .set({
        ...given,
        [info.version.key]: sql`${info.version.column} + 1`,
        [info.updatedAt.key]: new Date().toISOString(),
      } as never)
      .where(and(eq(info.id.column, id), this.#own(info), eq(info.version.column, version)))
      .returning();
    return makeWrite(this, statement, this.#audit(info, id, "update"));
  }

  /** Deletes a row of the profile. Deleting one already gone changes nothing. */
  remove<T extends SQLiteTable>(table: T, id: string): Write<unknown> {
    const info = this.#check(table, "write");
    const statement = this.#orm
      .delete(table as SQLiteTable)
      .where(and(eq(info.id.column, id), this.#own(info)));
    return makeWrite(this, statement, this.#audit(info, id, "delete"));
  }

  /**
   * The key of the object kept beside a row of a profile table (§9):
   * `<table>/<profile ID>/<row ID>`. Derived, never stored, and always inside
   * this profile, so a scope can reach no other profile's objects.
   */
  #objectKey(info: ProfileTableInfo, id: string): string {
    if (!Id.safeParse(id).success) throw new NotFound();
    return `${info.name}/${this.profileId}/${id}`;
  }

  /**
   * Streams `body` to R2 as the object beside a row of the profile, without
   * holding it whole. It must be exactly `expected.bytes` long and have the
   * SHA-256 `expected.sha256` (hex, lower case), or this throws
   * `ContentMismatch` and leaves nothing under the key. Throws `Forbidden`
   * before reading a byte if the scope may not write the table.
   *
   * The length is held by a `FixedLengthStream`, which R2 needs anyway to
   * take a stream, and the digest is passed to R2 to check. The Worker also
   * counts and hashes the bytes itself as they pass, because R2's documentation
   * does not say what a wrong digest does: an object that turns out wrong is
   * deleted before this throws.
   */
  async putObject<T extends SQLiteTable>(
    table: T,
    id: string,
    body: ReadableStream<Uint8Array>,
    expected: { readonly bytes: number; readonly sha256: string },
  ): Promise<void> {
    const info = this.#check(table, "write");
    const key = this.#objectKey(info, id);

    const digest = new crypto.DigestStream("SHA-256");
    const hashing = digest.getWriter();
    let seen = 0;
    let ended = false;
    const measure = new TransformStream<Uint8Array, Uint8Array>({
      async transform(chunk, controller) {
        seen += chunk.byteLength;
        await hashing.write(chunk);
        controller.enqueue(chunk);
      },
      async flush() {
        ended = true;
        await hashing.close();
      },
    });
    const content = body.pipeThrough(measure).pipeThrough(new FixedLengthStream(expected.bytes));

    const matches = async () =>
      ended && seen === expected.bytes && hex(await digest.digest) === expected.sha256;

    try {
      await this.#bucket.put(key, content, { sha256: expected.sha256 });
    } catch (error) {
      // A wrong length errors the stream, and R2 may refuse a wrong digest.
      // Anything else (R2 failing) is not the client's mistake.
      if (!(await matches())) throw new ContentMismatch();
      throw error;
    }
    if (!(await matches())) {
      await this.#bucket.delete(key);
      throw new ContentMismatch();
    }
  }

  /**
   * The object beside a row of the profile, as R2 gives it: its body is a
   * stream, never read here. Null when there is none. Throws `Forbidden` if
   * the scope may not read the table.
   */
  async getObject<T extends SQLiteTable>(table: T, id: string): Promise<R2ObjectBody | null> {
    const info = this.#check(table, "read");
    return await this.#bucket.get(this.#objectKey(info, id));
  }

  /**
   * Deletes the object beside a row of the profile. Deleting one already gone
   * changes nothing. Throws `Forbidden` if the scope may not write the table.
   */
  async removeObject<T extends SQLiteTable>(table: T, id: string): Promise<void> {
    const info = this.#check(table, "write");
    await this.#bucket.delete(this.#objectKey(info, id));
  }

  /**
   * The audit row for a write by someone other than the owner (§4.8), or
   * null for the owner's own. It goes into the batch straight after its
   * write and is added only if that write changed a row: SQLite's
   * `changes()` reports the statement before it on the same connection, and
   * a D1 batch runs on one connection as one transaction. So a create sent
   * twice, or an update with a stale version, records nothing.
   */
  #audit(
    info: ProfileTableInfo,
    rowId: string,
    action: "create" | "update" | "delete",
  ): BatchStatement | null {
    if (this.own) return null;
    return this.#orm.run(sql`
      INSERT INTO audit_events (id, at, actor_member_id, profile_member_id, table_name, row_id, action)
      SELECT ${newId()}, ${new Date().toISOString()}, ${this.actorMemberId}, ${this.profileId},
        ${info.name}, ${rowId}, ${action}
      WHERE changes() > 0
    `);
  }

  /**
   * Runs writes made by this scope's helpers as one batch: one transaction,
   * which rolls back whole if a statement fails (§3.1). Answers what each
   * write answered, in order.
   */
  async write<const W extends readonly [Write, ...Write[]]>(writes: W): Promise<Answers<W>> {
    const items: BatchStatement[] = [];
    const positions: number[] = [];
    for (const write of writes) {
      const { scope, statement, audit } = statementOf(write);
      if (scope !== this) throw new Error("A write belongs to the scope that made it");
      positions.push(items.length);
      items.push(statement);
      if (audit !== null) items.push(audit);
    }
    const results = await this.#orm.batch(items as [BatchStatement, ...BatchStatement[]]);
    return positions.map((position) => results[position]) as Answers<W>;
  }

  /**
   * For a query the other helpers cannot express: a join, or an aggregate
   * for a report. Checks that the scope may read every table named, then
   * hands the builder the query builder and `own(table)`, the condition that
   * keeps a table to this profile's rows. It is the one sharp tool: the
   * builder must apply `own()` to every table it names, each use carries a
   * comment saying why, and each has a matrix case of its own.
   */
  query<R>(
    tables: readonly SQLiteTable[],
    build: (db: Orm, own: (table: SQLiteTable) => SQL) => R,
  ): R {
    const infos = new Map(tables.map((table) => [table, this.#check(table, "read")] as const));
    return build(this.#orm, (table) => {
      const info = infos.get(table);
      if (info === undefined) throw new Error(`${getTableName(table)} was not named to query()`);
      return this.#own(info);
    });
  }

  /**
   * The stored answer to a command sent before with this `Idempotency-Key`
   * by the same member, or null. A key used for a different route throws
   * `IdempotencyKeyReused`. Keys older than a day are forgotten.
   */
  async recall(key: string, route: string): Promise<{ status: number; body: unknown } | null> {
    const cutoff = new Date(Date.now() - IDEMPOTENCY_KEY_MS).toISOString();
    const row = await this.#orm
      .select()
      .from(idempotencyKeys)
      .where(and(eq(idempotencyKeys.memberId, this.actorMemberId), eq(idempotencyKeys.key, key)))
      .get();
    if (row === undefined || row.createdAt <= cutoff) return null;
    if (row.route !== route) throw new IdempotencyKeyReused();
    return { status: row.status, body: JSON.parse(row.body) };
  }

  /**
   * Stores a command's answer under its `Idempotency-Key`, to go in the same
   * `write()` as the command's rows. A key older than a day is replaced.
   */
  remember(key: string, route: string, status: number, body: unknown): Write<unknown> {
    if (this.readOnly) throw new Forbidden("A read-only credential cannot write");
    if (key.length === 0 || key.length > 200)
      throw new Error("An idempotency key is 1 to 200 characters");
    const now = new Date();
    const cutoff = new Date(now.getTime() - IDEMPOTENCY_KEY_MS).toISOString();
    const values = {
      memberId: this.actorMemberId,
      key,
      route,
      status,
      body: JSON.stringify(body),
      createdAt: now.toISOString(),
    };
    const statement = this.#orm
      .insert(idempotencyKeys)
      .values(values)
      .onConflictDoUpdate({
        target: [idempotencyKeys.memberId, idempotencyKeys.key],
        set: { route, status, body: values.body, createdAt: values.createdAt },
        setWhere: sql`${idempotencyKeys.createdAt} <= ${cutoff}`,
      });
    return makeWrite(this, statement, null);
  }
}

/** Bytes as lower-case hex. */
function hex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Today's date where the profile's owner lives: `YYYY-MM-DD`. UTC if the zone is unknown. */
export function localDateIn(timeZone: string, now: Date): string {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

/** A grant as stored, with its owner's time zone. */
export type GrantRow = {
  readonly permissions: string;
  readonly endsOn: string | null;
  readonly revokedAt: string | null;
  readonly ownerTimeZone: string;
};

/**
 * The permissions a grant gives now, or null when it gives nothing: revoked,
 * past its last day in the owner's time zone, or with no permission in it.
 */
export function grantInForce(grant: GrantRow, now: Date): ReadonlySet<Permission> | null {
  if (grant.revokedAt !== null) return null;
  if (grant.endsOn !== null && grant.endsOn < localDateIn(grant.ownerTimeZone, now)) return null;
  // Checked on read as on write; a stored grant that does not parse is a bug, and answers 500.
  const permissions = GrantPermissions.parse(JSON.parse(grant.permissions));
  return permissions.length > 0 ? new Set(permissions) : null;
}

/**
 * Opens a profile for an actor (§4.3): the only way a scope is made.
 *
 * 1. Their own profile (or `me`): every right, cut down only by the actor's
 *    own limit. No read.
 * 2. Someone else's: the grant from that profile's owner to the actor, one
 *    indexed read. Missing, revoked, past its last day or empty, it gives
 *    nothing and this throws `NotFound`, which answers 404.
 * 3. Otherwise the grant's permissions, again cut down by the actor's limit.
 *
 * Being an admin opens nothing: it manages the install, not anyone's data.
 */
export async function openProfile(
  database: Database,
  actor: ScopeActor,
  profileId: string,
  now: Date = new Date(),
): Promise<Scope> {
  const db = orm(database);
  const id = profileId === OWN_PROFILE ? actor.member.id : profileId;
  const blobs = bucket(database);
  if (id === actor.member.id) return makeScope(db, blobs, actor, id, "all");
  if (!Id.safeParse(id).success) throw new NotFound();

  const grant = await db
    .select({
      permissions: familyGrants.permissions,
      endsOn: familyGrants.endsOn,
      revokedAt: familyGrants.revokedAt,
      ownerTimeZone: members.timeZone,
    })
    .from(familyGrants)
    .innerJoin(members, eq(members.id, familyGrants.ownerMemberId))
    .where(
      and(eq(familyGrants.ownerMemberId, id), eq(familyGrants.granteeMemberId, actor.member.id)),
    )
    .get();
  const permissions = grant === undefined ? null : grantInForce(grant, now);
  if (permissions === null) throw new NotFound();
  return makeScope(db, blobs, actor, id, permissions);
}
