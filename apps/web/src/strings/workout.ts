/**
 * A workout's words (feature spec §40 to §48, §52, §53): Training on Today,
 * the start sheet, the workout and its sheets, the rest timer, suggestions,
 * warm-ups and plates, records, finishing, history, the guide, and what a
 * workout waiting on the phone says. A record and a suggestion, not a
 * verdict (§38.4): no word here praises, warns or calls a workout good,
 * hard, short or missed.
 */

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/** "8, 7 and 6": a list of numbers or words, in one sentence. */
const and = (items: readonly (string | number)[]) =>
  new Intl.ListFormat("en-GB", { style: "long", type: "conjunction" }).format(items.map(String));

const RECORD_OF = {
  heaviest: "Heaviest weight",
  one_rep: "Best estimated max",
  reps_at_weight: "Most reps at this weight",
  reps: "Most reps in a set",
  longest_time: "Longest time",
  longest_distance: "Longest distance",
  workout_volume: "Most volume in one workout",
} as const;

export const workoutStrings = {
  /** A weight and its unit: "225 lb". */
  weight: (number: string, unit: string) => `${number} ${unit}`,
  /** A distance and its unit: "2.5 km". */
  distance: (number: string, unit: string) => `${number} ${unit}`,
  units: { lb: "lb", kg: "kg", mi: "mi", km: "km", m: "m", yd: "yd" },
  /** A length of time: "52 min", "1 h 5 min". */
  length: (hours: number, minutes: number) =>
    hours === 0 ? `${minutes} min` : minutes === 0 ? `${hours} h` : `${hours} h ${minutes} min`,
  bodyweight: "Bodyweight",
  added: (weight: string) => `+${weight}`,
  assisted: (weight: string) => `−${weight}`,
  timesReps: (what: string, reps: number) => `${what} × ${reps}`,
  reps: (reps: number) => `${reps} ${plural(reps, "rep", "reps")}`,
  /** A distance and a time together: "2 km · 9:40". */
  list: (parts: readonly string[]) => parts.join(" · "),
  /** A workout's sets of one exercise, in a history row: "185 lb × 8, 185 lb × 8". */
  setList: (sets: readonly string[]) => sets.join(", "),

  startedAt: (time: string) => `Started ${time}`,
  startedFrom: (time: string, routine: string) => `Started ${time} · from ${routine}`,
  dayAt: (day: string, time: string) => `${day}, ${time}`,
  summaryLine: (length: string, sets: number, volume: string) =>
    `${length} · ${sets} ${plural(sets, "set", "sets")} · ${volume}`,
  fromRoutine: (routine: string) => `From ${routine}`,
  empty: "No exercises yet. Add one to start logging.",
  /** The workout screen's title while the workout is read (T3.14). */
  title: "Workout",
  /** A workout this phone does not hold and the server does not have (T3.14). */
  gone: {
    title: "This workout is not here",
    body: "It may have been deleted on another device.",
    offline: "This workout is not on this phone. It needs a connection to open.",
  },
  /** The offline band on training's screens (§53.1). */
  offlineBand: "No connection. Workouts are kept on this phone and sent later.",
  addExercise: "Add exercise",
  todayNote: (note: string) => `Today: ${note}`,
  retired: "No longer in the library",
  noEstimate: "Estimates are given for sets of 1 to 12 reps.",
  caps: {
    exercises: "A workout holds at most 40 exercises.",
    sets: "A workout holds at most 400 sets.",
  },

  renameLabel: "Name",

  menu: {
    title: "Workout menu",
    rename: "Rename",
    note: "Note",
    guide: "Guide me",
    timer: (name: string) => `Timer: ${name}`,
    discard: "Discard workout",
  },

  card: {
    menu: (exercise: string) => `${exercise}: more`,
    sets: (exercise: string) => `Sets of ${exercise}`,
    addSet: "Add set",
    warmUps: "Add warm-ups",
    plates: "Plates",
    rest: "Rest",
    note: "Note for today",
    superset: "Superset with…",
    leaveSuperset: "Leave superset",
    up: "Move up",
    down: "Move down",
    replace: "Replace",
    remove: "Remove",
  },

  set: {
    setHead: "Set",
    lastHead: "Last time",
    repsHead: "Reps",
    timeHead: "Time",
    noLast: "Nothing last time",
    work: (n: number) => `Set ${n}`,
    kindName: { warmup: "Warm-up", drop: "Drop set", work: "Set" },
    mark: { warmup: "W", drop: "D", work: "" },
    menu: (set: string) => `${set}: kind or remove`,
    menuTitle: "This set",
    kindChoice: { work: "Work set", warmup: "Warm-up", drop: "Drop set" },
    remove: "Remove set",
    /** What a screen reader says for a field: "Set 2, weight, pounds". */
    field: (set: string, field: string, unit: string) => `${set}, ${field}, ${unit}`,
    fieldName: { weight: "weight", reps: "reps", time: "time", distance: "distance" },
    unitSpoken: {
      lb: "pounds",
      kg: "kilograms",
      mi: "miles",
      km: "kilometres",
      time: "minutes and seconds",
      reps: "count",
    },
    tick: (set: string, what: string) => `Log ${set}: ${what}`,
    untick: (set: string) => `${set} done. Mark it planned again`,
    start: (set: string) => `Start ${set}`,
    stop: (set: string) => `Stop ${set} and log it`,
    counting: (set: string) => `${set}, time`,
    addedMark: "+",
    assistedMark: "−",
    addedSwitch: (set: string) => `${set}: weight added. Change to assisted`,
    assistedSwitch: (set: string) => `${set}: assisted. Change to weight added`,
    effort: "Effort",
    effortOf: (set: string) => `${set}, effort, 1 to 10`,
    missing: {
      weight: "Type the weight to log this set.",
      reps: "Type the reps to log this set.",
      time: "Type the time to log this set.",
      distance: "Type a distance or a time to log this set.",
    },
  },

  superset: {
    title: (letter: string) => `Superset ${letter}`,
    line: "A set of each in turn, then the rest.",
    chooseTitle: "Superset with…",
    choose: "Choose the exercises to do in turn with this one.",
    make: "Make superset",
  },

  restSheet: {
    title: (exercise: string) => `Rest for ${exercise}`,
    length: "Rest (minutes:seconds)",
    online: "Used for this exercise from now on.",
    offline: "Used for this workout. With a connection, it is kept for this exercise.",
    start: "Start a rest now",
  },

  noteSheet: {
    workout: "Note on this workout",
    exercise: (exercise: string) => `Note for today: ${exercise}`,
    label: "Note",
    save: "Save note",
  },

  record: {
    word: "Record",
    of: RECORD_OF,
    edit: "Edit",
    again: "Do it again",
    saveRoutine: "Save as a routine",
    saveRoutineOffline: "Saving a routine needs a connection.",
    delete: "Delete workout",
    deleteTitle: "Delete this workout?",
    deleteBody: (sets: number) =>
      `Delete this workout and its ${sets} ${plural(sets, "set", "sets")}? This cannot be undone.`,
    deleteYes: "Delete workout",
    keep: "Keep it",
  },

  edit: {
    day: "Day",
    start: "Start time",
    minutes: "Length (minutes)",
    done: "Done",
  },

  discard: {
    title: "Discard this workout?",
    body: (sets: number) =>
      `Its ${sets} done ${plural(sets, "set goes", "sets go")} with it. This cannot be undone.`,
    bodyEmpty: "Nothing was logged in it.",
    yes: "Discard workout",
    no: "Keep it",
  },

  finish: {
    action: "Finish",
    title: "Finish this workout?",
    left: (sets: number) => `${sets} ${plural(sets, "set", "sets")} not done.`,
    without: "Finish without them",
    keepGoing: "Keep going",
    nothing: "Nothing was logged. Discard this workout?",
  },

  stillGoing: {
    title: "Still going?",
    body: (when: string) => `This workout was last changed ${when}.`,
    finish: "Finish it",
    keep: "Keep going",
  },

  elsewhere: {
    changed: "Some sets were changed on another device. This shows what was saved.",
    deleted: "This workout was deleted on another device.",
    putBack: "Put it back",
    letGo: "Let it go",
  },

  /** What a waiting workout says, in the same words wherever it appears (§53.2). */
  sync: {
    kept: "Kept on this phone. It will be sent when there is a connection.",
    sending: "Sending…",
    signIn: "Sign in again to send this workout.",
    refused: {
      too_big: "Not sent: this workout has more exercises or sets than a workout can hold.",
      bad_day:
        "Not sent: the server will not take this day, which means the phone's date is wrong.",
    } as Record<"too_big" | "bad_day", string>,
    refusedHelp: "Change the workout to send it again, or discard it.",
    discard: "Discard",
  },

  /** The rest timer (§44). */
  rest: {
    label: "Rest",
    left: "Rest left",
    over: "Rest over",
    since: (time: string) => `${time} ago`,
    less: "−30 s",
    more: "+30 s",
    /** Each begins with what the button shows, so a spoken name matches the label (WCAG 2.5.3). */
    lessSpoken: "−30 s, 30 seconds less",
    moreSpoken: "+30 s, 30 seconds more",
    skip: "Skip",
    dismiss: "Dismiss",
    silent: "Timers are silent",
    locked: "The timer cannot sound while the phone is locked.",
  },

  /** One sentence a case (§45), never assembled from parts. */
  suggest: {
    needsConnection: "Last time needs a connection.",
    neverLogged: "Nothing logged for this yet.",
    sameAsLast: "Same as last time.",
    allReached: (sets: number, reps: number, step: string) =>
      sets === 1
        ? `The set reached ${reps} last time: up ${step}.`
        : `All ${sets} sets reached ${reps} last time: up ${step}.`,
    fellShort: (done: readonly number[], target: number) =>
      `${and(done)} of ${target} last time: same weight.`,
    inRange: (min: number, max: number) =>
      `Working from ${min} to ${max} reps: the weight goes up when every set reaches ${max}.`,
    topReached: (sets: number, max: number, step: string, min: number) =>
      sets === 1
        ? `The set reached ${max}: up ${step}, back to ${min}.`
        : `All ${sets} sets reached ${max}: up ${step}, back to ${min}.`,
    shortTwice: (target: number) => `Short of ${target} twice running: same weight again.`,
    easeOff: (target: number, weight: string) =>
      `Short of ${target} three times running: down to ${weight}.`,
  },

  /** The plates sheet (§46.2). */
  plates: {
    title: (weight: string) => `Plates for ${weight}`,
    bar: (bar: string) => `Bar: ${bar}`,
    barAlone: "The bar alone",
    eachSide: (plates: readonly string[], unit: string) =>
      `Each side: ${plates.join(", ")} ${unit}`,
    unit: { lb: "lb", kg: "kg" },
    total: (both: string) => `Total ${both}`,
    bothUnits: (lifted: string, plates: string) => `${lifted} (${plates})`,
    under: (weight: string, gap: string) => `You can make ${weight}, ${gap} under.`,
    over: (weight: string, gap: string) => `You can make ${weight}, ${gap} over.`,
    use: (weight: string) => `Use ${weight}`,
    lighter: (bar: string) => `That is lighter than the bar. The bar alone is ${bar}.`,
    barChoice: "Bar",
    yourBar: (bar: string) => `${bar} (yours)`,
    barOnce: "A bar chosen here is for this set only.",
    notSetUp: "Your bar and plates are not set up yet, so this uses the usual set.",
    setUp: "Set up your bar and plates",
    settings: "Your bar and plates",
  },

  /** The summary after finishing (§43.7). */
  summary: {
    title: "Workout finished",
    length: "Length",
    sets: "Sets",
    volume: "Volume",
    uncounted: "Bodyweight, assisted and warm-up sets are not part of the volume.",
    records: "Records",
    note: "Note",
    update: {
      title: (routine: string) => `Update ${routine}?`,
      change: ({ added, removed, sets }: { added: number; removed: number; sets: number }) =>
        [
          added > 0 ? `Adds ${added} ${plural(added, "exercise", "exercises")}` : null,
          removed > 0 ? `removes ${removed} ${plural(removed, "exercise", "exercises")}` : null,
          sets !== 0
            ? `${sets > 0 ? "adds" : "removes"} ${Math.abs(sets)} ${plural(Math.abs(sets), "set", "sets")}`
            : null,
        ]
          .filter((part): part is string => part !== null)
          .map((part, index) => (index === 0 ? part[0]?.toUpperCase() + part.slice(1) : part))
          .join(", ")
          .concat(". Weights come from what you do.")
          .replace(/^\. /, "Changes the order, groups or reps of its sets. "),
      action: "Update the routine",
      updating: "Updating the routine",
      offline: "Updating a routine needs a connection. It is offered again next time.",
      updated: (routine: string) => `${routine} is updated.`,
      failed: "The routine could not be updated. Try again.",
    },
    done: "Done",
  },

  /** The guide (§52). */
  guide: {
    title: "Guide",
    more: "More",
    setOf: (n: number, of: number) => `Set ${n} of ${of}`,
    round: (letter: string, at: number, of: number) => `Superset ${letter} · ${at} of ${of}`,
    last: (set: string) => `Last time: ${set}`,
    noLast: "Nothing last time.",
    done: "Done",
    start: "Start",
    stop: "Stop and log",
    next: (what: string) => `Next: ${what}`,
    nextSet: (n: number, of: number) => `set ${n} of ${of}`,
    /** After the last set's rest: what comes is finishing. */
    nextFinish: "finishing the workout",
    skipSet: "Skip set",
    skipExercise: "Skip exercise",
    back: "Back to the list",
    backShort: "Workout",
    allDone: "Every set is done.",
    allDoneLine: "Finish the workout, or go back to the list to add more.",
    offlinePicture: "Pictures not opened before need a connection. The diagram is shown.",
  },

  /** The start sheet (§42). */
  start: {
    title: "Start a workout",
    routines: "Routines",
    fromPlan: (exercises: number) =>
      `From your plan · ${exercises} ${plural(exercises, "exercise", "exercises")}`,
    exercises: (n: number) => `${n} ${plural(n, "exercise", "exercises")}`,
    noRoutines:
      "A routine is a workout saved to start from, with its exercises and sets. You can make one under Training, or start empty.",
    empty: "Empty workout",
    timerOnly: "Timer only",
    openLine: (name: string) => `${name} is still open on this phone.`,
    resume: "Resume",
    finishAndStart: "Finish it and start another",
    neverOnline:
      "Open Training once with a connection, so this phone knows your routines and exercises.",
    tooManyWaiting:
      "20 workouts are waiting on this phone to be sent. A new one can start once some are sent.",
    seeWaiting: "See them",
    /** An empty workout's name: the part of the day it was started in (§42). */
    emptyName: {
      morning: "Morning workout",
      afternoon: "Afternoon workout",
      evening: "Evening workout",
    },
    failed: "The workout could not be kept on this phone. Try again.",
  },

  /** The Training card on Today (§40). */
  today: {
    title: "Training",
    place: "Training",
    fromPlan: "From your plan",
    start: "Start",
    startWorkout: "Start a workout",
    resume: "Resume",
    going: (time: string) => `In progress · ${time}`,
    row: (name: string, length: string, sets: number) =>
      `${name} · ${length} · ${sets} ${plural(sets, "set", "sets")}`,
    timedRow: (name: string, length: string, result: string) => `${name} · ${length} · ${result}`,
    add: "Add a workout",
    planned: "Planned",
    failed: "Training for this day did not load.",
  },

  /** History (§48). */
  history: {
    title: "History",
    add: "Add a workout",
    empty: "Workouts you finish will show here.",
    open: "In progress",
    line: (length: string, sets: number, volume: string) =>
      `${length} · ${sets} ${plural(sets, "set", "sets")} · ${volume}`,
    timedLine: (length: string, result: string) => `${length} · ${result}`,
    olderOffline: "Older workouts need a connection.",
    failed: "Your workouts did not load",
    failedBody: "Check the connection and try again.",
    removed: "Set removed.",
    exerciseRemoved: (name: string) => `${name} removed.`,
  },

  /** An exercise's records and history (§47, §48). */
  exerciseHistory: {
    records: "Records",
    none: "Records show here once you have logged this exercise twice. A first time is not a record.",
    kind: {
      heaviest: "Heaviest weight",
      one_rep: (formula: string) => `Best estimated max (${formula})`,
      workout_volume: "Most volume in one workout",
      reps: "Most reps in a set",
      workout_reps: "Most reps in one workout",
      most_added: "Most weight added",
      least_assistance: "Least assistance",
      longest_time: "Longest time",
      longest_distance: "Longest distance",
    },
    formula: { epley: "Epley", brzycki: "Brzycki" },
    estimateLine: "Estimates are given for sets of 1 to 12 reps.",
    reps: (n: number) => `${n} ${plural(n, "rep", "reps")}`,
    repsAtWeight: "Most reps at each weight",
    repsAtAdded: "Most reps at each weight added",
    weight: "Weight",
    added: "Added",
    mostReps: "Reps",
    day: "Day",
    history: "Your history",
    noHistory: "Workouts with this exercise will show here.",
    workoutLine: (day: string, name: string) => `${day} · ${name}`,
    /** A warm-up or a drop set in a past workout's line, marked as on the workout screen: "W 65 lb × 8". */
    markedSet: (mark: string, set: string) => `${mark} ${set}`,
    offline: "Records beyond what this phone holds need a connection.",
    failed: "Records did not load",
    failedBody: "Check the connection and try again.",
  },

  /** Workouts waiting to be sent (§53.3, §53.5). */
  waiting: {
    title: "Waiting to be sent",
    none: "Nothing is waiting. Every workout is on the server.",
    line: (day: string, sets: number) => `${day} · ${sets} ${plural(sets, "set", "sets")}`,
    send: "Send now",
    sending: "Sending…",
    offline: "There is no connection. They are sent by themselves when there is one.",
    discard: "Discard",
    discardOne: (name: string) => `Discard ${name}`,
    discardTitle: "Discard this workout?",
    discardBody: (sets: number) =>
      `This workout and its ${sets} ${plural(sets, "set", "sets")} are only on this phone. Discard them?`,
    discardYes: "Discard",
    keep: "Keep it",
    full: (n: number) =>
      `${n} workouts are waiting, the most a phone keeps. Nothing new can start until some are sent: they go with a connection, and once you are signed in.`,
    storage:
      "This phone may clear what a website keeps if the app is not opened for a long time. Open the app with a connection to send these.",
  },
} as const;
