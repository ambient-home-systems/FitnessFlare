import { betterAuth } from "better-auth/minimal";
import type { Context } from "hono";
import { authAdapter, type Database } from "../data";
import { signInGate } from "./gate";
import { authOptions } from "./options";
import { type AuthSettings, readAuthSettings } from "./settings";
import type { AppEnv } from "./types";

export { AUTH_BASE_PATH, RESET_LINK_SECONDS } from "./options";
export { readAuthSettings } from "./settings";

/**
 * The sign-in library, built for one request: bindings exist only per
 * request, so there is no instance at module scope. Work the library defers
 * (cleanup, timing-attack padding) is handed to the request's `waitUntil`.
 */
export function createAuth(
  settings: AuthSettings,
  database: Database,
  more: {
    waitUntil?: ((promise: Promise<unknown>) => void) | undefined;
    onResetToken?: (authUserId: string, token: string) => void;
  } = {},
) {
  const auth = betterAuth({
    ...authOptions(settings, {
      ...(more.waitUntil ? { waitUntil: more.waitUntil } : {}),
      ...(more.onResetToken ? { onResetToken: more.onResetToken } : {}),
      gate: signInGate(database),
      onPasswordReset: async (authUserId) => {
        // The library's own tables, through its own adapter.
        const { adapter } = await auth.$context;
        await adapter.deleteMany({
          model: "passkey",
          where: [{ field: "userId", value: authUserId }],
        });
      },
    }),
    database: authAdapter(database),
  });
  return auth;
}

export type Auth = ReturnType<typeof createAuth>;

/**
 * The library for this request, or null when `APP_ORIGIN` or `AUTH_SECRET` is
 * missing: the caller then answers 503 rather than run with a guessed value.
 */
export function authFor(
  c: Context<AppEnv>,
  more: { onResetToken?: (authUserId: string, token: string) => void } = {},
): { auth: Auth; settings: AuthSettings } | null {
  const settings = readAuthSettings(c.env);
  if (settings === null) return null;
  return {
    auth: createAuth(settings, c.env.database, { waitUntil: waitUntilOf(c), ...more }),
    settings,
  };
}

/** The request's `waitUntil`, when there is one: `app.request()` in a test has none. */
export function waitUntilOf(c: Context<AppEnv>) {
  try {
    const ctx = c.executionCtx;
    return (promise: Promise<unknown>) => ctx.waitUntil(promise);
  } catch {
    return undefined;
  }
}
