import { type DrizzleD1Database, drizzle } from "drizzle-orm/d1";

/**
 * The query builder over D1. Only code in data/core/ ever holds one. Queries
 * name their tables from ./schema; Drizzle 1.0 takes no schema here, only
 * relations, and none are declared yet.
 */
export type Orm = DrizzleD1Database;

let unwrap: (database: Database) => Orm;

/**
 * The database as the rest of the Worker sees it: a token with no methods.
 * Routes carry it and hand it back to functions in data/, which are the only
 * code that can turn it into a query builder. It is made once per request,
 * from the D1 binding, by `appBindings()`.
 */
export class Database {
  readonly #orm: Orm;

  private constructor(orm: Orm) {
    this.#orm = orm;
  }

  static {
    unwrap = (database) => database.#orm;
  }

  /** Wraps the D1 binding. Called by `appBindings()` and by tests. */
  static open(binding: D1Database): Database {
    return new Database(drizzle(binding));
  }
}

/** The query builder behind a database token. For data/core/ only. */
export function orm(database: Database): Orm {
  return unwrap(database);
}
