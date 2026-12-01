import type { MeResponse } from "@fitnessflare/schema";
import { Hono } from "hono";
import type { AppEnv } from "../auth/types";
import { signInFactors, systemScope } from "../data";

/**
 * `GET /api/v1/me`: the signed-in member, how they signed in, and the
 * profiles they may open: their own and no other, since each member sees only
 * their own data (the owner's decision of 1 Dec 2026, built in T0.15). `signIn.askForSecondFactor` is true for a member who
 * has a password and neither a passkey nor TOTP: the app asks them to add one,
 * and lets them carry on without (implementation plan §5.4).
 */
export const meRoutes = new Hono<AppEnv>().get("/", async (c) => {
  const { member, method, authUserId } = c.get("actor");
  // Reads only rows about the actor: their sign-in factors.
  const scope = systemScope(c.env.database, "the actor's own sign-in");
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
    profiles: [{ id: member.id, displayName: member.displayName }],
  };
  return c.json(body);
});
