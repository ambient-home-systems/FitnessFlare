import type { HealthResponse } from "@fitnessflare/schema";
import { type Context, Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { createAuth, readAuthSettings } from "./auth";
import type { AppBindings } from "./data";
import { errorBody } from "./http";

/**
 * Routes see the Worker's bindings without the D1 binding: `c.env.DB` does not
 * compile here. The database reaches routes only as `c.env.database`, a token
 * that functions in data/ accept (implementation plan §4.6).
 */
export type AppEnv = { Bindings: AppBindings };

/**
 * Builds the Worker's app. Every route is mounted here, under `/api/v1`, and
 * the order of the middleware in front of them is fixed here too.
 *
 * Health and the sign-in library's own routes need no session. The sign-in
 * middleware (T0.7) and the authorization layer (T0.8) go in front of
 * everything registered after them.
 */
export function createApp() {
  const v1 = new Hono<AppEnv>()
    .get("/health", (c) => {
      const body: HealthResponse = { status: "ok" };
      return c.json(body);
    })
    // The sign-in library answers everything under /api/v1/auth itself.
    .get("/auth/*", signIn)
    .post("/auth/*", signIn);

  const app = new Hono<AppEnv>().route("/api/v1", v1);

  // Any other path under /api reaches the Worker (see run_worker_first in
  // wrangler.jsonc) and is answered here, never with the web app's page.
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
  const settings = readAuthSettings(c.env);
  if (settings === null) {
    // Never run with a guessed address or secret. The deploy sets both.
    return c.json(errorBody("auth_not_configured", "Sign-in is not set up"), 503);
  }
  return createAuth(settings, c.env.database, waitUntilOf(c)).handler(c.req.raw);
}

/** The request's `waitUntil`, when there is one: `app.request()` in a test has none. */
function waitUntilOf(c: Context<AppEnv>) {
  try {
    const ctx = c.executionCtx;
    return (promise: Promise<unknown>) => ctx.waitUntil(promise);
  } catch {
    return undefined;
  }
}
