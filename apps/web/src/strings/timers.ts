import type { TimerKind } from "@fitnessflare/schema";

/** "1 round" or "8 rounds". */
const rounds = (n: number) => (n === 1 ? "1 round" : `${n.toLocaleString("en-US")} rounds`);
/** "1 step" or "5 steps". */
const steps = (n: number) => (n === 1 ? "1 step" : `${n} steps`);
/** "1 rep" or "5 reps". */
const reps = (n: number) => (n === 1 ? "1 rep" : `${n.toLocaleString("en-US")} reps`);

/**
 * Training's timers (feature spec §51): their kinds in plain words, the
 * screen before one starts, a timer running, its end and its result. A
 * record, not a verdict (§38.4): nothing here calls a result good or short,
 * and nothing cheers.
 */
export const timerStrings = {
  title: "Timers",
  /** The place the timers are in, for the back link. */
  training: "Training",
  intro: "Each runs from the clock, so locking the phone or leaving the app loses nothing.",
  kindsLabel: "Kind of timer",
  kinds: {
    rest: "Rest",
    intervals: "Intervals",
    every_minute: "Every minute",
    as_many_rounds: "As many rounds as possible",
    for_time: "For time",
    steps: "Steps",
  } satisfies Record<TimerKind, string>,
  /** One line under each kind in the list. */
  kindLines: {
    rest: "A rest between sets.",
    intervals: "Work, then rest, for a number of rounds.",
    every_minute: "A round starts at each minute.",
    as_many_rounds: "One countdown. Count your rounds.",
    for_time: "A stopwatch, with a cap if you like.",
    steps: "A list of steps, each with its own time.",
  } satisfies Record<TimerKind, string>,
  open: (kind: string) => `Set up ${kind}`,
  lastUsed: (summary: string) => `Last time: ${summary}`,

  // Before it starts.
  work: "Work",
  rest: "Rest",
  roundsLabel: "Rounds",
  minutesLabel: "Minutes",
  roundLength: "Each round",
  roundLengthHint: "A minute, or longer if you like.",
  length: "Length",
  cap: "Cap",
  capOn: "Stop the clock at a time",
  capOnHint: "The stopwatch stops by itself at the cap.",
  capOffHint: "The stopwatch runs until you press Finish.",
  stepsLabel: "Steps",
  stepName: "Name",
  stepTime: "Time",
  stepNumber: (n: number) => `Step ${n}`,
  addStep: "Add a step",
  removeStep: (name: string) => `Remove ${name}`,
  stepsFull: "A timer holds 50 steps.",
  /** A span typed as minutes and seconds. */
  min: "min",
  sec: "s",
  spanOf: (label: string) => `${label}, minutes and seconds`,
  spanRange: "Check this time. A span is 5 seconds to 60 minutes.",
  roundsRange: "Check this number. A timer runs 1 to 100 rounds.",
  lengthRange: "Check this time. A timer runs at most 6 hours.",
  stepNameNeeded: "Give the step a name.",
  /** The whole length under the numbers: "8 rounds: 24 min". */
  whole: {
    intervals: (n: number, length: string) => `${rounds(n)}: ${length}`,
    every_minute: (n: number, length: string) => `${rounds(n)}: ${length}`,
    as_many_rounds: (length: string) => `${length} on the clock`,
    for_time: (cap: string | null) => (cap ? `Capped at ${cap}` : "No cap"),
    steps: (n: number, length: string) => `${steps(n)}: ${length}`,
  },
  /** A length in words: "24 min", "1 h 5 min", "45 s", "1 min 30 s". */
  lengthWords: (hours: number, minutes: number, seconds: number) =>
    [hours ? `${hours} h` : "", minutes ? `${minutes} min` : "", seconds ? `${seconds} s` : ""]
      .filter(Boolean)
      .join(" ") || "0 s",
  locked: "Nothing sounds while the phone is locked. The timer is right when you look again.",
  soundOff: "Timers do not sound. The screen shows each change.",
  soundSetting: "Change in Training settings",
  noTone:
    "This phone does not play the tone while the app is in the background. Keep the app open to hear it.",
  noAwake:
    "This phone may lock the screen while the timer runs. The time is still right when you come back.",
  start: "Start",

  // Running.
  leadIn: "Starting in",
  skip: "Skip",
  phases: {
    lead_in: "Get ready",
    work: "Work",
    rest: "Rest",
    running: "Time",
    step: "Step",
    done: "Done",
  },
  timeLeft: "Time left",
  timeGone: "Time gone",
  roundOf: (n: number, of: number) => `Round ${n} of ${of}`,
  stepOf: (n: number, of: number) => `Step ${n} of ${of}`,
  wholeLeft: (time: string) => `${time} left in all`,
  next: (what: string) => `Next: ${what}`,
  nextSpan: (what: string, time: string) => `Next: ${what}, ${time}`,
  nextRound: (n: number) => `Next: round ${n}`,
  nextEnd: "Next: the end",
  capAt: (time: string) => `Cap at ${time}`,
  pause: "Pause",
  resume: "Resume",
  end: "End",
  finish: "Finish",
  paused: "Paused",
  foundAgain: "Your timer was still running.",

  // Ending early.
  endTitle: "End the timer?",
  endBody: "What you finished is kept as the result.",
  endConfirm: "End it",
  keepGoing: "Keep going",

  // The end.
  doneTitle: "Timer done",
  endedEarly: "Ended early",
  endedAt: (time: string) => `Ended at ${time}.`,
  took: (time: string) => `Took ${time}.`,
  result: "Result",
  roundsDone: "Rounds finished",
  stepsDone: "Steps finished",
  repsInto: "Reps into the next round",
  timeTaken: "Time",
  capReached: "Capped",
  capReachedLine: (time: string) => `The cap of ${time} was reached.`,
  capReps: "Reps done",
  numberRange: "Check this number.",
  note: "Note",
  logIt: "Log it",
  logging: "Logging…",
  logHint: (day: string) => `Logs it as a workout on ${day}.`,
  done: "Done",
  doneHint: "Done logs nothing.",
  logged: "Logged",
  loggedLine: (day: string) => `Logged as a workout on ${day}.`,
  waiting: "Kept on this phone. It will be sent when there is a connection.",
  toToday: "See it on Today",
  another: "Start another timer",
  /** A timed workout's result where its sets would be: "12 rounds + 5", "14:32", "Capped · 80 reps". */
  resultLine: {
    rounds: (n: number, into: number | null) => (into ? `${rounds(n)} + ${into}` : rounds(n)),
    time: (time: string) => time,
    capped: (n: number) => `Capped · ${reps(n)}`,
  },
  /** A timed workout's name, from its kind and length: "Intervals · 24 min". */
  workoutName: (kind: string, length: string | null) => (length ? `${kind} · ${length}` : kind),
  /** A row on Today or in History: its name, its length, its result. */
  workoutRow: (name: string, length: string, result: string) => `${name} · ${length} · ${result}`,

  // With a routine.
  routineTimer: "Timer",
  routineHint: "Tick sets as usual while it runs. No rest timer starts.",
  routineKept: "Finishing the workout keeps this result with it.",

  /** The band on every other screen while a timer is kept on this phone (§39, §51). */
  band: (kind: string) => `Timer · ${kind}`,
  bandOpen: "Open",
  /** A timer runs at a time: starting another is refused while one is kept. */
  oneAtATime: "A timer is already running on this phone. End it first.",
  logFailed: "It could not be kept on this phone. Try again.",
  tooMany: "20 workouts are waiting to be sent. Connect to send them, then log this.",

  /** Seconds as a clock: "0:45", "12:05", "1:02:05". */
  clock: (minutes: number, seconds: number) => `${minutes}:${String(seconds).padStart(2, "0")}`,
  clockHours: (hours: number, minutes: number, seconds: number) =>
    `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`,
} as const;
