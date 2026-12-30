import { activityStrings } from "./activities";
import { alerts as alertStrings } from "./alerts";
import { checkInStrings } from "./checkIn";
import { exportStrings, fieldNames, fileSize, importStrings } from "./data";
import { formatDay, formatDayIn, formatDayTime } from "./dates";
import { exerciseEnergyStrings } from "./exerciseEnergy";
import { fitnessTestStrings } from "./fitnessTests";
import { foodsStrings } from "./foods";
import { goalsStrings } from "./goals";
import {
  householdStrings,
  inviteStrings,
  memberStrings,
  providerSettingsStrings,
  shareStrings,
} from "./household";
import { logStrings } from "./log";
import { nutrientNames, unitSymbols } from "./nutrients";
import { programStrings } from "./programs";
import { settingsStrings } from "./settings";
import { shellStrings } from "./shell";
import {
  invitationStrings,
  moreStrings,
  passkeyStrings,
  passwordResetStrings,
  resetPasswordStrings,
  signInStrings,
  twoFactorStrings,
} from "./signIn";
import { timerStrings } from "./timers";
import { todayStrings } from "./today";
import { trainingStrings } from "./training";
import { trainingSettingsStrings } from "./trainingSettings";
import { trainingTrendsStrings } from "./trainingTrends";
import { trendsStrings } from "./trends";
import { weatherStrings } from "./weather";
import { workoutStrings } from "./workout";

export { formatDay, formatDayIn, formatDayTime } from "./dates";
export { MIN_PASSWORD_LENGTH } from "./signIn";

/**
 * Every word the app shows a person comes from here. A component never
 * assembles a sentence from fragments, so that a translation could be added
 * later without touching a screen. The mock harness keeps its own words in
 * `mock.ts`, loaded only with the mock screens.
 */
export const strings = {
  alerts: alertStrings,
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
  formatDayIn,
  formatDayTime,
  shell: shellStrings,
  signIn: signInStrings,
  invitation: invitationStrings,
  passkeys: passkeyStrings,
  twoFactor: twoFactorStrings,
  more: moreStrings,
  resetPassword: resetPasswordStrings,
  passwordResets: passwordResetStrings,
  household: householdStrings,
  providerSettings: providerSettingsStrings,
  invite: inviteStrings,
  member: memberStrings,
  share: shareStrings,
  today: todayStrings,
  checkIn: checkInStrings,
  trends: trendsStrings,
  training: trainingStrings,
  workout: workoutStrings,
  activities: activityStrings,
  timers: timerStrings,
  trainingSettings: trainingSettingsStrings,
  programs: programStrings,
  fitnessTests: fitnessTestStrings,
  trainingTrends: trainingTrendsStrings,
  weather: weatherStrings,
  exerciseEnergy: exerciseEnergyStrings,
  imports: importStrings,
  exports: exportStrings,
  fieldNames,
  fileSize,
  log: logStrings,
  foods: foodsStrings,
  goals: goalsStrings,
  settings: settingsStrings,
  nutrients: nutrientNames,
  units: unitSymbols,
} as const;
