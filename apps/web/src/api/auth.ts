import { passkeyClient } from "@better-auth/passkey/client";
import { INVITATION_FIELD } from "@fitnessflare/schema";
import { createAuthClient } from "better-auth/client";
import { twoFactorClient } from "better-auth/client/plugins";
import { markSignedIn } from "./session";

/**
 * The sign-in library's own client, for its routes under `/api/v1/auth`. It is
 * the one way, beside `api()`, that the app talks to the Worker: sign-in,
 * sign-up, passkeys and the authenticator app are the library's, and its
 * client runs the passkey ceremony in the browser. Everything else goes
 * through `api()`.
 *
 * The functions below are all the app asks of it. Each answers what the
 * screens need to know, so no screen reads the library's error codes.
 */
export const authClient = createAuthClient({
  basePath: "/api/v1/auth",
  plugins: [passkeyClient(), twoFactorClient()],
});

/**
 * Why the library said no, as the screens tell it:
 * - `cancelled`: the passkey sheet was closed, or the browser refused the ceremony.
 * - `wrong`: what was typed does not match (a password, a code).
 * - `rateLimited`: too many tries in a short time (429).
 * - `forbidden`: the library or our gate refused this person (403): no invitation, or turned off.
 * - `signedOut`: the action needs a session and there is none (401 where one was expected).
 * - `unavailable`: the server failed or sign-in is not set up (5xx).
 * - `unreachable`: the request never arrived.
 */
export type AuthFailure =
  | "cancelled"
  | "wrong"
  | "rateLimited"
  | "forbidden"
  | "signedOut"
  | "unavailable"
  | "unreachable";

export type AuthResult<T = undefined> =
  | { ok: true; value: T }
  | { ok: false; failure: AuthFailure };

type LibraryError = { status?: number; code?: string } | null | undefined;
type LibraryAnswer<T> = { data?: T | null; error?: LibraryError };

/** Reads a library error as one of the failures above. `needsSession` reads 401 as signed out. */
export function failureOf(error: NonNullable<LibraryError>, needsSession = false): AuthFailure {
  const status = error.status ?? 0;
  const code = error.code ?? "";
  // The passkey client reports a ceremony the browser ended as a 400 with a WebAuthn code.
  if (code === "AUTH_CANCELLED" || code.startsWith("ERROR_")) return "cancelled";
  if (status === 0) return "unreachable";
  if (status === 429) return "rateLimited";
  if (status === 403) return "forbidden";
  if (status === 401 && needsSession) return "signedOut";
  if (status >= 500) return "unavailable";
  return "wrong";
}

/** Runs one call to the library and reads its answer. A call that throws never reached the server. */
async function call<T, R = T>(
  run: () => Promise<LibraryAnswer<T>>,
  options: { needsSession?: boolean; read?: (data: T) => R } = {},
): Promise<AuthResult<R>> {
  let answer: LibraryAnswer<T>;
  try {
    answer = await run();
  } catch {
    return { ok: false, failure: "unreachable" };
  }
  if (answer.error) {
    return { ok: false, failure: failureOf(answer.error, options.needsSession) };
  }
  const data = answer.data as T;
  return { ok: true, value: options.read ? options.read(data) : (data as unknown as R) };
}

/** Whether this browser can make and use passkeys at all. */
export function passkeysSupported(): boolean {
  return typeof window !== "undefined" && typeof window.PublicKeyCredential === "function";
}

export function signInWithPasskey(): Promise<AuthResult<unknown>> {
  return call(() => authClient.signIn.passkey());
}

/** Signs in with a password. `needsCode` when the account has an authenticator app: a code comes next. */
export function signInWithPassword(
  email: string,
  password: string,
): Promise<AuthResult<{ needsCode: boolean }>> {
  return call(() => authClient.signIn.email({ email, password }), {
    read: (data) => ({
      needsCode: Boolean((data as { twoFactorRedirect?: boolean } | null)?.twoFactorRedirect),
    }),
  });
}

/** The second step of a password sign-in: a code from the app, or a backup code. */
export function verifySignInCode(
  code: string,
  kind: "app" | "backup",
): Promise<AuthResult<unknown>> {
  return call(() =>
    kind === "app"
      ? authClient.twoFactor.verifyTotp({ code })
      : authClient.twoFactor.verifyBackupCode({ code }),
  );
}

export type NewAccount = { name: string; email: string; password: string };

/**
 * Makes an account and signs it in. With an invitation's token, the library's
 * sign-up hook checks it names this address; without one, it lets only the
 * first person on an empty install through (implementation plan §5.4).
 */
export function signUp(account: NewAccount, invitation?: string): Promise<AuthResult<unknown>> {
  return call(() =>
    authClient.signUp.email({
      ...account,
      ...(invitation ? { [INVITATION_FIELD]: invitation } : {}),
    } as NewAccount),
  );
}

export function addPasskey(name: string | undefined): Promise<AuthResult<unknown>> {
  return call(() => authClient.passkey.addPasskey(name ? { name } : {}), { needsSession: true });
}

/** A passkey as the screens show it. */
export type PasskeyRecord = { id: string; name: string | null; createdAt: string };

export function listPasskeys(): Promise<AuthResult<PasskeyRecord[]>> {
  return call(
    () =>
      authClient.$fetch<{ id: string; name?: string | null; createdAt: string | Date }[]>(
        "/passkey/list-user-passkeys",
        { method: "GET" },
      ),
    {
      needsSession: true,
      read: (rows) =>
        (rows ?? []).map((row) => ({
          id: row.id,
          name: row.name ?? null,
          createdAt: new Date(row.createdAt).toISOString(),
        })),
    },
  );
}

/** Starts setting up the authenticator app: the library checks the password and gives the setup address and backup codes. */
export function startTotp(
  password: string,
): Promise<AuthResult<{ totpUri: string; backupCodes: string[] }>> {
  return call(() => authClient.twoFactor.enable({ password, method: "totp" }), {
    needsSession: true,
    read: (data) =>
      "totpURI" in data
        ? { totpUri: data.totpURI, backupCodes: data.backupCodes }
        : { totpUri: "", backupCodes: [] },
  });
}

/** Turns the authenticator app on with its first code. */
export function confirmTotp(code: string): Promise<AuthResult<unknown>> {
  return call(() => authClient.twoFactor.verifyTotp({ code }), { needsSession: true });
}

export function stopTotp(password: string): Promise<AuthResult<unknown>> {
  return call(() => authClient.twoFactor.disable({ password }), { needsSession: true });
}

/**
 * Sets a new password with the token from a reset link. The library spends the
 * token and signs the member out everywhere. `wrong` means the link is
 * expired, used or replaced.
 */
export function resetPassword(token: string, newPassword: string): Promise<AuthResult<unknown>> {
  return call(() => authClient.resetPassword({ token, newPassword }));
}

/**
 * Ends the session. Only an answer from the server ends it: with no
 * connection the cookie would outlive a sign-out that never arrived, and the
 * next person to open the app would be signed in as this member. So the
 * member stays signed in, and More says why (the owner's decision of 7 Dec
 * 2026, T1.23, issue #64). A session already ended counts as ended.
 */
export async function signOut(): Promise<"ended" | "offline" | "failed"> {
  let answer: LibraryAnswer<unknown>;
  try {
    answer = (await authClient.signOut()) as LibraryAnswer<unknown>;
  } catch {
    return "offline";
  }
  const status = answer?.error?.status;
  if (status === 0) return "offline";
  if (answer?.error && status !== 401) return "failed";
  markSignedIn();
  return "ended";
}
