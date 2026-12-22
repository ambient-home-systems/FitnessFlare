/**
 * The words of the Phase 0 sign-in screens (T0.11): signing in, accepting an
 * invitation, adding a passkey and setting up an authenticator app.
 */

/** The shortest password the sign-in library accepts, by its default. */
export const MIN_PASSWORD_LENGTH = 8;

export const signInStrings = {
  title: "Sign in",
  passkey: "Sign in with a passkey",
  passkeyBusy: "Waiting for your passkey…",
  or: "or",
  email: "Email",
  password: "Password",
  submit: "Sign in",
  submitBusy: "Signing in…",
  forgotten:
    "Forgotten your password? Ask whoever runs FitnessFlare in your household for a reset link.",
  newHere: "New here? Open the invitation link you were sent.",
  problems: {
    wrongPassword: "That email and password do not match. Check both and try again.",
    rateLimited: "Too many tries in a short time. Wait a minute, then try again.",
    passkeyCancelled: "No passkey was used. Try again, or sign in with your password.",
    unavailable: "Signing in is not working at the moment. Try again in a few minutes.",
    notAllowed:
      "This account cannot use FitnessFlare. Ask whoever runs it in your household for an invitation.",
    offline: "You are offline. Signing in needs a connection.",
    wrongCode: "That code did not work. Codes change every 30 seconds: try the one showing now.",
    wrongBackupCode: "That backup code did not work. It may have been used already.",
  },
  code: {
    title: "Enter your code",
    intro: "Open your authenticator app and type the 6-digit code it shows for FitnessFlare.",
    label: "Code",
    submit: "Verify",
    submitBusy: "Checking…",
    useBackup: "Use a backup code instead",
    backupIntro:
      "Type one of the backup codes you saved when you set up the authenticator app. Each one works once.",
    backupLabel: "Backup code",
    useApp: "Use the authenticator app instead",
    startAgain: "Start again",
  },
} as const;

export const invitationStrings = {
  title: "Join FitnessFlare",
  firstRunTitle: "Set up FitnessFlare",
  intro: (email: string) =>
    `This invitation is for ${email}. Choose your name and a password to join your household.`,
  expires: (day: string) => `The link works until ${day}.`,
  firstRunIntro:
    "Nobody has signed up yet. The first account runs FitnessFlare for the household and invites everyone else.",
  name: "Your name",
  nameHint: "Shown on your account, and to whoever runs FitnessFlare in your household.",
  email: "Email",
  password: "Password",
  passwordHint: `At least ${MIN_PASSWORD_LENGTH} characters. You can add a passkey next, to sign in without it.`,
  create: "Create account",
  createBusy: "Creating your account…",
  checking: "Checking your invitation…",
  invalid: {
    title: "This invitation cannot be used",
    body: "It may have expired, been used already, or been replaced by a newer one. Ask the person who invited you for a new link.",
  },
  checkFailed: {
    title: "The invitation could not be checked",
    body: "Check the connection and try again.",
  },
  haveAccount: "Already have an account?",
  signInInstead: "Sign in",
  problems: {
    nameMissing: "Add your name.",
    emailInvalid: "Enter an email address, such as alex@example.com.",
    passwordShort: `Use at least ${MIN_PASSWORD_LENGTH} characters.`,
    createFailed: "Your account could not be created. Try again in a few minutes.",
    offline: "You are offline. Creating an account needs a connection.",
  },
} as const;

export const passkeyStrings = {
  title: "Passkeys",
  promptTitle: "Add a passkey",
  intro:
    "A passkey lets you sign in with Face ID or Touch ID instead of typing your password. It is kept in your iPhone's Passwords and works only for FitnessFlare.",
  add: "Add a passkey",
  addAnother: "Add another passkey",
  addBusy: "Waiting for Face ID or Touch ID…",
  notNow: "Not now",
  notNowHint: "You can add one later, from More.",
  added: {
    title: "Passkey added",
    body: "Next time, sign in with your passkey. Your password still works too.",
  },
  continue: "Continue",
  listTitle: "Your passkeys",
  none: "You have no passkey yet.",
  reminder:
    "You sign in with only a password. A passkey or an authenticator app keeps your account safer if the password ever leaks.",
  unnamed: "Passkey",
  /** The name a new passkey is given, from the device it was made on, so the list can tell them apart. */
  deviceNames: { iPhone: "iPhone", iPad: "iPad", mac: "Mac" },
  addedOn: (day: string) => `Added ${day}`,
  problems: {
    cancelled: "No passkey was added. Try again when you are ready.",
    failed: "The passkey could not be added. Try again in a few minutes.",
    unsupported:
      "This browser cannot make passkeys. On an iPhone, open FitnessFlare in Safari or from your home screen.",
    loadFailed: "Your passkeys could not be loaded. Check the connection and try again.",
    offline: "You are offline. Adding a passkey needs a connection.",
  },
} as const;

export const twoFactorStrings = {
  title: "Authenticator app",
  intro:
    "After your password, FitnessFlare asks for a 6-digit code from an authenticator app, such as Passwords on your iPhone. Signing in with a passkey does not.",
  password: {
    label: "Your password",
    hint: "To check it is you before changing how you sign in.",
    submit: "Continue",
    submitBusy: "Checking…",
  },
  /** The password step again, when turning the app off (T0.12). */
  turnOff: {
    intro:
      "Enter your password to turn off the authenticator app. Signing in with your password will then not ask for a code.",
    submit: "Turn off",
    submitBusy: "Turning off…",
    cancel: "Keep it on",
  },
  setup: {
    title: "Add FitnessFlare to the app",
    open: "Open in your authenticator app",
    scan: "On another device? Scan this code with its authenticator app.",
    qrLabel: "QR code for adding FitnessFlare to an authenticator app",
    orKey: "Or type this setup key into the app:",
    keyLabel: "Setup key",
    copyKey: "Copy key",
    codeIntro: "Then type the 6-digit code the app shows for FitnessFlare.",
    codeLabel: "Code from the app",
    submit: "Turn on",
    submitBusy: "Checking…",
  },
  backup: {
    title: "Save your backup codes",
    intro:
      "If you lose your phone, each of these codes signs you in once in place of the app. Keep them somewhere safe, away from this phone.",
    listLabel: "Backup codes",
    copy: "Copy codes",
    saved: "I have saved them",
  },
  on: {
    title: "The authenticator app is on",
    body: "Signing in with your password asks for a code from the app. Signing in with a passkey does not.",
    turnOff: "Turn off",
  },
  copied: "Copied",
  problems: {
    wrongPassword: "That password is not right.",
    wrongCode: "That code did not work. Codes change every 30 seconds: try the one showing now.",
    failed: "That did not work. Try again in a few minutes.",
    offline: "You are offline. Setting up an authenticator app needs a connection.",
  },
} as const;

export const resetPasswordStrings = {
  title: "Choose a new password",
  intro:
    "Your reset link works once. After you save, you sign in with the new password, and every other device is signed out.",
  password: "New password",
  passwordHint: `At least ${MIN_PASSWORD_LENGTH} characters.`,
  save: "Save password",
  saveBusy: "Saving…",
  saved: {
    title: "Your password is changed",
    body: "Sign in with your new password. Your passkeys were removed with the old password: add a new one under More once you are in.",
    signIn: "Sign in",
  },
  invalid: {
    title: "This reset link cannot be used",
    body: "It may have expired, been used already, or been replaced by a newer one. Ask whoever runs FitnessFlare in your household for a new link.",
  },
  problems: {
    passwordShort: `Use at least ${MIN_PASSWORD_LENGTH} characters.`,
    failed: "Your password could not be changed. Try again in a few minutes.",
    offline: "You are offline. Changing your password needs a connection.",
  },
} as const;

export const moreStrings = {
  title: "More",
  signedInAs: (name: string) => `Signed in as ${name}`,
  security: "Sign-in and security",
  passkeys: "Passkeys",
  passkeyCount: (count: number) =>
    count === 0 ? "None yet" : count === 1 ? "1 passkey" : `${count} passkeys`,
  authenticator: "Authenticator app",
  on: "On",
  off: "Off",
  signOut: "Sign out",
  /** Signing out did not reach the server, so the session is still alive (T1.23). */
  signOutOffline: "Signing out needs a connection. You are still signed in.",
  signOutFailed: "Signing out did not work. You are still signed in. Try again.",
  /**
   * Signing out with workouts only on this phone (T3.8, feature spec §53.5):
   * they were tried first, and these could not be sent. Signing out removes nothing.
   */
  signOutWaiting: {
    title: "Sign out?",
    body: (count: number) =>
      count === 1
        ? "1 workout is only on this phone. It stays here and is sent when you sign in again."
        : `${count} workouts are only on this phone. They stay here and are sent when you sign in again.`,
    yes: "Sign out anyway",
    no: "Stay signed in",
  },
  /** Shown to the owner and admins (T0.16). */
  household: "Household",
  /** Reset links made for the member in the last 30 days (T0.19). */
  passwordResets: "Password resets",
  resetCount: (count: number) =>
    count === 0 ? "None" : count === 1 ? "1 in 30 days" : `${count} in 30 days`,
} as const;

/**
 * The reset links someone made for the member (T0.19). Whoever holds a link
 * can set the member's password and sign in as them, so the member is told of
 * every one, and nobody can take one off the list (the owner's decision of
 * 1 Dec 2026, after the T0.13 review).
 */
export const passwordResetStrings = {
  title: "Password resets",
  /** The band across the top of every screen, until "Got it" on this phone. */
  band: (maker: string | null, day: string) =>
    maker === null
      ? `Someone no longer in the household made a link to reset your password on ${day}.`
      : `${maker} made a link to reset your password on ${day}.`,
  review: "Review",
  intro:
    "Whoever holds a reset link can set your password and sign in as you. Every link made for you in the last 30 days is listed here, and nobody can take one off the list.",
  listTitle: "Links made for you",
  madeBy: (maker: string | null) =>
    maker === null ? "Made by someone no longer in the household" : `Made by ${maker}`,
  none: "Nobody has made a reset link for you in the last 30 days.",
  notYou: {
    title: "If you did not ask for one",
    body: "Using a link signs you out on every device and removes your passkeys. If that happened and you did not choose a new password yourself, someone else did. Tell the owner of the household, and ask for a new link to set a password only you know.",
  },
  seen: "Got it",
  seenHint:
    "Hides the notice at the top of the screen on this iPhone. The list stays here for 30 days.",
  seenDone: "The notice is hidden on this iPhone. The list stays here for 30 days.",
} as const;
