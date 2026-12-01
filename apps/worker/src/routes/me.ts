import { type MeResponse, PASSWORD_RESET_NOTICE_DAYS } from "@fitnessflare/schema";
import { Hono } from "hono";
import type { AppEnv } from "../auth/types";
import { recentPasswordResets, signInFactors, systemScope } from "../data";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * `GET /api/v1/me`: the signed-in member, how they signed in, and the
 * profiles they may open: their own and no other, since each member sees only
 * their own data (the owner's decision of 1 Dec 2026, built in T0.15). `signIn.askForSecondFactor` is true for a member who
 * has a password and neither a passkey nor TOTP: the app asks them to add one,
 * and lets them carry on without (implementation plan §5.4).
 *
 * `passwordResets` lists the reset links the owner or an admin made for the
 * member in the last `PASSWORD_RESET_NOTICE_DAYS`, so a reset is never hidden
 * from them (T0.13). Nothing dismisses one: whoever used a link to sign in as
 * the member could otherwise dismiss it too.
 */
export const meRoutes = new Hono<AppEnv>().get("/", async (c) => {
  const { member, method, authUserId } = c.get("actor");
  // Reads only rows about the actor: their sign-in factors and their resets.
  const scope = systemScope(c.env.database, "the actor's own sign-in");
  const since = new Date(Date.now() - PASSWORD_RESET_NOTICE_DAYS * DAY_MS);
  const [factors, passwordResets] = await Promise.all([
    authUserId === null
      ? { password: false, passkeys: 0, totp: false }
      : signInFactors(scope, authUserId),
    recentPasswordResets(scope, member.id, since),
  ]);
  const body: MeResponse = {
    member,
    signIn: {
      method,
      ...factors,
      askForSecondFactor: factors.password && factors.passkeys === 0 && !factors.totp,
    },
    profiles: [{ id: member.id, displayName: member.displayName }],
    passwordResets,
  };
  return c.json(body);
});
