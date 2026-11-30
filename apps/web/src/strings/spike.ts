/**
 * The words on the sign-in spike's page (T0.6), a tool for checking the
 * sign-in library on a phone. It is not one of the app's screens, and T0.12
 * deletes it with this file when the real sign-in screens arrive.
 */
export const spikeStrings = {
  title: "Sign-in spike",
  intro:
    "A test page for the sign-in library. It is not part of the app and holds no data beyond the sign-in itself.",
  signedOut: "Signed out",
  signedInAs: (email: string) => `Signed in as ${email}`,
  twoFactorOn: "TOTP is on",
  account: "Account",
  email: "Email",
  password: "Password",
  name: "Name",
  signUp: "Sign up",
  signIn: "Sign in with password",
  passkeys: "Passkeys",
  addPasskey: "Add a passkey",
  signInWithPasskey: "Sign in with a passkey",
  totp: "TOTP",
  enableTotp: "Turn on TOTP (needs the password above)",
  totpLink: "Open in an authenticator app",
  backupCodes: "Backup codes, each usable once:",
  code: "Code from the authenticator app",
  checkCode: "Check code",
  signOut: "Sign out",
  log: "What happened",
  codeNeeded: "Password accepted. Enter a TOTP code to finish signing in.",
  ok: "ok",
  failed: "failed",
  step: (name: string, outcome: string, ms: number, detail: string) =>
    `${name}: ${outcome} in ${ms} ms${detail ? ` (${detail})` : ""}`,
} as const;
