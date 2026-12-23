/**
 * Exercise in the energy target (feature spec §73): earning energy back and
 * different days of the week, both this project's own design and both off
 * until chosen. Nothing is "burned": the words are "energy used in exercise",
 * and an estimate always says it is one.
 */
export const exerciseEnergyStrings = {
  title: "Exercise",
  intro: "Raise a day's calculated target by the energy used in exercise that day.",
  choices: {
    none: "Do not add exercise",
    half: "Add half",
    all: "Add all",
  },
  choiceDetails: {
    none: "The day's target is as before.",
    half: "The target is raised by half of the day's exercise energy.",
    all: "The target is raised by all of it.",
  },
  /** Choosing the adaptive figure (§73.2, Decided). */
  notWithAdaptive:
    "Your target is already worked out from what you eat and weigh, which includes your training.",
  setBack: "Exercise is set back to Do not add exercise, in the same save.",
  /** Shown once on choosing half or all (§73.2). */
  activityNote: (level: string) =>
    `Your activity level should now describe your day outside training. It is set to ${level}.`,
  activityPicker: "Activity level",
  /** Today's exercise, under the choices. */
  todayUsed: (energy: string) => `Today so far: ${energy} used in exercise.`,
  todayNothing: "Nothing logged yet today.",
  noWeight:
    "An estimate needs your weight. Log a weight, or give your device's figure or your own on each activity.",
  typedNote:
    "A day whose goal you typed, or that comes from a preset on the weekly plan, is not changed.",

  // Different days of the week (§73.3).
  daysTitle: "Different days of the week",
  daysIntro: "Move each weekday's calculated target up or down, keeping the week's total the same.",
  daysSwitch: "Move some days",
  daysOff: "Every day has the same target.",
  daysUnder18: "Not offered under 18, since it lowers some days.",
  dayField: (day: string) => `${day} (%)`,
  sum: (sum: string) => `These add up to ${sum}. They need to add up to 0.`,
  sumOk: "These add up to 0, so the week's total is unchanged.",
  helperTitle: "Higher on these days",
  helperBy: "By (%)",
  helperFill: "Fill in the rest",
  helperHint: "The opposite is spread evenly over the other days, rounded so the sum is zero.",
  floorNote: (day: string, more: string) =>
    `On ${day} the safety floor holds the target, so this week comes to ${more} more than without the shift.`,
  outOfRange: "Each day from −25% to +25%, in whole numbers.",
  withAdaptive: "This works with the adaptive figure: it moves days and adds nothing.",

  // The breakdown (§73.2, §73.3).
  steps: {
    exercise: (signed: string, choice: string) => `Exercise: ${signed} (${choice})`,
    exerciseNothing: "Exercise: nothing logged yet today.",
    shift: (day: string, percent: string) => `${day}: ${percent}`,
  },
  half: (whole: string) => `half of ${whole}`,
  all: (whole: string) => `all of ${whole}`,
  item: (name: string, energy: string, kind: string) => `${name}: ${energy}, ${kind}`,
  kinds: {
    device: "from your device",
    estimated: "estimated",
    typed: "you typed this",
  },
  typedLine: "Your typed goal is not changed by exercise or by the day of the week.",
  /** Today's energy card (§73.2). */
  includes: (energy: string) => `Includes ${energy} for exercise.`,
} as const;
