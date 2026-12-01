/**
 * The words of the mock harness at /mock: for reviewing the screens on a
 * phone, not part of the app. Loaded only with the mock screens.
 */
export const mockStrings = {
  index: {
    title: "Mock screens",
    intro:
      "The real screens, drawn from invented people and data. Nothing here signs in or saves anything. Each screen has its states under Mock controls at its foot.",
    theme: "Theme",
    /** The three theme choices: follow the device, or force one. */
    themeDevice: "Device",
    themeLight: "Light",
    themeDark: "Dark",
    phase0: "Phase 0",
  },
  screens: {
    shell: {
      name: "The shell",
      detail:
        "The frame every signed-in screen sits in: the large title, the member's initial, the bands, and the tab bar.",
    },
    more: {
      name: "More",
      detail: "Who is signed in, the way to passkeys and the authenticator app, and signing out.",
    },
    signIn: {
      name: "Sign in",
      detail:
        "Passkey first, then email and password, then a code for an account with an authenticator app.",
    },
    invitation: {
      name: "Accept an invitation",
      detail:
        "What an invitation link opens, and setting up the owner's account on an empty install.",
    },
    passkeyPrompt: {
      name: "Add a passkey, after signing up",
      detail: "Asked once, straight after a new account is made; it can be put off.",
    },
    passkeys: {
      name: "Passkeys, under More",
      detail:
        "The member's passkeys, adding another, and the reminder for a password-only account.",
    },
    authenticator: {
      name: "Authenticator app",
      detail:
        "Setting up TOTP: the password, the setup key and a first code, the backup codes; and turning it off.",
    },
    resetPassword: {
      name: "Choose a new password",
      detail:
        "What a reset link opens. New in T0.12, for review: not connected until it is approved.",
    },
  },
  controls: {
    title: "Mock controls",
    intro: "Not part of the screen. Choose a state to see it.",
    states: "States",
    all: "All mock screens",
  },
  placeholder: {
    today: "Today, with the diary, the energy ring and water, is drawn in T1.2.",
    foods: "Foods and the food editor are drawn in T1.4.",
    log: "Adding food, with search, recent foods and scanning, is drawn in T1.3.",
    goals: "Goals, presets and the weekly plan are drawn in T1.5.",
  },
  scenes: {
    shell: {
      own: ["Signed in", "Alex, signed in, on their own data: the only data anyone sees."],
      loading: [
        "Loading",
        "Before /me has answered: the profile initial and the page are placeholders.",
      ],
      error: ["Error", "/me did not answer: the page says so and offers to try again."],
      offline: ["Offline", "No connection: the band says what is shown is what the phone saved."],
      "signed-out": [
        "Signed out",
        "A request found the session had ended. What is on screen stays, and the band offers to sign in again.",
      ],
    },
    signIn: {
      ready: ["Ready", "As the screen first opens."],
      "passkey-waiting": ["Passkey waiting", "Safari is showing the passkey sheet."],
      "passkey-cancelled": [
        "Passkey cancelled",
        "The passkey sheet was closed without signing in.",
      ],
      "password-waiting": ["Password waiting", "The email and password are being checked."],
      "wrong-password": ["Wrong password", "The email and password did not match."],
      "rate-limited": ["Too many tries", "The rate limit in front of sign-in answered 429."],
      "not-allowed": [
        "Not a member",
        "A sign-in the library knows, with no member behind it, or one turned off.",
      ],
      unavailable: ["Unavailable", "The sign-in routes answered 503."],
      offline: ["Offline", "No connection: nothing can be pressed until it is back."],
      code: ["Code", "The password was right, and the account has an authenticator app."],
      "code-wrong": ["Wrong code", "The code from the app did not match."],
      "backup-code": ["Backup code", "Signing in with a backup code in place of the app."],
    },
    invitation: {
      open: ["Open", "An open invitation, for jordan@example.com."],
      checking: ["Checking", "While the invitation is looked up."],
      creating: ["Creating", "The account is being made."],
      problems: ["Problems", "Create account pressed with no name and a short password."],
      "create-failed": [
        "Create failed",
        "The sign-up was refused for a reason that is not one field.",
      ],
      invalid: ["Unusable", "The link is expired, used, or replaced (404)."],
      "check-failed": ["Check failed", "The lookup did not answer."],
      offline: ["Offline", "No connection: the account cannot be made until it is back."],
      "first-run": [
        "Empty install",
        "Nobody has signed up yet: the first account is the owner's, and needs no invitation.",
      ],
    },
    passkeyPrompt: {
      ask: ["Ask", "Straight after the account is made."],
      waiting: ["Waiting", "Safari is showing the Face ID or Touch ID sheet."],
      cancelled: ["Cancelled", "The sheet was closed without adding a passkey."],
      unsupported: ["Not supported", "The browser cannot make passkeys."],
      added: ["Added", "A passkey was added."],
      offline: ["Offline", "No connection."],
    },
    passkeys: {
      one: ["One passkey", "Alex has one passkey."],
      none: [
        "None, with reminder",
        "A member who signs in with only a password: the reminder shows.",
      ],
      loading: ["Loading", "While the passkeys are listed."],
      failed: ["Error", "The list did not load."],
      waiting: ["Waiting", "Adding another: Safari is showing its sheet."],
      cancelled: ["Cancelled", "The sheet was closed without adding a passkey."],
      offline: ["Offline", "No connection: the list is what the phone saved, and adding waits."],
    },
    authenticator: {
      password: ["Password", "The library asks for the password before setting up."],
      "wrong-password": ["Wrong password", "The password did not match."],
      setup: [
        "Setup key",
        "The link to Passwords, the QR code for another device, the setup key, and the first code.",
      ],
      "code-wrong": ["Wrong code", "The first code did not match."],
      backup: ["Backup codes", "The app is on: the ten backup codes, shown once."],
      on: ["On", "What the screen shows once the app is set up."],
      "turn-off": [
        "Turning off",
        "Turn off was pressed: the password again, before the app is turned off (T0.12).",
      ],
      offline: ["Offline", "No connection."],
    },
    resetPassword: {
      ready: ["Ready", "A reset link has just been opened."],
      problems: ["Problems", "Save pressed with a password that is too short."],
      saving: ["Saving", "The new password is being saved."],
      failed: ["Failed", "The library did not save it, for a reason that is not the link."],
      saved: ["Saved", "The password is changed; every other device is signed out."],
      invalid: ["Unusable", "The link is expired, used, or replaced."],
      offline: ["Offline", "No connection: nothing can be saved until it is back."],
    },
  },
} as const;
