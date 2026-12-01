import type { InstallResponse } from "@fitnessflare/schema";
import { Hono } from "hono";
import type { AppEnv } from "../auth/types";
import { isEmptyInstall, systemScope } from "../data";

/**
 * `GET /api/v1/install`, with no sign-in: whether nobody has signed up yet, so
 * the app can offer the first person the owner's sign-up instead of a sign-in
 * form nobody can use (T0.12). It says nothing else, and once anyone has
 * signed up it says only `false`. It is two counts of small tables, so it is
 * not rate limited, and the sign-in attempts of a household behind one
 * address are not spent on it.
 */
export const installRoutes = new Hono<AppEnv>().get("/", async (c) => {
  const body: InstallResponse = {
    firstRun: await isEmptyInstall(systemScope(c.env.database, "whether the install is empty")),
  };
  return c.json(body);
});
