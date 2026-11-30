import type { MiddlewareHandler } from "hono";
import { createMiddleware } from "hono/factory";
import type { AppEnv } from "../auth/types";
import { openProfile, type ProfileTable } from "../data";
import { errorBody } from "../http";

// Everything under /api/v1/profiles/:profileId (implementation plan §4.5).
// `openProfileScope` runs in front of all of it, after the sign-in check and
// the same-origin check, and before any body is parsed: someone with no right
// to a profile gets 404 whatever they send. Each route then declares the
// table it serves and whether it reads or writes, with `profileRoute()`.

/**
 * Opens the profile named in the path (`me` for the actor's own) and puts the
 * scope on the context. A profile the actor may not open answers 404: the
 * data layer's `NotFound`, answered by the app's error handler.
 */
export const openProfileScope = createMiddleware<AppEnv>(async (c, next) => {
  const scope = await openProfile(c.env.database, c.get("actor"), c.req.param("profileId") ?? "");
  c.set("scope", scope);
  return next();
});

export type ProfileAccess = "read" | "write";

export type ProfileGuard = { readonly table: ProfileTable; readonly access: ProfileAccess };

const guards = new WeakMap<object, ProfileGuard>();

/**
 * The guard every route under `/profiles/:profileId/` starts with: the table
 * it serves and whether it reads or writes. It refuses with 403 before the
 * handler runs, or the body is read, when the scope lacks the right. The
 * repository checks again; the guard is what lets the permission matrix test
 * every route without a valid body for each.
 */
export function profileRoute(
  table: ProfileTable,
  access: ProfileAccess,
): MiddlewareHandler<AppEnv> {
  const guard = createMiddleware<AppEnv>(async (c, next) => {
    const scope = c.get("scope");
    const allowed = access === "read" ? scope.canRead(table) : scope.canWrite(table);
    if (!allowed) {
      return c.json(errorBody("forbidden", "You cannot do this in this profile"), 403);
    }
    return next();
  });
  guards.set(guard, { table, access });
  return guard;
}

/** The guard a handler is, if it is one: what the permission matrix reads from the app's routes. */
export function profileGuardOf(handler: unknown): ProfileGuard | undefined {
  return typeof handler === "function" ? guards.get(handler) : undefined;
}
