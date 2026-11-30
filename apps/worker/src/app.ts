import type { HealthResponse } from "@fitnessflare/schema";
import { type Context, Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { authFor } from "./auth";
import { requireActor, sameOriginWrites, signInRateLimit } from "./auth/middleware";
import type { AppEnv } from "./auth/types";
import { errorBody } from "./http";
import { adminRoutes } from "./routes/admin";
import { invitationLookupRoutes } from "./routes/invitations";
import { meRoutes } from "./routes/me";

/**
 * Routes see the Worker's bindings without the D1 binding: `c.env.DB` does not
 * compile here. The database reaches routes only as `c.env.database`, a token
 * that functions in data/ accept (implementation plan §4.6). The actor is on
 * the context, set by `requireActor`.
 */
export type { AppEnv } from "./auth/types";

/**
 * Builds the Worker's app. Every route is mounted here, under `/api/v1`, and
 * the order of the middleware in front of them is fixed here too.
 *
 * Without a session: health; the sign-in library's own routes, behind the
 * rate limit and the same-origin check; and the invitation lookup, behind the
 * rate limit. Everything registered after `requireActor` has an actor on its
 * context, and its writes then pass the same-origin check (§4.5). T0.8 adds
 * `openProfile` for `/profiles/:profileId/*` after these two.
 */
export function createApp() {
  const v1 = new Hono<AppEnv>()
    .get("/health", (c) => {
      const body: HealthResponse = { status: "ok" };
      return c.json(body);
    })
    .use("/auth/*", signInRateLimit, sameOriginWrites)
    // The sign-in library answers everything under /api/v1/auth itself.
    .get("/auth/*", signIn)
    .post("/auth/*", signIn)
    .use("/invitations/*", signInRateLimit)
    .route("/invitations", invitationLookupRoutes)
    // Middleware covers the routes registered after it: everything below has an actor.
    .use(requireActor)
    .use(sameOriginWrites)
    .route("/me", meRoutes)
    .route("/admin", adminRoutes);

  const app = new Hono<AppEnv>().route("/api/v1", v1);

  // Any other path under /api reaches the Worker (see run_worker_first in
  // wrangler.jsonc) and is answered here, never with the web app's page. Under
  // /api/v1 that is after the sign-in check: anonymous callers get 401.
  app.notFound((c) => c.json(errorBody("not_found", "Not found"), 404));

  app.onError((err, c) => {
    if (err instanceof HTTPException) {
      return c.json(errorBody("bad_request", err.message || "Bad request"), err.status);
    }
    console.error(err);
    return c.json(errorBody("internal_error", "Something went wrong"), 500);
  });

  return app;
}

export type AppType = ReturnType<typeof createApp>;

/** Hands a request to the sign-in library, built for this request. */
async function signIn(c: Context<AppEnv>): Promise<Response> {
  const library = authFor(c);
  if (library === null) {
    // Never run with a guessed address or secret. The deploy sets both.
    return c.json(errorBody("auth_not_configured", "Sign-in is not set up"), 503);
  }
  return library.auth.handler(c.req.raw);
}
