/**
 * The mock harness's words for T3.10's workout screens: each screen's name
 * on the index and its states under Mock controls. Spread into `mock.ts`.
 */
export const workoutMockScreens = {
  trainingToday: {
    name: "Training on Today",
    detail:
      "The Training card: the plan's routine, a workout open, finished ones, waiting ones, other days. New in T3.10, for review.",
  },
  startWorkout: {
    name: "Start a workout",
    detail: "The start sheet: the plan's routine first, routines, empty, timer only. New in T3.10.",
  },
  workout: {
    name: "A workout",
    detail:
      "Logging: sets of each kind, the five recordings, a superset, records, menus, notes, caps. New in T3.10, for review.",
  },
  workoutRest: {
    name: "The rest timer",
    detail: "The band above the foot: running, at zero, over, after a locked phone. New in T3.10.",
  },
  workoutSuggestions: {
    name: "Suggestions",
    detail: "Every line a suggestion says, with its numbers. New in T3.10.",
  },
  workoutPlates: {
    name: "Warm-ups and plates",
    detail: "Warm-ups added and replaced; the plates for a weight, made or not. New in T3.10.",
  },
  workoutFinish: {
    name: "Finishing",
    detail: "Sets left, nothing done, the summary, records, updating the routine. New in T3.10.",
  },
  workoutSync: {
    name: "A workout with no connection",
    detail:
      "Kept on this phone, sending, not sent, sign in to send, changed or deleted elsewhere. New in T3.10.",
  },
  guide: {
    name: "Guide me",
    detail: "The workout one step at a time: a set, a rest, a timed set, a superset. New in T3.10.",
  },
  workoutHistory: {
    name: "Workout history",
    detail: "Workouts by day, a finished one, editing it, deleting it, adding one. New in T3.10.",
  },
  exerciseRecords: {
    name: "An exercise's records",
    detail:
      "Records of each kind and the member's history, as the exercise screen holds them. New in T3.10.",
  },
  waiting: {
    name: "Waiting to be sent",
    detail: "Workouts only on this phone, sending them, discarding one, signing out. New in T3.10.",
  },
} as const;

export const workoutMockScenes = {
  trainingToday: {
    never: ["Never trained", "No plan and nothing logged: Start a workout."],
    planned: ["Planned routine", "Today's routine from the plan, with Start."],
    open: ["Workout open", "Its name, the time gone and Resume; nothing else to start."],
    one: ["One finished", "Upper body, its length and sets; Start a workout stays under it."],
    two: ["Two finished", "Two workouts on the same day."],
    timed: ["A timed workout", "Intervals logged from Timers: its result in place of its sets."],
    beside: [
      "Planned beside finished",
      "Morning mobility done; the plan's Upper and lower is still offered.",
    ],
    kept: ["Kept on this phone", "A finished workout the server does not have yet."],
    sending: ["Sending", "The same row, being sent."],
    refused: ["Not sent", "Refused for a reason that will not pass, said on the row."],
    "past-with": ["Past day, a workout", "Yesterday's workout."],
    "past-without": ["Past day, nothing", "Add a workout. No word says the day was missed."],
    "future-with": ["Future, planned", "Tomorrow's routine by name; nothing to start."],
    "future-without": ["Future, nothing", "Tomorrow with no plan: the card has its header alone."],
    off: ["Turned off", "Show Training on Today is off and the day has nothing: no card."],
    "off-with-workout": [
      "Off, with a workout",
      "Turned off, but the day has a workout: what was logged is never hidden.",
    ],
    failed: [
      "Card failed",
      "The day's answer did not arrive: the card says so, with what the phone holds.",
    ],
    offline: ["Offline", "The band, and Start still works."],
    "no-food": [
      "Food off",
      "A member who does not track food: Training, Water and Check-in; no energy, meals or nutrients. Training is in the tab bar and Log says “Log”. New at T3.12.",
    ],
    "another-member": [
      "Another member",
      "Sam signed in on Alex's phone: nothing of Alex's waiting workouts shows.",
    ],
  },
  startWorkout: {
    planned: ["Plan's routine first", "Today's routine from the plan, then the others."],
    routines: ["Routines only", "No plan: the routines, the most recently used first."],
    none: ["No routines", "Empty workout, and a line on what a routine is for."],
    open: ["One already open", "Resume, or finish it and start another."],
    offline: ["Offline", "Starts from what the phone holds, as with a connection."],
    "never-online": [
      "Never opened online",
      "This phone has never opened Training with a connection: it says so.",
    ],
    "twenty-waiting": ["20 waiting", "Starting is refused, with the reason and a link to them."],
  },
  workout: {
    "from-routine": [
      "From a routine",
      "Every set planned, filled from the suggestion, in quiet ink.",
    ],
    "part-way": ["Part way", "Squat done, the first bench set done; the next set is marked."],
    empty: ["Empty workout", "No exercises yet: Add exercise."],
    kinds: ["Each kind of set", "Two warm-ups (W), work sets, and a drop set (D)."],
    recordings: [
      "Five recordings",
      "Weight and reps, reps, added weight, a timed set counting, distance and time.",
    ],
    weighted: [
      "Added and assisted",
      "+20 lb pull-ups and −30 lb assisted dips; no minus sign typed.",
    ],
    superset: ["Superset, mid-round", "Bench and pull-ups under A; the pull-up's set is next."],
    records: [
      "Records made",
      "A set marked for the heaviest weight, one for the estimate, one for reps at a weight, one for reps.",
    ],
    fifteen: ["15 reps", "Sets of 15 have no estimate, and the card says why once."],
    "no-last": [
      "Nothing last time",
      "A new exercise: Last time is empty and nothing is suggested.",
    ],
    missing: [
      "A field missing",
      "A tick tried with no reps: the field is marked and says what is needed.",
    ],
    effort: ["Effort on", "Effort on each set turned on: a number beside each done set."],
    menu: ["Workout menu", "Rename, Note, Guide me, the routine's timer, Discard workout."],
    "card-menu": [
      "Exercise menu",
      "Warm-ups, Plates, Rest, Note for today, Superset, Move, Replace, Remove.",
    ],
    "set-menu": ["Set menu", "Work, warm-up or drop, and Remove."],
    "superset-choose": ["Superset with…", "Choosing the exercises to do in turn."],
    rest: ["Rest length", "Changing an exercise's rest."],
    note: ["Note for today", "A note on this exercise in this workout."],
    removed: ["Set removed", "Taken away at once, with Undo for five seconds."],
    replaced: [
      "Replaced",
      "Bench's done sets stay on its card; the rest moved to the dumbbell press.",
    ],
    notes: ["Notes", "The member's note for the squat, today's note, and the workout's note."],
    retired: ["No longer in the library", "The rowing machine is kept by name, and still logs."],
    caps: [
      "At the caps",
      "40 exercises and 400 sets: Add exercise and Add set are turned off and say why.",
    ],
    "routine-timer": [
      "A routine's timer",
      "Intervals running above the exercises (T3.11's panel): sets are ticked as usual and no rest starts.",
    ],
    "still-going": ["Still going?", "Opened again 14 hours after its last change."],
    discard: ["Discard", "Asks first, and says how many done sets go with it."],
    offline: ["Offline", "Training's own offline band; nothing is turned off."],
  },
  workoutRest: {
    running: ["Running", "1:24 left of 2:00, after the first bench set."],
    added: ["Time added", "+30 s pressed: 1:54 left."],
    zero: ["At zero", "Rest over, the moment it ends."],
    over: ["Over by a minute", "Rest over, 1:02 ago, counting quietly."],
    "locked-before": ["Back before its end", "The phone was locked and opened with 0:40 left."],
    "locked-after": [
      "Back after its end",
      "The rest ended while the phone was locked: how long ago, and the line about a locked phone.",
    ],
    silent: ["Tone off", "Timers do not sound: the band shows it."],
    "turned-off": [
      "Turned off for good",
      "No rest starts by itself; Rest on a card's menu still starts one.",
    ],
  },
  workoutSuggestions: {
    all: [
      "Every wording",
      "Each case of §45 on its own exercise, in pounds, and one with no connection.",
    ],
    kilograms: ["In kilograms", "The same lines for a member lifting in kilograms."],
    "past-day": ["An earlier day", "A workout typed for an earlier day: nothing is suggested."],
  },
  workoutPlates: {
    "warm-ups-offered": ["Warm-ups offered", "The squat's menu, with Add warm-ups."],
    "warm-ups-added": ["Warm-ups added", "115 × 8, 160 × 5, 190 × 2 before 225."],
    "warm-ups-replaced": [
      "Warm-ups replaced",
      "The weight went up to 235: the warm-up done stays, the others are worked out again.",
    ],
    "warm-ups-merged": [
      "Two into one",
      "A 65 lb squat: half and 70% both round to the bar, so they are one set.",
    ],
    "warm-ups-bodyweight": ["Not on bodyweight", "Push-ups: the menu has no Add warm-ups."],
    exact: ["Made exactly", "225 lb: 45 lb bar, each side 45, 45."],
    under: ["Cannot make it, under", "182 lb: you can make 180 lb, 2 lb under, with Use 180 lb."],
    over: ["Cannot make it, over", "183 lb: you can make 185 lb, 2 lb over."],
    lighter: ["Lighter than the bar", "35 lb: the bar alone."],
    "other-bar": ["Another bar", "A 35 lb bar chosen for this set."],
    "not-set-up": [
      "Not set up",
      "No bar or plates set up yet: the usual set, and a line saying so.",
    ],
    "plate-unit": [
      "Plates in kilograms",
      "Lifting in pounds with kilogram plates: plates in kg, the total in both.",
    ],
  },
  workoutFinish: {
    "sets-left": ["Sets left", "Finish with 3 sets not done."],
    nothing: ["Nothing done", "Finish with nothing logged: discard?"],
    summary: ["Summary", "Length, sets, volume, a note; bodyweight sets noted."],
    "summary-records": ["With records", "Three records, by exercise, the volume one included."],
    "update-routine": [
      "Update the routine",
      "The workout differs from its routine: what would change.",
    ],
    "update-offline": ["Update, offline", "Needs a connection: offered again next time."],
  },
  workoutSync: {
    "kept-open": [
      "Kept, mid-workout",
      "No connection while logging: the quiet line under the name.",
    ],
    "kept-finished": ["Kept, finished", "A finished workout still on this phone."],
    sending: ["Sending", "Sending…"],
    retrying: [
      "Not sent yet",
      "The server did not answer: the same line as no connection, and it is tried again by itself.",
    ],
    "sign-in": ["Sign in to send", "The session ended: the band's Sign in again, and the line."],
    "refused-big": ["Refused: too big", "More exercises or sets than a workout can hold."],
    "refused-day": [
      "Refused: the day",
      "A day the server will not take: the phone's date is wrong.",
    ],
    changed: ["Changed elsewhere", "Sets changed on another device: the notice, once."],
    deleted: ["Deleted elsewhere", "Put it back, or let it go."],
  },
  guide: {
    picture: [
      "A set, with a picture",
      "The squat: a picture, its first instruction, the set large, Done.",
    ],
    diagram: ["The diagram", "An exercise with no picture: the muscle diagram in its place."],
    "warm-up": ["A warm-up", "A warm-up set, which moves on with no rest."],
    instructions: ["Instructions opened", "More pressed: every instruction shows."],
    changed: ["Changed in place", "The reps changed to 6 before Done."],
    rest: ["Resting", "The countdown, +30 s, Skip, and what comes next."],
    timed: ["A timed set", "The plank: Start."],
    counting: ["Counting", "The plank counting down; it ticks itself at zero."],
    superset: ["A superset", "Bench, then pull-ups, in turn: where it is in the round."],
    "last-done": ["The last set done", "Every set is done: Finish, or back to the list."],
    "found-again": ["Found again", "Left and opened again: the first set not done."],
    offline: ["Offline", "A picture never opened: the diagram, and the band."],
  },
  workoutHistory: {
    full: ["The list", "Workouts by day, the newest first; a timed one shows its result."],
    one: ["One workout", "A single workout."],
    empty: ["Empty", "Workouts you finish will show here."],
    waiting: ["A waiting one", "A workout kept on this phone, with its line."],
    loading: ["Older loading", "Scrolled past seven days: the next month loading."],
    "older-offline": ["Older, offline", "Older workouts need a connection."],
    finished: [
      "A finished workout",
      "Read as a record: its sets, records, note, length and volume.",
    ],
    "finished-offline": ["Finished, offline", "Save as a routine needs a connection."],
    edit: [
      "Editing",
      "The same screen to change it: start time and length, no timer, no suggestions.",
    ],
    "set-removed": ["Set removed", "A set removed while editing, with Undo."],
    delete: ["Delete", "Asks first: the workout and its sets."],
    add: ["Add a workout", "For an earlier day: the day, a start time, a length, sets typed in."],
  },
  exerciseRecords: {
    weight: ["Weight and reps", "Heaviest, best estimate, volume, reps at each weight, history."],
    brzycki: ["Brzycki's formula", "The same, with the estimate by Brzycki's formula."],
    reps: ["Reps", "Most reps in a set and in one workout."],
    added: ["Weight added", "Most added, reps at each weight added and with none."],
    assisted: ["Assisted", "Least assistance, while nothing has been done unassisted."],
    time: ["Time", "The longest."],
    distance: ["Distance and time", "The longest distance and the longest time."],
    none: ["No records", "Logged once: a first time is not a record."],
    loading: ["Loading", "While the records arrive."],
    offline: ["Offline", "Records beyond what the phone holds need a connection."],
    error: ["Error", "The records did not load."],
  },
  waiting: {
    one: ["One waiting", "A finished workout kept on this phone."],
    several: ["Several", "Three, each with its line: kept, sign in, refused."],
    sending: ["Sending", "Send now pressed."],
    twenty: ["20 waiting", "The most a phone keeps: nothing new can start, and why."],
    discard: ["Discarding", "Asks first and says exactly what goes."],
    storage: ["Storage line", "Where the phone will not promise to keep its storage: said once."],
    offline: ["Offline", "Send now waits for a connection."],
    none: ["Nothing waiting", "Every workout is on the server."],
    "sign-out": ["Signing out", "Two workouts only on this phone: they stay, and are sent after."],
  },
} as const;

/** Words only the harness shows: the stand-ins and the fixed moments it draws. */
export const workoutMockNotes = {
  timerName: "Intervals",
  lastChange: "at 22:10 yesterday",
  picture: (name: string) => `Picture of ${name} (a stand-in)`,
  pictureNote: "A licensed picture goes here",
  recordsSlot:
    "This part sits on the exercise screen, between Your settings and its actions; see it there at /mock/training/exercise.",
} as const;
