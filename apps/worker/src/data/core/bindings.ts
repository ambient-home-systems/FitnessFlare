import { Database } from "./database";

/**
 * The Worker's bindings as routes see them: everything Wrangler gives the
 * Worker except the D1 binding and the R2 bucket, which are swapped for a
 * `Database` token. `c.env.DB` and `c.env.BLOBS` therefore do not compile in
 * a route, and are not there at run time either.
 */
export type AppBindings = Omit<Env, "DB" | "BLOBS"> & { readonly database: Database };

/**
 * Takes the D1 binding and the bucket out of the Worker's bindings before
 * any route sees them. The Worker's entry point calls this once per request.
 */
export function appBindings(env: Env): AppBindings {
  const { DB, BLOBS, ...rest } = env;
  return { ...rest, database: Database.open(DB, BLOBS) };
}
