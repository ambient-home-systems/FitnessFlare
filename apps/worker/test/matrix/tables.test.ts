import { env } from "cloudflare:workers";
import { newId } from "@fitnessflare/schema";
import { getTableName, isTable } from "drizzle-orm";
import type { SQLiteTable } from "drizzle-orm/sqlite-core";
import { beforeAll, describe, expect, it } from "vitest";
import {
  adminScope,
  appBindings,
  Forbidden,
  NotFound,
  openCatalogWriter,
  openProfile,
  type Scope,
  systemScope,
} from "../../src/data";
import {
  isIndexPolicy,
  isProfilePolicy,
  POLICY,
  type PolicyTable,
  type ProfileTablePolicy,
  type TablePolicy,
} from "../../src/data/core/policy";
import * as schema from "../../src/data/core/schema";
import { CASES, type CatalogCase, INDEX, SYSTEM, type TableCase } from "./cases";
import { type Cast, expected, MEMBER_ACTORS, type MemberActorName, seedCast } from "./cast";

// The permission matrix, per table (implementation plan §4.7): every actor in
// the cast through every operation on every table, with what should happen
// worked out from the table's policy entry. The policy snapshot
// (policy.test.ts) is what catches a wrong entry; this file checks that the
// code does what the entries say.

const database = appBindings(env).database;

/** Tables SQLite and D1 keep for themselves, which hold no one's data. */
const INTERNAL = /^(?:sqlite_|_cf_|d1_migrations$)/;

/**
 * The tables SQLite makes behind a full-text index (FTS5's shadow tables):
 * part of the index, which has its own entry, and holding nothing else.
 */
const SHADOWS = ["data", "idx", "docsize", "config", "content"];

async function databaseTables(): Promise<string[]> {
  const { results } = await env.DB.prepare(
    "SELECT name, sql FROM sqlite_master WHERE type = 'table' ORDER BY name",
  ).all<{ name: string; sql: string | null }>();
  const virtual = results
    .filter((row) => row.sql?.startsWith("CREATE VIRTUAL TABLE"))
    .map((row) => row.name);
  const shadows = new Set(virtual.flatMap((name) => SHADOWS.map((suffix) => `${name}_${suffix}`)));
  return results
    .map((row) => row.name)
    .filter((name) => !INTERNAL.test(name) && !shadows.has(name));
}

/** Every table the Drizzle schema declares, by its SQL name. */
const DRIZZLE_TABLES = new Map(
  (Object.values(schema) as unknown[])
    .filter((value) => isTable(value))
    .map((value) => {
      const table = value as SQLiteTable;
      return [getTableName(table), table] as const;
    }),
);

/** The row as stored, to check that a refused write left it alone. */
async function stored(table: string, id: string) {
  return env.DB.prepare(`SELECT * FROM "${table}" WHERE id = ?`).bind(id).first();
}

describe("every table", () => {
  it("in the database has a policy entry and a matrix case", async () => {
    const tables = await databaseTables();

    expect(tables.filter((name) => !Object.hasOwn(POLICY, name))).toEqual([]);
    expect(tables.filter((name) => !Object.hasOwn(CASES, name))).toEqual([]);
  });

  it("in the policy is in the database and in the schema", async () => {
    const tables = new Set(await databaseTables());
    const named = Object.keys(POLICY);

    expect(named.filter((name) => !tables.has(name))).toEqual([]);
    // A full-text index is a virtual table, written by hand in a migration: Drizzle cannot model one.
    expect(
      named.filter(
        (name) => !DRIZZLE_TABLES.has(name) && !isIndexPolicy(POLICY[name as PolicyTable]),
      ),
    ).toEqual([]);
  });

  it("with a profile policy names a real owner column", async () => {
    for (const [name, entry] of Object.entries(POLICY) as [string, TablePolicy][]) {
      if (!isProfilePolicy(entry)) continue;
      const { results } = await env.DB.prepare(`PRAGMA table_info("${name}")`).all<{
        name: string;
      }>();
      expect(results.map((column) => column.name)).toContain(entry.owner);
    }
  });

  it("a table in the database with no policy entry is caught", async () => {
    await env.DB.exec("CREATE TABLE matrix_unlisted (id TEXT PRIMARY KEY)");
    try {
      const tables = await databaseTables();
      expect(tables.filter((name) => !Object.hasOwn(POLICY, name))).toEqual(["matrix_unlisted"]);
    } finally {
      await env.DB.exec("DROP TABLE matrix_unlisted");
    }
  });
});

const isCatalogCase = (value: unknown): value is CatalogCase =>
  typeof value === "object" && value !== null && "catalog" in value;

const profileTables = (Object.keys(CASES) as PolicyTable[]).filter(
  (name) => CASES[name] !== SYSTEM && CASES[name] !== INDEX && !isCatalogCase(CASES[name]),
);
const catalogTables = (Object.keys(CASES) as PolicyTable[]).filter((name) =>
  isCatalogCase(CASES[name]),
);
const indexTables = (Object.keys(CASES) as PolicyTable[]).filter((name) => CASES[name] === INDEX);
const systemTables = (Object.keys(CASES) as PolicyTable[]).filter((name) => CASES[name] === SYSTEM);

describe.each(profileTables)("%s", (table) => {
  const entry = POLICY[table] as ProfileTablePolicy;
  const tableCase = CASES[table] as TableCase;
  let cast: Cast;
  /** The owner's row that every read looks for. */
  let seeded: string;

  beforeAll(async () => {
    cast = await seedCast(table);
    seeded = await tableCase.seed(cast.ownerId, cast.ownerId);
  });

  const open = (name: MemberActorName) => openProfile(database, cast[name].actor, cast.ownerId);

  describe.each(MEMBER_ACTORS)("as %s", (name) => {
    const expect_ = expected(name, entry);

    if (!expect_.opens) {
      it("cannot open the profile: NotFound, which answers 404", async () => {
        await expect(open(name)).rejects.toBeInstanceOf(NotFound);
      });
    }

    if (expect_.opens) {
      it(expect_.read ? "lists the owner's row" : "cannot list", async () => {
        const scope = await open(name);
        if (expect_.read) {
          expect((await tableCase.list(scope)).map((row) => row.id)).toContain(seeded);
        } else {
          await expect(tableCase.list(scope)).rejects.toBeInstanceOf(Forbidden);
        }
      });

      it(expect_.read ? "gets the owner's row" : "cannot get", async () => {
        const scope = await open(name);
        if (expect_.read) {
          expect((await tableCase.get(scope, seeded))?.id).toBe(seeded);
        } else {
          await expect(tableCase.get(scope, seeded)).rejects.toBeInstanceOf(Forbidden);
        }
      });

      it(expect_.write ? "creates a row in the profile" : "cannot create", async () => {
        const scope = await open(name);
        const id = newId();
        if (expect_.write) {
          await tableCase.create(scope, id);
          expect((await stored(table, id))?.[entry.owner]).toBe(cast.ownerId);
        } else {
          await expect(tableCase.create(scope, id)).rejects.toBeInstanceOf(Forbidden);
          expect(await stored(table, id)).toBeNull();
        }
      });

      it(expect_.write ? "updates the owner's row" : "cannot update", async () => {
        if (tableCase.update === undefined) {
          // Made and removed only: no row of it is ever changed in place.
          return;
        }
        const scope = await open(name);
        const id = await tableCase.seed(cast.ownerId, cast.ownerId);
        const before = await stored(table, id);
        if (expect_.write) {
          await tableCase.update(scope, id);
          expect((await stored(table, id))?.version).toBe(2);
        } else {
          await expect(tableCase.update(scope, id)).rejects.toBeInstanceOf(Forbidden);
          expect(await stored(table, id)).toEqual(before);
        }
      });

      it(
        expect_.write ? "replaces the owner's row with a higher rev" : "cannot replace",
        async () => {
          if (tableCase.replace === undefined) return;
          const scope = await open(name);
          const id = await tableCase.seed(cast.ownerId, cast.ownerId);
          const before = await stored(table, id);
          if (expect_.write) {
            await tableCase.replace(scope, id);
            expect((await stored(table, id))?.rev).toBe(2);
          } else {
            await expect(tableCase.replace(scope, id)).rejects.toBeInstanceOf(Forbidden);
            expect(await stored(table, id)).toEqual(before);
          }
        },
      );

      it(expect_.write ? "deletes the owner's row" : "cannot delete", async () => {
        const scope = await open(name);
        const id = await tableCase.seed(cast.ownerId, cast.ownerId);
        const before = await stored(table, id);
        if (expect_.write) {
          await tableCase.remove(scope, id);
          expect(await stored(table, id)).toBeNull();
        } else {
          await expect(tableCase.remove(scope, id)).rejects.toBeInstanceOf(Forbidden);
          expect(await stored(table, id)).toEqual(before);
        }
      });
    }

    it("never reaches the owner's row from their own profile", async () => {
      // Every actor, the owner aside, opening their own profile: the owner's
      // row is not in it, and a write naming its ID changes nothing.
      if (name === "owner" || name === "readOnlyOwner") return;
      const scope = await openProfile(database, cast[name].actor, "me");
      const id = await tableCase.seed(cast.ownerId, cast.ownerId);
      const before = await stored(table, id);

      expect((await tableCase.list(scope)).map((row) => row.id)).not.toContain(id);
      expect(await tableCase.get(scope, id)).toBeNull();
      await tableCase.update?.(scope, id).catch(() => undefined);
      await tableCase.replace?.(scope, id).catch(() => undefined);
      if (cast[name].actor.limit === "readOnly") {
        await expect(tableCase.remove(scope, id)).rejects.toBeInstanceOf(Forbidden);
      } else {
        await tableCase.remove(scope, id);
      }
      expect(await stored(table, id)).toEqual(before);
    });
  });
});

describe.each(profileTables.filter((name) => (CASES[name] as TableCase).household))(
  "%s, the household library",
  (table) => {
    const tableCase = CASES[table] as TableCase;
    const household = tableCase.household as NonNullable<TableCase["household"]>;
    let cast: Cast;

    beforeAll(async () => {
      cast = await seedCast(`${table}_household`);
    });

    describe.each(MEMBER_ACTORS.filter((name) => name !== "owner" && name !== "readOnlyOwner"))(
      "as %s, in their own profile",
      (name) => {
        it("reads the owner's household row, and never their private one", async () => {
          const scope = await openProfile(database, cast[name].actor, "me");
          const shared = await household.seedShared(cast.ownerId);
          const secret = await tableCase.seed(cast.ownerId, cast.ownerId);

          expect((await household.read(scope, shared))?.id).toBe(shared);
          expect(await household.read(scope, secret)).toBeNull();
          expect((await tableCase.list(scope)).map((row) => row.id)).toContain(shared);
          expect((await tableCase.list(scope)).map((row) => row.id)).not.toContain(secret);
        });

        it("changes and deletes nothing of the owner's, household or private", async () => {
          const scope = await openProfile(database, cast[name].actor, "me");
          for (const id of [
            await household.seedShared(cast.ownerId),
            await tableCase.seed(cast.ownerId, cast.ownerId),
          ]) {
            const before = await stored(table, id);
            await tableCase.update?.(scope, id).catch(() => undefined);
            await tableCase.remove(scope, id).catch(() => undefined);
            expect(await stored(table, id)).toEqual(before);
          }
        });
      },
    );
  },
);

describe.each(indexTables)("%s, a full-text index", (table) => {
  let cast: Cast;

  beforeAll(async () => {
    cast = await seedCast(table);
  });

  it("is read as a table by no scope, the owner's included", async () => {
    for (const name of MEMBER_ACTORS) {
      const scope = await openProfile(database, cast[name].actor, "me");
      expect(scope.canRead(table)).toBe(false);
      expect(scope.canWrite(table)).toBe(false);
    }
  });
});

describe.each(systemTables)("%s, a system table", (table) => {
  const drizzleTable = DRIZZLE_TABLES.get(table) as SQLiteTable;
  let cast: Cast;

  beforeAll(async () => {
    cast = await seedCast(table);
  });

  /** Every scope the cast can open: the owner's profile, and each one's own. */
  async function scopes(): Promise<[string, Scope][]> {
    const opened: [string, Scope][] = [];
    for (const name of MEMBER_ACTORS) {
      if (expected(name, POLICY[table]).opens) {
        opened.push([`${name} in the owner's profile`, await open(name)]);
      }
      opened.push([`${name} in their own`, await openProfile(database, cast[name].actor, "me")]);
    }
    return opened;
  }
  const open = (name: MemberActorName) => openProfile(database, cast[name].actor, cast.ownerId);

  it("is reached by no profile scope, the owner's included", async () => {
    for (const [, scope] of await scopes()) {
      expect(scope.canRead(table)).toBe(false);
      expect(scope.canWrite(table)).toBe(false);
      expect(() => scope.rows(drizzleTable)).toThrow(Forbidden);
      expect(() => scope.insert(drizzleTable, { id: newId() } as never)).toThrow(Forbidden);
      expect(() => scope.update(drizzleTable, newId(), 1, {} as never)).toThrow(Forbidden);
      expect(() => scope.remove(drizzleTable, newId())).toThrow(Forbidden);
      expect(() => scope.query([drizzleTable], () => null)).toThrow(Forbidden);
    }
  });
});

// The catalog (T3.5, Phase 3 plan §4.1, decision 2): nobody's rows. Every
// member reads them through their own scope, a read-only credential too;
// no scope writes them, the owner's and admins' included; only the catalog
// writer does, and it is made for the owner and admins alone.
describe.each(catalogTables)("%s, a catalog table", (table) => {
  const drizzleTable = DRIZZLE_TABLES.get(table) as SQLiteTable;
  const tableCase = CASES[table] as unknown as CatalogCase;
  let cast: Cast;
  let seeded: string;

  beforeAll(async () => {
    cast = await seedCast(table);
    seeded = await tableCase.seed();
  });

  it.each(MEMBER_ACTORS)("is read by %s, in their own profile", async (name) => {
    const scope = await openProfile(database, cast[name].actor, "me");
    expect(scope.canRead(table)).toBe(true);
    expect((await tableCase.get(scope, seeded))?.id).toBe(seeded);
  });

  it.each(MEMBER_ACTORS)("is written by no scope: %s's own included", async (name) => {
    const scope = await openProfile(database, cast[name].actor, "me");
    const before = await stored(table, seeded);
    expect(scope.canWrite(table)).toBe(false);
    expect(() => scope.rows(drizzleTable)).toThrow(Forbidden);
    expect(() => scope.insert(drizzleTable, { id: newId() } as never)).toThrow(Forbidden);
    expect(() => scope.update(drizzleTable, seeded, 1, {} as never)).toThrow(Forbidden);
    expect(() => scope.updateOrFail(drizzleTable, seeded, 1, {} as never)).toThrow(Forbidden);
    expect(() => scope.remove(drizzleTable, seeded)).toThrow(Forbidden);
    expect(() => scope.removeMany(drizzleTable, [seeded])).toThrow(Forbidden);
    expect(() => scope.mustWrite(drizzleTable)).toThrow(Forbidden);
    expect(() => scope.query([drizzleTable], () => null)).toThrow(Forbidden);
    await expect(
      scope.putObject(drizzleTable, seeded, new Blob(["x"]).stream(), { bytes: 1, sha256: "0" }),
    ).rejects.toBeInstanceOf(Forbidden);
    await expect(scope.removeObject(drizzleTable, seeded)).rejects.toBeInstanceOf(Forbidden);
    expect(await stored(table, seeded)).toEqual(before);
  });

  it("is not reached through catalog() from any profile table", async () => {
    const scope = await openProfile(database, cast.owner.actor, "me");
    for (const other of [schema.exercises, schema.foods, schema.jobs, schema.members]) {
      expect(() => scope.catalog(other)).toThrow(Forbidden);
      expect(() => scope.catalogFields({ id: other.id }, other)).toThrow(Forbidden);
    }
  });
});

describe("the catalog writer", () => {
  let cast: Cast;

  beforeAll(async () => {
    cast = await seedCast("catalog_writer");
  });

  it("is made for the owner of the install and admins alone", () => {
    const scope = () => systemScope(database, "The matrix: the catalog writer");
    expect(() => openCatalogWriter(scope(), cast.owner.actor.member)).toThrow(Forbidden);
    expect(() => openCatalogWriter(scope(), cast.otherMember.actor.member)).toThrow(Forbidden);
    expect(() => openCatalogWriter(scope(), cast.admin.actor.member)).not.toThrow();
    expect(() => openCatalogWriter(scope(), cast.installOwner.actor.member)).not.toThrow();
  });
});

describe("the admin scope", () => {
  let cast: Cast;

  beforeAll(async () => {
    cast = await seedCast("admin_scope");
  });

  it("is refused to a member who is neither the owner nor an admin", () => {
    expect(() => adminScope(database, cast.otherMember.actor)).toThrow(Forbidden);
    expect(() => adminScope(database, cast.admin.actor)).not.toThrow();
    expect(() => adminScope(database, cast.installOwner.actor)).not.toThrow();
  });
});
