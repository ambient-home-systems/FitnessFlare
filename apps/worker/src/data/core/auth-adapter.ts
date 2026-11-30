import { drizzleAdapter } from "@better-auth/drizzle-adapter/relations-v2";
import type { SQLiteTable } from "drizzle-orm/sqlite-core";
import * as authSchema from "./auth-schema";
import { type Database, orm } from "./database";

/**
 * The sign-in library's way into D1: its Drizzle adapter over the same query
 * builder as everything else, limited to the library's own tables. It lives
 * here so that the rule "only data/core/ touches the database" holds for the
 * library too; src/auth/ is handed the adapter, never the database.
 *
 * `relations-v2` is the adapter written for Drizzle 1.0. The library's
 * transactions are off (its default): D1 has none, so its multi-step writes
 * run one after another and are not atomic. Nothing of ours is ever written
 * in the same step as one of its writes (implementation plan §5.3).
 *
 * `extraTables` is for tests only, which add the API key table (Phase 4).
 */
export function authAdapter(database: Database, extraTables: Record<string, SQLiteTable> = {}) {
  return drizzleAdapter(orm(database), {
    provider: "sqlite",
    schema: { ...authSchema, ...extraTables },
  });
}
