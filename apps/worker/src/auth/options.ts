import { passkey } from "@better-auth/passkey";
import { INVITATION_FIELD } from "@fitnessflare/schema";
import type { BetterAuthOptions, BetterAuthPlugin } from "better-auth";
import { APIError } from "better-auth/api";
import { twoFactor } from "better-auth/plugins";
import type { SignInGate } from "./gate";
import type { AuthSettings } from "./settings";

/** The name a passkey and an authenticator app show for this app. */
export const APP_NAME = "FitnessFlare";

/** How long a password reset link lasts: a day, since it is handed over by a person. */
export const RESET_LINK_SECONDS = 24 * 60 * 60;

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
    /**
     * Who may sign up and who may start a session. Left out (the CLI, which
     * only reads the options to list the tables), nobody may do either.
     */
    gate?: SignInGate;
    /** Given the token of a password reset link as it is made. The admin route uses it. */
    onResetToken?: (authUserId: string, token: string) => void;
    /** Run once a reset link has set a user's password. `createAuth()` removes their passkeys. */
    onPasswordReset?: (authUserId: string) => Promise<void>;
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
    emailAndPassword: {
      enabled: true,
      // There is no email. A reset link is made by the owner or an admin
      // (POST /api/v1/admin/members/:id/reset-link) and handed over by them;
      // the library's own way of asking for one is switched off below.
      sendResetPassword: async ({ user, token }) => more.onResetToken?.(user.id, token),
      resetPasswordTokenExpiresIn: RESET_LINK_SECONDS,
      // A new password ends every session, so a reset also signs out whoever had the old one.
      revokeSessionsOnPasswordReset: true,
      // And it removes the user's passkeys (T0.13): a member who lost theirs
      // adds a new one, and one whose password was reset by someone else
      // finds their passkey gone, so a reset is never silent.
      onPasswordReset: async ({ user }) => more.onPasswordReset?.(user.id),
    },
    // Anyone could otherwise ask for a reset token for any address. Only the
    // admin route asks, through the library's server API, which this does not affect.
    disabledPaths: ["/request-password-reset"],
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
          // Nobody signs up uninvited (§5.4): the first person on an empty
          // install, or someone whose invitation link names their address.
          // Whether the first is the owner is decided when their member row
          // is made, in one batch, so two sign-ups at once give one owner.
          before: async (user, context) => {
            const body: unknown = context?.body;
            const token =
              typeof body === "object" && body !== null && INVITATION_FIELD in body
                ? (body as Record<string, unknown>)[INVITATION_FIELD]
                : undefined;
            if (!(await more.gate?.mayCreateUser(user.email, token))) {
              throw new APIError("FORBIDDEN", { message: "Sign-up needs an invitation." });
            }
          },
        },
      },
      session: {
        create: {
          // A disabled member cannot sign in, by any method.
          before: async (session) => {
            if (!(await more.gate?.mayStartSession(session.userId))) {
              throw new APIError("FORBIDDEN", { message: "This member can no longer sign in." });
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
