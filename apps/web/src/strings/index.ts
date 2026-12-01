import { formatDay } from "./dates";
import { householdStrings, inviteStrings, memberStrings, shareStrings } from "./household";
import { nutrientNames, unitSymbols } from "./nutrients";
import { shellStrings } from "./shell";
import {
  invitationStrings,
  moreStrings,
  passkeyStrings,
  resetPasswordStrings,
  signInStrings,
  twoFactorStrings,
} from "./signIn";

export { formatDay } from "./dates";
export { MIN_PASSWORD_LENGTH } from "./signIn";

/**
 * Every word the app shows a person comes from here. A component never
 * assembles a sentence from fragments, so that a translation could be added
 * later without touching a screen. The mock harness keeps its own words in
 * `mock.ts`, loaded only with the mock screens.
 */
export const strings = {
  app: {
    name: "FitnessFlare",
    /** What the home screen icon and the installed app are called. */
    shortName: "FitnessFlare",
    notFound: {
      title: "There is no page here",
      body: "The address may be mistyped.",
      home: "Go to Today",
    },
  },
  common: {
    loading: "Loading…",
    tryAgain: "Try again",
    close: "Close",
    copied: "Copied",
    problem: "Problem",
  },
  formatDay,
  shell: shellStrings,
  signIn: signInStrings,
  invitation: invitationStrings,
  passkeys: passkeyStrings,
  twoFactor: twoFactorStrings,
  more: moreStrings,
  resetPassword: resetPasswordStrings,
  household: householdStrings,
  invite: inviteStrings,
  member: memberStrings,
  share: shareStrings,
  nutrients: nutrientNames,
  units: unitSymbols,
} as const;
