import { formatDay } from "./dates";
import { nutrientNames, unitSymbols } from "./nutrients";
import { shellStrings } from "./shell";
import {
  invitationStrings,
  moreStrings,
  passkeyStrings,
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
    /** What the app's address shows until the signed-in screens are connected (T0.12). */
    holding: "FitnessFlare is being built. There is nothing to sign in to yet.",
    notFound: {
      title: "There is no page here",
      body: "The address may be mistyped.",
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
  nutrients: nutrientNames,
  units: unitSymbols,
} as const;
