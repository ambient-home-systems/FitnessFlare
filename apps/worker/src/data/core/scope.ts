import { Id, type MemberRole } from "@fitnessflare/schema";
import {
  and,
  desc,
  eq,
  getTableColumns,
  getTableName,
  type InferInsertModel,
  type InferSelectModel,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import type { SelectedFields, SQLiteColumn, SQLiteTable } from "drizzle-orm/sqlite-core";
import { bucket, type Database, type Orm, orm } from "./database";
import {
  ContentMismatch,
  Forbidden,
  IdempotencyKeyReused,
  IdempotencyKeyTaken,
  IdTaken,
  NotFound,
  RowMoved,
} from "./errors";
import {
  type CatalogTable,
  isCatalogPolicy,
  isIndexPolicy,
  isProfilePolicy,
  POLICY,
  type ProfileTable,
  type ProfileTablePolicy,
  policyFor,
} from "./policy";
import { idempotencyKeys } from "./schema";

// SCOPES: an actor's opened view of their own profile (implementation plan
// §4.3, §4.4). Every repository function takes one, and reaches rows only
// through its helpers, which read the policy table before building any SQL.
// Each member sees only their own data (the owner's decision of 1 Dec 2026,
// built in T0.15): no scope is ever made on someone else's profile.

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

/** D1's limit on the parameters bound to one statement. */
const MAX_BOUND_PARAMETERS = 100;

/** How long an idempotency key's answer is kept (§3.1). */
const IDEMPOTENCY_KEY_MS = 24 * 60 * 60 * 1000;

/**
 * The install's map tiles file (T3.24): the one object outside a profile's
 * and the catalog's keys that a scope reads. Nobody's; nothing writes it.
 */
export const MAP_TILES_KEY = "map/tiles.pmtiles";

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
  /** For a household library table: the column that says the household may read a row. */
  readonly household: Column | undefined;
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
    const household = policy.household === undefined ? undefined : find(policy.household);
    if (policy.household !== undefined && household === undefined) {
      throw new Error(`The table ${name} has no ${policy.household} column`);
    }
    info = {
      name,
      policy,
      id,
      owner,
      household,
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

/**
 * A statement that fails its batch on purpose, by setting a NOT NULL column
 * to null: the `table.column` it fails on, and what `write()` then throws.
 */
type FailsOn = { readonly column: string; readonly error: () => Error };

let statementOf: (write: Write) => {
  scope: Scope;
  statement: BatchStatement;
  failsOn: FailsOn | undefined;
};
let makeWrite: <R>(scope: Scope, statement: BatchStatement, failsOn?: FailsOn) => Write<R>;

/**
 * One statement made by a scope's helper, to be run by that scope's
 * `write()`. `R` is what the statement answers. A repository cannot make one
 * any other way, so everything it writes has passed the policy check.
 */
export class Write<R = unknown> {
  readonly #scope: Scope;
  readonly #statement: BatchStatement;
  /** For `updateOrFail()` and `upsertNewer()`: the NOT NULL failure that fails the batch on purpose. */
  readonly #failsOn: FailsOn | undefined;
  /** Never set: carries the answer's type. */
  declare readonly answer: R;

  private constructor(scope: Scope, statement: BatchStatement, failsOn: FailsOn | undefined) {
    this.#scope = scope;
    this.#statement = statement;
    this.#failsOn = failsOn;
  }

  static {
    statementOf = (write) => ({
      scope: write.#scope,
      statement: write.#statement,
      failsOn: write.#failsOn,
    });
    makeWrite = (scope, statement, failsOn) => new Write(scope, statement, failsOn);
  }
}

type Answers<W extends readonly Write[]> = { -readonly [K in keyof W]: W[K]["answer"] };

let makeScope: (db: Orm, blobs: R2Bucket, actor: ScopeActor) => Scope;

/**
 * An actor's view of their own profile. Made only by `openProfile()`, which
 * opens no one else's.
 */
export class Scope {
  /** The profile's ID: the actor's own member ID, always. */
  readonly profileId: string;
  /** Whether the actor's credential allows reading only. */
  readonly readOnly: boolean;
  readonly #orm: Orm;
  readonly #bucket: R2Bucket;

  private constructor(db: Orm, blobs: R2Bucket, actor: ScopeActor) {
    this.#orm = db;
    this.#bucket = blobs;
    this.profileId = actor.member.id;
    this.readOnly = actor.limit === "readOnly";
  }

  static {
    makeScope = (db, blobs, actor) => new Scope(db, blobs, actor);
  }

  /**
   * Whether this scope may read the table's rows: a profile table's (its
   * own, and the household's of a library table), and the catalog's
   * (T3.5). A system table: never.
   */
  canRead(table: ProfileTable | CatalogTable | string): boolean {
    const policy = policyFor(table);
    return policy !== undefined && (isProfilePolicy(policy) || isCatalogPolicy(policy));
  }

  /**
   * Whether this scope may write the table's rows: a profile table's, not
   * with a read-only credential. The catalog: never, whoever the actor is.
   */
  canWrite(table: ProfileTable | CatalogTable | string): boolean {
    const policy = policyFor(table);
    return policy !== undefined && isProfilePolicy(policy) && !this.readOnly;
  }

  /**
   * Throws `Forbidden` unless this scope may write the table. A repository
   * function that writes calls it before anything else, so a read-only
   * credential is refused even where nothing would be written: a row already
   * there, a key already answered, nothing to remove (T1.23).
   */
  mustWrite(table: SQLiteTable): void {
    this.#check(table, "write");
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
   * Starts a select of the household library (§4.2): the profile's own rows
   * of the table and every row another member made and did not mark
   * private, filtered further by any conditions. Only a household library
   * table has one. Read only: writes reach the profile's own rows alone.
   */
  library<T extends SQLiteTable>(table: T, ...where: (SQL | undefined)[]) {
    const info = this.#check(table, "read");
    return this.#orm
      .select()
      .from(table)
      .where(and(this.#visible(info), ...where));
  }

  /** Rows of a household library table this profile may read: its own, and the household's. */
  #visible(info: ProfileTableInfo): SQL {
    if (info.household === undefined) {
      throw new Error(`${info.name} is not a household library table`);
    }
    return or(this.#own(info), eq(info.household.column, "household")) as SQL;
  }

  /**
   * Starts a select of whole rows from a catalog table (Phase 3 plan §4.1,
   * T3.5): rows that are nobody's, read by every member and written by no
   * scope. The caller may chain conditions and ordering. Throws `Forbidden`
   * for any table that is not a catalog table, so no profile's rows are
   * reached this way.
   */
  catalog<T extends SQLiteTable>(table: T) {
    this.#checkCatalog(table);
    return this.#orm.select().from(table);
  }

  /**
   * As `catalog()`, picking the columns (`fields`, as Drizzle's `select()`
   * takes them): for the short form and for counts. Expressions in `fields`
   * and any join name catalog tables alone.
   */
  catalogFields<F extends SelectedFields, T extends SQLiteTable>(fields: F, table: T) {
    this.#checkCatalog(table);
    return this.#orm.select(fields).from(table);
  }

  #checkCatalog(table: SQLiteTable): void {
    const name = getTableName(table);
    const policy = policyFor(name);
    if (policy === undefined || !isCatalogPolicy(policy)) {
      throw new Forbidden(`${name} is not a catalog table`);
    }
  }

  /**
   * A catalog picture's object (T3.5), as R2 gives it, or null when there is
   * none. Its key is `catalog_exercise_images/<id>`: nobody's, so the same
   * for every member. Read only; no scope writes one.
   */
  async catalogObject(imageId: string): Promise<R2ObjectBody | null> {
    if (!Id.safeParse(imageId).success) return null;
    return await this.#bucket.get(`catalog_exercise_images/${imageId}`);
  }

  /**
   * The install's map tiles file (T3.24, feature spec §66.2), or a byte range
   * of it, as R2 gives it; null when the install has none. The owner's named
   * exception of 24 Dec 2026: one fixed key, `MAP_TILES_KEY`, nobody's and
   * the same for every member, holding no member's data. Read only; nothing
   * in the app writes it (the owner puts it in the bucket by the steps in
   * `docs/operations.md`).
   */
  async mapTiles(range?: R2Range | Headers): Promise<R2ObjectBody | null> {
    return await this.#bucket.get(MAP_TILES_KEY, range ? { range } : undefined);
  }

  /** The map tiles file's size and tag, without its bytes; null when there is none. */
  async mapTilesHead(): Promise<R2Object | null> {
    return await this.#bucket.head(MAP_TILES_KEY);
  }

  /**
   * Searches a household library table through its full-text index (§6.3):
   * the rows `library()` would give whose indexed text matches, the
   * profile's own first, then by `orderBy`. `match` is an FTS5 query the
   * repository has already quoted; it goes in as a bound parameter, never as
   * SQL.
   */
  search<T extends SQLiteTable>(table: T, match: string, limit: number, orderBy: SQLiteColumn) {
    const info = this.#check(table, "read");
    const index = Object.entries(POLICY).find(
      ([, entry]) => isIndexPolicy(entry) && entry.indexOf === info.name,
    )?.[0];
    if (index === undefined) throw new Error(`${info.name} has no full-text index`);
    const indexed = sql`${sql.identifier(info.name)}.rowid IN (SELECT rowid FROM ${sql.identifier(index)} WHERE ${sql.identifier(index)} MATCH ${match})`;
    return this.#orm
      .select()
      .from(table)
      .where(and(this.#visible(info), indexed))
      .orderBy(desc(sql`${info.owner.column} = ${this.profileId}`), orderBy)
      .limit(limit);
  }

  /**
   * Runs reads made by this scope's `rows()`, `library()` and `search()` as
   * one batch: one round trip (§6.4's day view is two at most).
   */
  async read<const Q extends readonly [unknown, ...unknown[]]>(
    queries: Q,
  ): Promise<{ -readonly [K in keyof Q]: Awaited<Q[K]> }> {
    // Cast: each query is a Drizzle select the scope's helpers built, already filtered.
    return (await this.#orm.batch(queries as never)) as never;
  }

  /**
   * Inserts a row into the profile, with the client's ID. The scope sets the
   * owner, who made it (the same member) and when; a caller cannot name
   * another owner. Sending
   * it again does nothing (`ON CONFLICT DO NOTHING`); the answer is then
   * empty, and the repository reads the row back through the scope.
   */
  insert<T extends SQLiteTable>(
    table: T,
    values: Omit<InferInsertModel<T>, ManagedKeys>,
    options: {
      /**
       * `any`: do nothing when the row would break any unique key, not just
       * the ID's: one weight a day, one favourite per food (T1.7, T1.8).
       */
      onConflict?: "id" | "any";
    } = {},
  ): Write<InferSelectModel<T>[]> {
    const info = this.#check(table, "write");
    const given = values as Record<string, unknown>;
    checkValues(info, given);
    const id = given[info.id.key];
    if (typeof id !== "string") throw new Error(`${info.name}: a create takes the client's ID`);

    const now = new Date().toISOString();
    const row: Record<string, unknown> = { ...given, [info.owner.key]: this.profileId };
    if (info.createdBy) row[info.createdBy.key] = this.profileId;
    if (info.createdAt) row[info.createdAt.key] = now;
    if (info.updatedAt) row[info.updatedAt.key] = now;

    const statement = this.#orm
      .insert(table as SQLiteTable)
      // Cast: the row is the caller's values plus the columns set above.
      .values(row as never)
      .onConflictDoNothing(options.onConflict === "any" ? undefined : { target: info.id.column })
      .returning();
    return makeWrite(this, statement);
  }

  /**
   * Inserts many rows into the profile, as `insert()` does each one, in as
   * few statements as D1's 100 bound parameters a statement allow (T2.14's
   * importer). Each row takes the client's ID; one already there is left as
   * it is. Answers one write per statement, for one `write()`, each
   * answering the rows it made.
   */
  insertMany<T extends SQLiteTable>(
    table: T,
    rows: readonly Omit<InferInsertModel<T>, ManagedKeys>[],
    options: { onConflict?: "id" | "any" } = {},
  ): Write<InferSelectModel<T>[]>[] {
    const info = this.#check(table, "write");
    if (rows.length === 0) return [];
    const now = new Date().toISOString();
    const full = rows.map((values) => {
      const given = values as Record<string, unknown>;
      checkValues(info, given);
      if (typeof given[info.id.key] !== "string") {
        throw new Error(`${info.name}: a create takes the client's ID`);
      }
      const row: Record<string, unknown> = { ...given, [info.owner.key]: this.profileId };
      if (info.createdBy) row[info.createdBy.key] = this.profileId;
      if (info.createdAt) row[info.createdAt.key] = now;
      if (info.updatedAt) row[info.updatedAt.key] = now;
      return row;
    });
    // Drizzle binds every column of the table for each row, defaults included.
    const columns = Object.keys(getTableColumns(table)).length;
    const perStatement = Math.max(1, Math.floor(MAX_BOUND_PARAMETERS / columns));
    const writes: Write<InferSelectModel<T>[]>[] = [];
    for (let i = 0; i < full.length; i += perStatement) {
      const statement = this.#orm
        .insert(table as SQLiteTable)
        // Cast: each row is the caller's values plus the columns set above.
        .values(full.slice(i, i + perStatement) as never)
        .onConflictDoNothing(options.onConflict === "any" ? undefined : { target: info.id.column })
        .returning();
      writes.push(makeWrite(this, statement));
    }
    return writes;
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
    return makeWrite(this, statement);
  }

  /**
   * Changes a row of the profile as `update()` does, for a write the rest of
   * its batch depends on: when the row has moved past `version`, the whole
   * batch fails, `write()` throws `RowMoved`, and nothing in it is written.
   * A job's stage writes its rows and moves its job on this way (T2.3), so a
   * stage that runs twice writes once. A row that is not there changes
   * nothing, as with `update()`.
   */
  updateOrFail<T extends SQLiteTable>(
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
    if (info.owner.column.notNull !== true) {
      throw new Error(`${info.name}: updateOrFail() needs an owner column that cannot be null`);
    }

    const statement = this.#orm
      .update(table as SQLiteTable)
      // Cast: the caller's values plus the owner, version and time set here.
      .set({
        ...given,
        // SET reads the row as it was. A row still at `version` keeps its
        // owner; one that has moved on is given none, which NOT NULL refuses,
        // and the batch fails and rolls back, as `remember()` does.
        [info.owner.key]:
          sql`CASE WHEN ${info.version.column} = ${version} THEN ${info.owner.column} ELSE NULL END`,
        [info.version.key]: sql`${info.version.column} + 1`,
        [info.updatedAt.key]: new Date().toISOString(),
      } as never)
      .where(and(eq(info.id.column, id), this.#own(info)))
      .returning();
    return makeWrite(this, statement, {
      column: `${info.name}.${info.owner.column.name}`,
      error: () => new RowMoved(),
    });
  }

  /**
   * Deletes a row of the profile, if it also meets any further conditions.
   * Deleting one already gone changes nothing.
   */
  remove<T extends SQLiteTable>(
    table: T,
    id: string,
    ...where: (SQL | undefined)[]
  ): Write<unknown> {
    const info = this.#check(table, "write");
    const statement = this.#orm
      .delete(table as SQLiteTable)
      .where(and(eq(info.id.column, id), this.#own(info), ...where));
    return makeWrite(this, statement);
  }

  /**
   * Deletes rows of the profile by ID, those that also meet any further
   * conditions, in one statement: the IDs go in as one JSON parameter.
   * Answers the IDs deleted. T2.14's undo removes an import's rows this way.
   */
  removeMany<T extends SQLiteTable>(
    table: T,
    ids: readonly string[],
    ...where: (SQL | undefined)[]
  ): Write<{ id: string }[]> {
    const info = this.#check(table, "write");
    const statement = this.#orm
      .delete(table as SQLiteTable)
      .where(
        and(
          sql`${info.id.column} IN (SELECT value FROM json_each(${JSON.stringify(ids)}))`,
          this.#own(info),
          ...where,
        ),
      )
      .returning({ id: info.id.column });
    return makeWrite(this, statement);
  }

  /**
   * Writes rows of a synced table (Phase 3 plan §7.3, T3.7: a workout's
   * three tables), each whole with the client's ID and its `rev`: a row with
   * a new ID is inserted into the profile; a row already the profile's own is
   * replaced only when the `rev` sent is higher than the one stored, and is
   * otherwise left as it is. So the same rows sent twice change nothing the
   * second time, and a write that arrives late cannot undo a newer one.
   *
   * A row replaced takes the columns given and keeps the others.
   *
   * An ID already used by a row that is not the profile's own, or by one of
   * its own under another parent (`parent`, a column that must not change,
   * such as a set's workout), fails the whole batch: `write()` throws
   * `IdTaken` and nothing in it is written. The stored row is never read,
   * changed or answered. In as few statements as the 100 bound parameters a
   * statement allow; each answers the IDs and `rev`s it inserted or replaced.
   */
  upsertNewer<T extends SQLiteTable>(
    table: T,
    rows: readonly Omit<InferInsertModel<T>, ManagedKeys>[],
    options: { parent?: keyof InferInsertModel<T> & string } = {},
  ): Write<{ id: string; rev: number }[]>[] {
    const info = this.#check(table, "write");
    if (rows.length === 0) return [];
    const columns = Object.entries(getTableColumns(table) as Record<string, SQLiteColumn>);
    const revEntry = columns.find(([, column]) => column.name === "rev");
    if (revEntry === undefined) throw new Error(`${info.name} has no rev column`);
    const [revKey, rev] = revEntry;
    const parent =
      options.parent === undefined
        ? undefined
        : columns.find(([key]) => key === options.parent)?.[1];
    if (options.parent !== undefined && parent === undefined) {
      throw new Error(`${info.name} has no column ${options.parent}`);
    }

    const now = new Date().toISOString();
    const full = rows.map((values) => {
      const given = values as Record<string, unknown>;
      checkValues(info, given);
      if (typeof given[info.id.key] !== "string") {
        throw new Error(`${info.name}: a synced row takes the client's ID`);
      }
      if (typeof given[revKey] !== "number") {
        throw new Error(`${info.name}: a synced row carries its rev`);
      }
      const row: Record<string, unknown> = { ...given, [info.owner.key]: this.profileId };
      if (info.createdBy) row[info.createdBy.key] = this.profileId;
      if (info.createdAt) row[info.createdAt.key] = now;
      if (info.updatedAt) row[info.updatedAt.key] = now;
      return row;
    });

    const stored = (column: SQLiteColumn) =>
      sql`${sql.identifier(info.name)}.${sql.identifier(column.name)}`;
    const sent = (column: SQLiteColumn) => sql`excluded.${sql.identifier(column.name)}`;
    // The stored row is the profile's own, under the same parent.
    const ownHere =
      parent === undefined
        ? sql`${stored(info.owner.column)} = ${this.profileId}`
        : sql`(${stored(info.owner.column)} = ${this.profileId} AND ${stored(parent)} = ${sent(parent)})`;
    // A row replaced takes the columns sent, and keeps the rest: what the
    // server works out (a summary) and what it alone sets (an import's job).
    const given = new Set(rows.flatMap((row) => Object.keys(row)));
    const set: Record<string, SQL> = {};
    for (const [key, column] of columns) {
      if (column === info.id.column) continue;
      const replaced =
        given.has(key) || column === info.owner.column || column === info.updatedAt?.column;
      if (!replaced) continue;
      set[key] =
        column === info.owner.column
          ? // Anyone else's row, or one of the profile's under another parent:
            // the owner is set to null, which NOT NULL refuses, and the batch
            // fails and rolls back, as `updateOrFail()` does.
            sql`CASE WHEN ${ownHere} THEN ${stored(column)} ELSE NULL END`
          : sent(column);
    }

    // Drizzle binds every column of the table for each row; the conflict
    // clause binds the profile's ID twice more.
    const perStatement = Math.max(1, Math.floor((MAX_BOUND_PARAMETERS - 2) / columns.length));
    const writes: Write<{ id: string; rev: number }[]>[] = [];
    for (let i = 0; i < full.length; i += perStatement) {
      const statement = this.#orm
        .insert(table as SQLiteTable)
        // Cast: each row is the caller's values plus the columns set above.
        .values(full.slice(i, i + perStatement) as never)
        .onConflictDoUpdate({
          target: info.id.column,
          // Cast: every column of the table, each an SQL expression.
          set: set as never,
          // Replaced only when newer; anyone else's is reached only to fail.
          setWhere: sql`(NOT ${ownHere}) OR ${sent(rev)} > ${stored(rev)}`,
        })
        .returning({ id: info.id.column, rev });
      if (statement.toSQL().params.length > MAX_BOUND_PARAMETERS) {
        throw new Error(`${info.name}: a statement would bind more than D1 allows`);
      }
      writes.push(
        makeWrite(this, statement, {
          column: `${info.name}.${info.owner.column.name}`,
          error: () => new IdTaken(),
        }),
      );
    }
    return writes;
  }

  /**
   * Sets columns of the profile's own rows of a table (those that also meet
   * `where`) to values worked out in SQL from the profile's rows: a summary
   * of a workout's sets, or a set's copy of its workout's day (T3.7). It goes
   * in the same `write()` as the writes it follows, so it reads what they
   * wrote. Like `query()`, the builder is handed `own(table)` and must apply
   * it to every table it reads; each use says why and has its own matrix
   * case. Never sets an owner or a column the helpers set.
   */
  derive<T extends SQLiteTable>(
    table: T,
    where: SQL,
    tables: readonly SQLiteTable[],
    build: (
      own: (table: SQLiteTable) => SQL,
    ) => Partial<Record<keyof Omit<InferInsertModel<T>, ManagedKeys | "id">, SQL>>,
  ): Write<unknown> {
    const info = this.#check(table, "write");
    const infos = new Map(tables.map((read) => [read, this.#check(read, "read")] as const));
    const values = build((read) => {
      const readInfo = infos.get(read);
      if (readInfo === undefined)
        throw new Error(`${getTableName(read)} was not named to derive()`);
      return this.#own(readInfo);
    }) as Record<string, unknown>;
    checkValues(info, values);
    if (info.id.key in values) throw new Error(`${info.name}: derive() cannot change the ID`);
    const statement = this.#orm
      .update(table as SQLiteTable)
      // Cast: the builder's expressions, by column key.
      .set(values as never)
      .where(and(this.#own(info), where));
    return makeWrite(this, statement);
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
   * Starts an object beside a row of the profile whose length is not known
   * before it is written (T2.17: an export). The bytes go to R2 through its
   * multipart upload a part at a time, so no more than one part is held:
   * every part but the last is `partBytes` long, as R2 needs (at least
   * 5 MiB, all the same size). Nothing is under the key until `close()`;
   * `abort()` lets the parts go. Throws `Forbidden` before anything is sent
   * if the scope may not write the table. The key is derived as
   * `putObject()`'s is, so it is always inside this profile.
   */
  async writeObject<T extends SQLiteTable>(
    table: T,
    id: string,
    partBytes: number = OBJECT_PART_BYTES,
  ): Promise<ObjectWriter> {
    const info = this.#check(table, "write");
    const key = this.#objectKey(info, id);
    if (!Number.isInteger(partBytes) || partBytes < MIN_PART_BYTES) {
      throw new Error(`A part is at least ${MIN_PART_BYTES} bytes`);
    }
    const upload = await this.#bucket.createMultipartUpload(key);
    return new ObjectWriter(upload, partBytes);
  }

  /**
   * The object beside a row of the profile, as R2 gives it: its body is a
   * stream, never read here. Null when there is none. Throws `Forbidden` if
   * the scope may not read the table.
   */
  async getObject<T extends SQLiteTable>(
    table: T,
    id: string,
    /** Only these bytes of it: the importer reads a file a piece at a time (T2.14). */
    range?: { readonly offset: number; readonly length: number },
  ): Promise<R2ObjectBody | null> {
    const info = this.#check(table, "read");
    const key = this.#objectKey(info, id);
    return await (range === undefined
      ? this.#bucket.get(key)
      : this.#bucket.get(key, { range: { offset: range.offset, length: range.length } }));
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
   * The IDs of the objects kept beside a table's rows in this profile, a
   * page at a time, for the daily sweep (T2.3). Only this profile's keys are
   * listed: the prefix is derived from the scope, as every key is. `cursor`
   * is the previous page's, and is null after the last. Throws `Forbidden`
   * if the scope may not read the table.
   */
  async listObjects<T extends SQLiteTable>(
    table: T,
    page: { readonly cursor?: string; readonly limit?: number } = {},
  ): Promise<{ ids: string[]; cursor: string | null }> {
    const info = this.#check(table, "read");
    const prefix = `${info.name}/${this.profileId}/`;
    const listed = await this.#bucket.list({
      prefix,
      limit: page.limit ?? 1000,
      ...(page.cursor === undefined ? {} : { cursor: page.cursor }),
    });
    return {
      ids: listed.objects.map((object) => object.key.slice(prefix.length)),
      cursor: listed.truncated ? listed.cursor : null,
    };
  }

  /**
   * Runs writes made by this scope's helpers as one batch: one transaction,
   * which rolls back whole if a statement fails (§3.1). Answers what each
   * write answered, in order.
   */
  async write<const W extends readonly [Write, ...Write[]]>(writes: W): Promise<Answers<W>> {
    const failsOn: FailsOn[] = [];
    const items = writes.map((write) => {
      const { scope, statement, failsOn: fails } = statementOf(write);
      if (scope !== this) throw new Error("A write belongs to the scope that made it");
      if (fails !== undefined) failsOn.push(fails);
      return statement;
    });
    try {
      return (await this.#orm.batch(items as [BatchStatement, ...BatchStatement[]])) as Answers<W>;
    } catch (error) {
      if (takenKey(error)) throw new IdempotencyKeyTaken();
      const failed = failsOn.find((fails) => failedNotNull(error, fails.column));
      if (failed) throw failed.error();
      throw error;
    }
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
      .where(and(eq(idempotencyKeys.memberId, this.profileId), eq(idempotencyKeys.key, key)))
      .get();
    if (row === undefined || row.createdAt <= cutoff) return null;
    if (row.route !== route) throw new IdempotencyKeyReused();
    return { status: row.status, body: JSON.parse(row.body) };
  }

  /**
   * Stores a command's answer under its `Idempotency-Key`, to go in the same
   * `write()` as the command's rows. A key older than a day is replaced. A
   * key still fresh fails the statement, and so the whole batch, which
   * `write()` throws as `IdempotencyKeyTaken`: when two sends of one key race
   * past `recall()`, the second writes nothing (T1.23).
   */
  remember(key: string, route: string, status: number, body: unknown): Write<unknown> {
    if (this.readOnly) throw new Forbidden("A read-only credential cannot write");
    if (key.length === 0 || key.length > 200)
      throw new Error("An idempotency key is 1 to 200 characters");
    const now = new Date();
    const cutoff = new Date(now.getTime() - IDEMPOTENCY_KEY_MS).toISOString();
    const values = {
      memberId: this.profileId,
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
        set: {
          // A stale key keeps its member and is replaced. A fresh one is set
          // to no member, which its NOT NULL refuses: the batch fails and
          // rolls back. SQLite has no other way to make an upsert fail.
          memberId: sql`CASE WHEN ${idempotencyKeys.createdAt} <= ${cutoff} THEN ${idempotencyKeys.memberId} ELSE NULL END`,
          route,
          status,
          body: values.body,
          createdAt: values.createdAt,
        },
      });
    return makeWrite(this, statement);
  }
}

/** Whether a failed batch failed on a fresh idempotency key (see `remember()`). */
function takenKey(error: unknown): boolean {
  return failedNotNull(error, "idempotency_keys.member_id");
}

/** Whether a failed batch failed on NOT NULL for this `table.column`. */
function failedNotNull(error: unknown, column: string): boolean {
  for (let cause = error; cause instanceof Error; cause = cause.cause) {
    if (cause.message.includes(`NOT NULL constraint failed: ${column}`)) return true;
  }
  return false;
}

/** Bytes as lower-case hex. */
function hex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** R2's smallest part but the last (checked 12 Dec 2026: 5 MiB; every part but the last the same size). */
export const MIN_PART_BYTES = 5 * 1024 * 1024;

/** The part an object written in parts is sent in. */
export const OBJECT_PART_BYTES = 8 * 1024 * 1024;

/** R2 takes at most this many parts. */
const MAX_PARTS = 10_000;

/**
 * An object being written in parts (`Scope.writeObject()`). Bytes are
 * gathered into one part's buffer and sent when it is full; the length and
 * SHA-256 of the whole are counted as they pass. Holds at most one part.
 */
export class ObjectWriter {
  readonly #upload: R2MultipartUpload;
  readonly #partBytes: number;
  readonly #parts: R2UploadedPart[] = [];
  readonly #hashing: WritableStreamDefaultWriter<Uint8Array>;
  readonly #digest: DigestStream;
  #buffer: Uint8Array;
  #filled = 0;
  #bytes = 0;
  #ended = false;

  constructor(upload: R2MultipartUpload, partBytes: number) {
    this.#upload = upload;
    this.#partBytes = partBytes;
    this.#buffer = new Uint8Array(partBytes);
    this.#digest = new crypto.DigestStream("SHA-256");
    this.#hashing = this.#digest.getWriter();
  }

  /** Bytes written so far. */
  get bytes(): number {
    return this.#bytes;
  }

  /** The largest number of bytes this writer holds at once: one part. */
  get heldBytes(): number {
    return this.#buffer.byteLength;
  }

  /** Adds bytes to the object, sending each part as it fills. */
  async write(chunk: Uint8Array): Promise<void> {
    if (this.#ended) throw new Error("The object is already closed");
    if (chunk.byteLength === 0) return;
    await this.#hashing.write(chunk);
    this.#bytes += chunk.byteLength;
    let at = 0;
    while (at < chunk.byteLength) {
      const take = Math.min(this.#partBytes - this.#filled, chunk.byteLength - at);
      this.#buffer.set(chunk.subarray(at, at + take), this.#filled);
      this.#filled += take;
      at += take;
      if (this.#filled === this.#partBytes) await this.#send();
    }
  }

  async #send(): Promise<void> {
    if (this.#parts.length >= MAX_PARTS) throw new Error("The object has too many parts");
    // R2 is given a copy, and the buffer is used again for the next part.
    const part = this.#buffer.slice(0, this.#filled);
    this.#parts.push(await this.#upload.uploadPart(this.#parts.length + 1, part));
    this.#filled = 0;
  }

  /** Sends what is left and makes the object. Answers its length and SHA-256 (hex). */
  async close(): Promise<{ bytes: number; sha256: string }> {
    if (this.#ended) throw new Error("The object is already closed");
    this.#ended = true;
    // R2 needs at least one part, which may be empty when nothing was written.
    if (this.#filled > 0 || this.#parts.length === 0) await this.#send();
    await this.#hashing.close();
    await this.#upload.complete(this.#parts);
    return { bytes: this.#bytes, sha256: hex(await this.#digest.digest) };
  }

  /** Lets the parts go: nothing is left under the key. */
  async abort(): Promise<void> {
    this.#ended = true;
    await this.#upload.abort();
  }
}

/**
 * Opens a profile for an actor (§4.3): the only way a scope is made. Each
 * member sees only their own data (the owner's decision of 1 Dec 2026), so it
 * opens the actor's own profile, by `me` or by their ID, with every right cut
 * down only by the actor's own limit, and reads nothing to do it. Any other
 * profile ID throws `NotFound`, which answers 404, whoever the actor is: the
 * owner of the install and admins open no one's profile but their own.
 */
export async function openProfile(
  database: Database,
  actor: ScopeActor,
  profileId: string,
): Promise<Scope> {
  if (profileId !== OWN_PROFILE && profileId !== actor.member.id) throw new NotFound();
  return makeScope(orm(database), bucket(database), actor);
}
