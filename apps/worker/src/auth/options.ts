import { passkey } from "@better-auth/passkey";
import type { BetterAuthOptions, BetterAuthPlugin } from "better-auth";
import { APIError } from "better-auth/api";
import { twoFactor } from "better-auth/plugins";
import type { AuthSettings } from "./settings";

/** The name a passkey and an authenticator app show for this app. */
export const APP_NAME = "FitnessFlare";

/** Where the sign-in library's routes are mounted. */
export const AUTH_BASE_PATH = "/api/v1/auth";

/**
 * Every setting the sign-in library runs with, except the database, which
 * only exists per request. Used by `createAuth()` and by `auth.config.ts`,
 * from which the library's CLI generates its tables, so the two never differ.
 *
 * The sign-in spike (T0.6) records why each setting is what it is, in
 * docs/spikes/sign-in.md.
 */
export function authOptions<Extra extends BetterAuthPlugin[] = []>(
  settings: AuthSettings,
  more: {
    /** Work to finish after the response is sent: the request's `waitUntil`. */
    waitUntil?: (promise: Promise<unknown>) => void;
    /** Extra plugins. Tests use this for the API key plugin, which ships in Phase 4. */
    plugins?: Extra;
  } = {},
) {
  const host = new URL(settings.origin).hostname;
  return {
    appName: APP_NAME,
    baseURL: settings.origin,
    basePath: AUTH_BASE_PATH,
    secret: settings.secret,
    // The app's own origin is the only one allowed to call the library.
    trustedOrigins: [settings.origin],
    telemetry: { enabled: false },
    emailAndPassword: { enabled: true },
    // On in every environment (the library's default is production only),
    // and kept in D1: a Worker's memory is not shared between requests.
    rateLimit: { enabled: true, storage: "database" },
    advanced: {
      // Cloudflare sets this header itself and replaces any value a client sends.
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] },
      ...(more.waitUntil ? { backgroundTasks: { handler: more.waitUntil } } : {}),
    },
    databaseHooks: {
      user: {
        create: {
          // Until invitations exist (T0.7), only the first person on an empty
          // install may sign up. T0.7 replaces this with the invitation check
          // and makes it safe against two sign-ups at the same moment.
          before: async (_user, context) => {
            const users = await context?.context.adapter.count({ model: "user" });
            if (users === undefined || users > 0) {
              throw new APIError("FORBIDDEN", { message: "Sign-up needs an invitation." });
            }
          },
        },
      },
    },
    plugins: [
      // The relying-party ID is the app's own host, never a parent domain:
      // the owner's other apps on that domain have passkeys of their own.
      passkey({ rpID: host, rpName: APP_NAME, origin: settings.origin }),
      twoFactor({ issuer: APP_NAME }),
      ...((more.plugins ?? []) as Extra),
    ],
  } satisfies BetterAuthOptions;
}
