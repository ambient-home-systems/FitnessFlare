import type { HealthResponse } from "@fitnessflare/schema";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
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
 * Only the health route exists so far. Sign-in (T0.7) and the authorization
 * layer (T0.8) go in front of everything registered after it.
 */
export function createApp() {
  const v1 = new Hono<AppEnv>().get("/health", (c) => {
    const body: HealthResponse = { status: "ok" };
    return c.json(body);
  });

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
