import type { ProgramKey, StepKind, Weekday } from "@fitnessflare/schema";

/** "1 session" or "30 sessions". */
const sessions = (n: number) => (n === 1 ? "1 session" : `${n} sessions`);
/** "1 time" or "10 times". */
const timesWord = (n: number) => (n === 1 ? "Once" : `${n} times`);
/** "Two" or "Three", for days a week. */
const countWord = (n: number) => (n === 2 ? "Two" : n === 3 ? "Three" : String(n));
/** "Week 2" or "Weeks 1 and 2" or "Weeks 1 to 4". */
const weeksSpan = (from: number, to: number) =>
  from === to
    ? `Week ${from}`
    : to === from + 1
      ? `Weeks ${from} and ${to}`
      : `Weeks ${from} to ${to}`;

/**
 * Run programs (feature spec §70 and §71): the three programs' own words, a
 * session's steps, starting, marking and stopping. A program is the one
 * place the app says what to do next, and it never says late: no missed,
 * behind or overdue, and nothing counts sessions in a row (§60.4, §70.3).
 * Nothing cheers at the end.
 */
export const programStrings = {
  title: "Programs",
  back: "Programs",
  intro:
    "Walking and running, built up slowly over a few weeks, on two or three days a week that you choose.",
  /** Which program fits, at the top of the list (§70.6). */
  chooseTitle: "Which one fits",
  choose: [
    "Not yet walking briskly for 30 minutes: Walking start.",
    "Walking, but not running yet: First 5K.",
    "Running for 30 minutes: 5K to 10K, or Steady running.",
    "Any of them can begin at a later week, if its first weeks would be easy for you.",
  ],
  /** Each program's own words, by its key (§71). */
  programs: {
    walking_start: {
      name: "Walking start",
      forWhom: "For someone who wants to walk more, before running or instead of it.",
      begin: "Begin when you can walk for 10 minutes.",
      length: "About 4 weeks, 12 walks of 10 to 30 minutes.",
      shape: "Every session is one brisk walk, a little longer every few sessions.",
      notes: [
        "It ends at 30 minutes of brisk walking, which is where First 5K begins. It can also be started again, as often as you like.",
      ],
    },
    first_5k: {
      name: "First 5K",
      forWhom: "For someone who does not run yet.",
      begin: "Begin when you can walk briskly for 30 minutes.",
      length: "About 10 weeks, 30 sessions of 34 to 40 minutes.",
      shape:
        "Every session begins with a 5-minute walk and ends with a 5-minute walk. Between them you run and walk in turns, and the runs grow a little each week.",
      notes: [
        "It ends at 30 minutes of running without a walk. For some people that is 5 km and for others it is less. The distance follows from running regularly, not from running faster.",
      ],
    },
    "5k_to_10k": {
      name: "5K to 10K",
      forWhom: "For someone who runs 5 km, or 30 minutes without a walk.",
      begin: "Begin when you can run for 30 minutes without a walk.",
      length: "About 8 weeks, 24 sessions: 23 of 25 to 60 minutes, and a last one of 10 km.",
      shape:
        "Each week has an easy run, a run with steady parts, and a longer easy run. Weeks 4 and 8 are lighter on purpose.",
      notes: ["Walking for a minute at any point in any session is part of the program."],
    },
    steady_running: {
      name: "Steady running",
      forWhom:
        "For someone who runs 25 minutes without a walk and wants running to be a regular thing, with no race in mind.",
      begin: "Begin when you can run for 25 minutes without a walk.",
      length: "About 8 weeks, 24 sessions of 25 to 50 minutes, all easy.",
      shape: "Every run is easy. Weeks 4 and 8 are lighter.",
      notes: ["It can be started again when it ends, as often as you like."],
    },
  } satisfies Record<
    ProgramKey,
    {
      name: string;
      forWhom: string;
      begin: string;
      length: string;
      shape: string;
      notes: string[];
    }
  >,
  /** The paragraph every program carries (§70.1). */
  general:
    "This is a general program, written for no one in particular. It is not advice for your body or for any condition. Go at your own speed, repeat a week whenever you like, and stop if something hurts.",
  /** The words for effort, said once on a program's screen (§70.1). */
  effortTitle: "The words used",
  effort: {
    walk: "Walk: a brisk walk.",
    run: "Run: running at a speed at which you could talk in full sentences.",
    easy: "Easy: the same, running at a speed at which you could talk in full sentences.",
    steady: "Steady: a little quicker, a speed at which you could say a few words at a time.",
  } satisfies Record<StepKind, string>,
  /** A step's kind, as a session's line says it. */
  steps: {
    walk: "Walk",
    run: "Run",
    easy: "Easy",
    steady: "Steady",
  } satisfies Record<StepKind, string>,
  /** "Run 3 min". */
  stepTime: (kind: string, minutes: string) => `${kind} ${minutes}`,
  /** "Easy, 6.21 mi". */
  stepDistance: (kind: string, distance: string) => `${kind}, ${distance}`,
  /** "5 times: run 3 min, walk 2 min". */
  repeat: (times: number, steps: string) => `${timesWord(times)}: ${steps}`,
  minutes: (n: string) => `${n} min`,
  /** A session's whole length: "35 min in all", or a distance. */
  whole: (length: string) => `${length} in all`,
  wholeDistance: (distance: string) => `${distance} in all`,

  // The list (§70.1).
  listAll: "Programs",
  /** The list's line under a program: "About 10 weeks at three days a week". */
  lengthAtDays: (weeks: number, days: number) =>
    `About ${weeks} weeks at ${countWord(days).toLowerCase()} days a week`,
  inProgress: "In progress",
  /** Where the member is: "Week 3, session 2 next". */
  whereNext: (week: number, session: number) => `Week ${week}, session ${session} next`,
  allDone: "Every session done",
  earlier: "Earlier programs",
  earlierLine: (from: string, to: string, done: number, of: number) =>
    `${from} to ${to} · ${done} of ${sessions(of)} done`,
  startAgain: "Start again",

  // A program (§70.1).
  weekTitle: (week: number) => `Week ${week}`,
  sessionTitle: (week: number, session: number) => `Week ${week}, session ${session}`,
  sessionShort: (session: number) => `Session ${session}`,
  /** Weeks whose three sessions are the same are written once. */
  everySession: "Each session",
  start: "Start",
  startTitle: "Start this program",
  startOn: "Begin on",
  weekdaysLabel: (want: number) => `${countWord(want)} days a week`,
  weekdaysHint: "A day between sessions leaves room to recover.",
  weekdaysCount: (n: number, want: number) =>
    n === want
      ? `${countWord(want)} days chosen.`
      : n < want
        ? `Choose ${want - n} more.`
        : `Choose only ${countWord(want).toLowerCase()}.`,
  /** Where to begin (§70.6). */
  beginAt: "Begin at",
  beginAtHint:
    "Choose the first week that would not be easy for you. The weeks before it are passed over, not counted.",
  weekOption: (week: number) => `Week ${week}`,
  weekOptionFirst: "Week 1, where most begin",
  /** What a week asks, beside it: its longest run, or walk. */
  weekAsksRun: (minutes: string) => `Runs of up to ${minutes}`,
  weekAsksWalk: (minutes: string) => `Walks of up to ${minutes}`,
  weekAsksDistance: (distance: string) => `Up to ${distance}`,
  /** How many days a week (§70.6). */
  daysLabel: "Days a week",
  daysOption: (n: number) => countWord(n),
  daysLine: (n: number, weeks: number) =>
    n === 3
      ? `A session each day you choose: about ${weeks} weeks.`
      : `The same sessions, spread out: about ${weeks} weeks.`,
  startConfirm: "Start",
  cancel: "Cancel",
  /** Starting with another in progress (§70.1). */
  switchTitle: "Stop your program?",
  switchBody: (name: string, week: number) =>
    `You are on ${name}, week ${week}. Stop it and start this one?`,
  switchConfirm: "Stop it and start this one",
  switchKeep: (name: string) => `Keep ${name}`,
  weekdaysNow: (days: string) => `On ${days}`,
  changeWeekdays: "Change days",
  weekdaysChangeHint: "This changes when your next session falls, and nothing before it.",
  saveWeekdays: "Save days",
  /** Where the member began, when it was not week 1 (§70.6). */
  beganAt: (week: number) =>
    `You began at week ${week}. ${weeksSpan(1, week - 1)} ${week === 2 ? "is" : "are"} passed over.`,
  /** A week just finished (§70.6): what the next asks, and the choice to do it again. */
  weekDone: (week: number, asks: string) =>
    `Week ${week} is done. Week ${week + 1}: ${asks.toLowerCase()}.`,
  weekDoneHint: (week: number) => `If week ${week} felt hard, do it again before going on.`,
  repeatWeekN: (week: number) => `Repeat week ${week}`,
  moveWeek: "Move to another week",
  moveTitle: "Move to another week",
  moveHint:
    "Back takes the marks off that week and the weeks after it. Forward passes over the weeks between. Your activities stay.",
  weekHere: "You are here",
  moveBack: (week: number, last: number) =>
    `${weeksSpan(week, last)} begin${week === last ? "s" : ""} again.`,
  moveForward: (from: number, to: number) =>
    `${weeksSpan(from, to)} ${from === to ? "is" : "are"} passed over.`,
  moveConfirm: (week: number) => `Move to week ${week}`,
  /** Days joined: "Monday, Wednesday and Friday". */
  dayList: (days: string[]) =>
    days.length < 2
      ? (days[0] ?? "")
      : `${days.slice(0, -1).join(", ")} and ${days[days.length - 1]}`,
  weekdayShort: {
    monday: "Mon",
    tuesday: "Tue",
    wednesday: "Wed",
    thursday: "Thu",
    friday: "Fri",
    saturday: "Sat",
    sunday: "Sun",
  } satisfies Record<Weekday, string>,
  progress: (done: number, of: number) => `${done} of ${sessions(of)} done`,
  nextOn: (day: string) => `Next session: ${day}`,
  nextToday: "Next session: today",
  /** A session waiting from an earlier day: no word about the days. */
  nextWaiting: "Next session: whenever you are ready",
  repeatWeek: "Repeat this week",
  repeatWeekHint: "Takes the marks off this week's sessions, so the week begins again.",
  stop: "Stop this program",
  stopTitle: "Stop this program?",
  stopBody: "Your activities stay. The program's place is kept under Earlier programs.",
  stopConfirm: "Stop it",
  keep: "Keep going",
  /** The end (§70.4): one plain line, and what follows. */
  finished: (name: string) => `You have done every session of ${name}.`,
  followOn: "What could come next",
  marks: {
    done: "Done",
    skipped: "Skipped",
    passed: "Passed over",
    next: "Next",
  },
  markLine: {
    activity: (day: string, name: string) => `Done ${day} · ${name}`,
    tick: (day: string) => `Done ${day}`,
    skipped: (day: string) => `Skipped ${day}`,
  },

  // A session (§70.2).
  sessionTitleOf: (name: string) => name,
  startTimer: "Start with the timer",
  timerHint: "The steps run on the Steps timer, with a tone at each change.",
  stopwatch: "Start the stopwatch",
  stopwatchHint: "This session has a step by distance, so it runs on the stopwatch.",
  markDone: "Mark as done",
  markDoneTitle: "Mark as done",
  markDoneOn: "Done on",
  useActivity: "Use an activity",
  useActivityTitle: "Use an activity",
  useActivityHint: "Your runs, walks and hikes that do no session yet.",
  noActivities: "No run, walk or hike is free to use. Add one, or mark the session as done.",
  skip: "Skip",
  skipHint: "Moves on, and leaves this session marked skipped.",
  /** A session passed over (§70.6). */
  passedHint:
    "Before the week you began at, or moved past. To do it, move back to its week from the program's screen.",
  notDone: "Not done",
  notDoneHint: "Takes the mark away. Any activity stays an activity.",
  doneOn: (day: string) => `Done ${day}`,
  doneBy: (name: string) => `By ${name}`,
  skippedOn: (day: string) => `Skipped ${day}`,
  earlyHint: "You can do this session today, ahead of its day.",
  waitingHint: "This session waits for you, and the ones after it move with it.",
  /** A session's place, above its steps. */
  sessionOf: (name: string, week: number, session: number) =>
    `${name} · Week ${week}, session ${session}`,
  /** On the timer: what it is running. */
  timerOf: (name: string, week: number, session: number) =>
    `${name}, week ${week}, session ${session}`,
  /** The timer's end (§70.2). */
  endTitle: "Session finished",
  endLine: (length: string) => `${length} on the timer.`,
  endDone: "Done",
  endDoneHint: "Marks the session done.",
  endActivity: "Add it as an activity",
  endActivityHint:
    "Opens a typed run or walk with today, the start and the time filled in, for you to add the distance. That activity then does the session.",
  endWatchHint:
    "Recorded it on a watch too? Bring the file in later and tick this session at review.",
  endOffline:
    "Marking a session needs a connection. This stays here until there is one, or until you leave this screen.",
  saving: "Saving…",
  failed: "That did not save. Try again.",
  offline: "Starting, marking and stopping need a connection. The timer works without one.",
  offlineList: "Starting a program needs a connection.",
  loadFailed: {
    title: "Programs did not load",
    body: "Check your connection and try again.",
  },
  conflict: "This program changed on another device. What it holds now is shown.",
  forecastTitle: "The next six hours",
  forecastWhere: "Near where your latest activity with a track began.",
  forecastFailed: "The weather service did not answer.",
  /** The program's row under Training. */
  row: "Programs",
  rowDetail: (name: string, week: number, session: number) =>
    `${name} · Week ${week}, session ${session} next`,
  rowNone: "Running, built up over a few weeks",
} as const;
