import { Database } from "./database";

/**
 * The Worker's bindings as routes see them: everything Wrangler gives the
 * Worker except the D1 binding, which is swapped for a `Database` token.
 * `c.env.DB` therefore does not compile in a route, and is not there at run
 * time either.
 */
export type AppBindings = Omit<Env, "DB"> & { readonly database: Database };

/**
 * Takes the D1 binding out of the Worker's bindings before any route sees
 * them. The Worker's entry point calls this once per request.
 */
export function appBindings(env: Env): AppBindings {
  const { DB, ...rest } = env;
  return { ...rest, database: Database.open(DB) };
}
