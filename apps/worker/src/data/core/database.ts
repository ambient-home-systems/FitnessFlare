import { type DrizzleD1Database, drizzle } from "drizzle-orm/d1";

/**
 * The query builder over D1. Only code in data/core/ ever holds one. Queries
 * name their tables from ./schema; Drizzle 1.0 takes no schema here, only
 * relations, and none are declared yet.
 */
export type Orm = DrizzleD1Database;

let unwrap: (database: Database) => Orm;
let unwrapBucket: (database: Database) => R2Bucket;

/**
 * The storage as the rest of the Worker sees it: a token with no methods,
 * holding the D1 database and the R2 bucket. Routes carry it and hand it back
 * to functions in data/, which are the only code that can turn it into a
 * query builder or reach the bucket. It is made once per request, from the
 * `DB` and `BLOBS` bindings, by `appBindings()`.
 */
export class Database {
  readonly #orm: Orm;
  readonly #bucket: R2Bucket;

  private constructor(orm: Orm, bucket: R2Bucket) {
    this.#orm = orm;
    this.#bucket = bucket;
  }

  static {
    unwrap = (database) => database.#orm;
    unwrapBucket = (database) => database.#bucket;
  }

  /** Wraps the D1 binding and the R2 bucket. Called by `appBindings()`. */
  static open(binding: D1Database, bucket: R2Bucket): Database {
    return new Database(drizzle(binding), bucket);
  }
}

/** The query builder behind a database token. For data/core/ only. */
export function orm(database: Database): Orm {
  return unwrap(database);
}

/**
 * The R2 bucket behind a database token. For data/core/ only: everything
 * else reaches an object through a scope (./scope.ts), which derives its key
 * from the profile.
 */
export function bucket(database: Database): R2Bucket {
  return unwrapBucket(database);
}
