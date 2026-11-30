import type { MeResponse } from "@fitnessflare/schema";
import { Hono } from "hono";
import type { AppEnv } from "../auth/types";
import { signInFactors } from "../data";

/**
 * `GET /api/v1/me`: the signed-in member, how they signed in, and the
 * profiles they may open. `signIn.askForSecondFactor` is true for a member who
 * has a password and neither a passkey nor TOTP: the app asks them to add one,
 * and lets them carry on without (implementation plan §5.4).
 */
export const meRoutes = new Hono<AppEnv>().get("/", async (c) => {
  const { member, method, authUserId } = c.get("actor");
  const factors =
    authUserId === null
      ? { password: false, passkeys: 0, totp: false }
      : await signInFactors(c.env.database, authUserId);
  const body: MeResponse = {
    member,
    signIn: {
      method,
      ...factors,
      askForSecondFactor: factors.password && factors.passkeys === 0 && !factors.totp,
    },
    // Only the member's own until family grants exist (T0.8; screens in Phase 4).
    profiles: [{ id: member.id, displayName: member.displayName, own: true }],
  };
  return c.json(body);
});
