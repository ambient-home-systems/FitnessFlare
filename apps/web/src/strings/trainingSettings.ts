/**
 * Training settings (feature spec §54): the member's own, each saved on its
 * own. The formulas are named from their publications; the bar and plate
 * sizes are facts about gym equipment.
 */
export const trainingSettingsStrings = {
  title: "Training settings",
  loading: "Loading your training settings…",
  failed: {
    title: "Your training settings did not load",
    body: "Check the connection and try again.",
  },

  weights: "Weights",
  weightUnit: "Weights lifted",
  weightUnits: { lb: "Pounds (lb)", kg: "Kilograms (kg)" },
  weightUnitHint: "Changes what every training screen shows. Nothing you logged changes.",
  switchOffer: {
    title: (unit: string) => `Use ${unit} plates and bar too?`,
    body: (bar: string, plates: string) => `A ${bar} bar, and plates of ${plates}.`,
    yes: "Switch them",
    no: "Keep mine",
  },
  bar: "The bar",
  barHint: "Counted in every weight the plates are worked out for.",
  barRange: "Check this number. A bar is 0 to 100 kg (220 lb).",
  plates: "Plates",
  platesLine: (sizes: string) => sizes,
  platesNone: "No plates. Plates are not worked out.",
  platesTitle: "Plates",
  platesIntro:
    "The sizes you have. The plates for a weight are worked out from these, for one side of the bar.",
  plateUnit: "Plates are marked in",
  plateSize: (size: string) => size,
  pairs: "Pairs",
  pairsAny: "As many as needed",
  pairsOf: (n: number) => (n === 1 ? "1 pair" : `${n} pairs`),
  pairsHint: "Set a count only where you have few.",
  fewer: (size: string) => `One pair fewer of ${size}`,
  more: (size: string) => `One pair more of ${size}`,
  remove: (size: string) => `Remove ${size}`,
  addPlate: "Add a size",
  newSize: "Size",
  add: "Add",
  sizeRange: "Check this number. A plate is more than 0 and at most 100 kg (220 lb).",
  sizeThere: "That size is already listed.",
  platesFull: "Up to 20 sizes.",

  rest: "Rest",
  usualRest: "Usual rest",
  usualRestHint: "Each exercise can have its own.",
  restRange: "Check this time. A rest is 0 to 60 minutes.",
  restAfterSet: "Start a rest after each set",
  restAfterSetOn: "A rest starts when a work or drop set is ticked.",
  restAfterSetOff: "No rest starts by itself. Rest on an exercise still starts one.",

  estimates: "Estimates",
  formula: "Estimated maximum",
  formulas: { epley: "Epley", brzycki: "Brzycki" },
  formulaLines: {
    epley: "Epley (1985): weight × (1 + reps ÷ 30). Reads a little higher under 10 reps.",
    brzycki: "Brzycki (1993): weight × 36 ÷ (37 − reps). Reads a little higher over 10 reps.",
  },
  formulaNote:
    "Both are estimates from a set of 1 to 12 reps, not a lift you did. The two agree at 10 reps.",

  workout: "In a workout",
  effort: "Effort on each set",
  effortOn: "A box for a number from 1 to 10 on each set. Nothing reads it.",
  effortOff: "No effort box.",
  keepAwake: "Keep the screen awake in a workout",
  keepAwakeOn: "The screen stays on while a workout or a timer is open.",
  keepAwakeOff: "The screen locks as usual.",
  sound: "Timers sound",
  soundOn: "One soft tone when a rest or a span ends, while the app is on screen.",
  soundOff: "No sound. The screen shows each change.",
  showOnToday: "Show Training on Today",
  showOnTodayOn: "Today has a Training card.",
  showOnTodayOff: "No card, except on a day with a workout.",

  /** What this phone cannot do, beside its switch. */
  cannotTone: "This phone does not play tones while the app is in the background.",
  cannotAwake: "This phone cannot keep the screen awake. Timers are still right.",

  saving: "Saving…",
  saved: "Saved",
  saveFailed: "That was not saved. Try again.",
  needsConnection: "Changing a setting needs a connection.",
  done: "Done",
  edit: "Change",
} as const;
