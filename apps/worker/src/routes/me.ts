import type { MeResponse } from "@fitnessflare/schema";
import { Hono } from "hono";
import type { AppEnv } from "../auth/types";
import { profilesFor, signInFactors, systemScope } from "../data";

/**
 * `GET /api/v1/me`: the signed-in member, how they signed in, and the
 * profiles they may open: their own, then those shared with them by a grant
 * still in force (T0.8). `signIn.askForSecondFactor` is true for a member who
 * has a password and neither a passkey nor TOTP: the app asks them to add one,
 * and lets them carry on without (implementation plan §5.4).
 */
export const meRoutes = new Hono<AppEnv>().get("/", async (c) => {
  const { member, method, authUserId } = c.get("actor");
  // Reads only rows about the actor: their sign-in factors and grants to them.
  const scope = systemScope(c.env.database, "the actor's own sign-in and profiles");
  const factors =
    authUserId === null
      ? { password: false, passkeys: 0, totp: false }
      : await signInFactors(scope, authUserId);
  const body: MeResponse = {
    member,
    signIn: {
      method,
      ...factors,
      askForSecondFactor: factors.password && factors.passkeys === 0 && !factors.totp,
    },
    profiles: await profilesFor(scope, member),
  };
  return c.json(body);
});
