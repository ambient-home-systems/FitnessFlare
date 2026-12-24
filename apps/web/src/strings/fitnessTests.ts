import type { TestKind, TestMiss } from "@fitnessflare/schema";

/** "1 result" or "12 results". */
const results = (n: number) => (n === 1 ? "1 result" : `${n.toLocaleString("en-US")} results`);

/**
 * Fitness tests (feature spec §69): a short list of this project's own
 * choosing. A result is a number with its date: nothing grades it, ranks it
 * or shows a table of norms (§60.4). The one figure worked out, from the
 * 12-minute run, is always called estimated, with its source.
 */
export const fitnessTestStrings = {
  title: "Fitness tests",
  back: "Fitness tests",
  intro: "A few tests you can repeat now and then, each a number with its date.",
  /** The line each test's screen carries (§69, Default). */
  caution:
    "This is general information, not advice for your body. An all-out effort is not for everyone: if you are unsure, ask someone who knows your health.",
  names: {
    twelve_minute_run: "12-minute run",
    five_km: "5 km time",
    push_ups: "Push-ups",
    one_rep_max: "One-rep maximum",
    max_heart_rate: "Maximum heart rate",
  } satisfies Record<TestKind, string>,
  /** What a result is, under each test's name in the list. */
  whatItIs: {
    twelve_minute_run: "The distance covered in 12 minutes.",
    five_km: "The time to cover 5 km.",
    push_ups: "The most in one go.",
    one_rep_max: "A weight lifted once, for one exercise.",
    max_heart_rate: "The highest heart rate in an all-out effort.",
  } satisfies Record<TestKind, string>,
  /** How each is done, in a few plain steps written for this app. */
  howTo: {
    twelve_minute_run: [
      "Warm up with 10 minutes of easy walking and jogging.",
      "On a flat route or a track, run as far as you can in 12 minutes. Walk when you need to.",
      "Note the distance when the 12 minutes are up, or record it on a watch and use the activity.",
    ],
    five_km: [
      "Warm up with 10 minutes of easy walking and jogging.",
      "Cover 5 km as quickly as feels right for you on the day.",
      "Note the time, or record it and use the activity.",
    ],
    push_ups: [
      "Hands under your shoulders, body in a straight line, from your toes or your knees. Use the same way each time.",
      "Lower until your chest is a fist from the floor, then push back up.",
      "Count the push-ups done in one go, without resting on the floor.",
    ],
    one_rep_max: [
      "Warm up with lighter sets of the exercise.",
      "With someone to spot you, add weight in small steps, resting a few minutes between tries.",
      "The heaviest weight lifted once with good form is the result.",
    ],
    max_heart_rate: [
      "Wear a heart-rate monitor or a watch.",
      "After a good warm-up, run or ride hard up a hill or for a few minutes, finishing as hard as you can.",
      "The highest heart rate it showed is the result. Your zones can use it.",
    ],
  } satisfies Record<TestKind, string[]>,
  howToTitle: "How it is done",
  notTried: "Not tried yet",
  latest: (value: string, day: string) => `${value} on ${day}`,
  results: (n: number) => results(n),
  resultsTitle: "Results",
  chartTitle: "Over time",
  addResult: "Add a result",
  addTitle: "Add a result",
  day: "Day",
  note: "Note",
  value: {
    twelve_minute_run: (unit: string) => `Distance (${unit})`,
    five_km: () => "Time (minutes and seconds)",
    push_ups: () => "Push-ups",
    one_rep_max: (unit: string) => `Weight (${unit})`,
    max_heart_rate: () => "Beats a minute",
  } satisfies Record<TestKind, (unit: string) => string>,
  checkNumber: "Check this number",
  save: "Save",
  saving: "Saving…",
  failed: "That did not save. Try again.",
  cancel: "Cancel",
  useActivity: "Use an activity",
  useActivityTitle: "Use an activity",
  useActivityHint: "Your runs and walks with what this test needs.",
  /** The number an activity gives: "2,410 m from Morning run". */
  fromActivity: (value: string, name: string) => `${value} from ${name}`,
  noActivity: "None of your activities has what this test needs. Type the number instead.",
  /** Why an activity gives no result. */
  misses: {
    sport: "Only a run, a walk or a hike counts for this test.",
    too_short: "Its track is shorter than the test needs.",
    not_five_km: "It is not 5 km.",
    no_distance: "It has no distance.",
    no_heart_rate: "It has no heart rate.",
    not_from_activity: "This test is typed, not taken from an activity.",
  } satisfies Record<TestMiss, string>,
  /** The one estimate (§69). */
  estimateTitle: "Estimated maximal oxygen uptake",
  estimate: (value: string) => `${value} mL/kg/min, estimated`,
  estimateSource:
    "Estimated from the distance by Cooper's formula (1968): the distance in metres less 504.9, divided by 44.73. It was worked out from adults and describes adults.",
  estimateUnder18:
    "No estimate is shown: Cooper's formula was worked out from adults. Your distances are kept and drawn like any result.",
  estimateLine: (value: string) => `Estimated ${value} mL/kg/min`,
  exercise: "Exercise",
  pickExercise: "Choose an exercise",
  /** On an exercise's screen (§69). */
  tested: (weight: string, day: string) => `Tested: ${weight} on ${day}`,
  testedHint: "A tested maximum is not one of your sets, and does not change the estimate.",
  fromActivityRow: (name: string) => `From ${name}`,
  /** A result's activity before its name is read. */
  anActivity: "an activity",
  /** The picker's name for an exercise no longer in the library. */
  unknownExercise: "An exercise no longer in the library",
  edit: "Change",
  editTitle: "Change this result",
  delete: "Delete",
  deleteTitle: "Delete this result?",
  deleteBody: "It is removed from this test's chart and list.",
  deleteFromActivity: "It came from an activity. The activity stays.",
  deleteConfirm: "Delete",
  keep: "Keep",
  conflict: "This result changed on another device. What it holds now is shown.",
  offline: "Adding and changing results needs a connection.",
  loadFailed: {
    title: "The tests did not load",
    body: "Check the connection and try again.",
  },
  /** The row under Training. */
  row: "Fitness tests",
  rowDetail: "A few tests, each a number with its date",
  /** A chart's summary to a screen reader. */
  summary: (name: string, n: number, first: string, last: string) =>
    `${name}, ${results(n)} from ${first} to ${last}. The list of results follows.`,
} as const;
