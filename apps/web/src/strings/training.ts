import type {
  ContentLicense,
  Equipment,
  ExerciseCategory,
  ExerciseLevel,
  ExerciseSource,
  Muscle,
  SetKind,
  SetRecords,
} from "@fitnessflare/schema";

/** A list in words: "chest, shoulders and triceps". */
const listOf = (items: string[]) =>
  items.length <= 1
    ? (items[0] ?? "")
    : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;

const plural = (count: number, one: string, many: string) =>
  `${count.toLocaleString("en-US")} ${count === 1 ? one : many}`;

/**
 * The words of Training's first half that are not a workout (T3.9, feature
 * spec §39, §41, §49, §50 and §55): the Training place, the exercise
 * library, an exercise, the member's own exercises, routines, plans, the
 * Exercise library and Credits under More, and the band for a workout in
 * progress. Numbers arrive formatted, each with its unit's symbol.
 */
export const trainingStrings = {
  /** The names of the shared package's lists. */
  muscles: {
    abdominals: "abdominals",
    abductors: "abductors",
    adductors: "adductors",
    biceps: "biceps",
    calves: "calves",
    chest: "chest",
    forearms: "forearms",
    glutes: "glutes",
    hamstrings: "hamstrings",
    lats: "lats",
    lower_back: "lower back",
    middle_back: "middle back",
    neck: "neck",
    quadriceps: "quadriceps",
    shoulders: "shoulders",
    traps: "traps",
    triceps: "triceps",
  } satisfies Record<Muscle, string>,
  /** The same, starting a line or a row. */
  musclesTitle: {
    abdominals: "Abdominals",
    abductors: "Abductors",
    adductors: "Adductors",
    biceps: "Biceps",
    calves: "Calves",
    chest: "Chest",
    forearms: "Forearms",
    glutes: "Glutes",
    hamstrings: "Hamstrings",
    lats: "Lats",
    lower_back: "Lower back",
    middle_back: "Middle back",
    neck: "Neck",
    quadriceps: "Quadriceps",
    shoulders: "Shoulders",
    traps: "Traps",
    triceps: "Triceps",
  } satisfies Record<Muscle, string>,
  equipment: {
    barbell: "Barbell",
    dumbbell: "Dumbbell",
    kettlebell: "Kettlebell",
    machine: "Machine",
    cable: "Cable",
    bands: "Bands",
    ez_bar: "EZ bar",
    medicine_ball: "Medicine ball",
    exercise_ball: "Exercise ball",
    foam_roller: "Foam roller",
    bodyweight: "Body only",
    other: "Other",
  } satisfies Record<Equipment, string>,
  categories: {
    strength: "Strength",
    powerlifting: "Powerlifting",
    olympic: "Olympic lifting",
    strongman: "Strongman",
    plyometrics: "Plyometrics",
    cardio: "Cardio",
    stretching: "Stretching",
  } satisfies Record<ExerciseCategory, string>,
  levels: {
    beginner: "Beginner",
    intermediate: "Intermediate",
    advanced: "Advanced",
  } satisfies Record<ExerciseLevel, string>,
  records: {
    weight_reps: "Weight and reps",
    reps: "Reps",
    weighted_reps: "Reps, with weight added or taken off",
    time: "Time",
    distance_time: "Distance and time",
  } satisfies Record<SetRecords, string>,
  setKinds: {
    warmup: "Warm-up",
    work: "Work",
    drop: "Drop",
  } satisfies Record<SetKind, string>,
  sourceNames: {
    wger: "wger",
    free_exercise_db: "Free Exercise DB",
  } satisfies Record<ExerciseSource, string>,
  licenses: {
    unlicense: "the Unlicense",
    cc0: "CC0 1.0",
    "cc-by-4.0": "CC BY 4.0",
    "cc-by-sa-3.0": "CC BY-SA 3.0",
    "cc-by-sa-4.0": "CC BY-SA 4.0",
  } satisfies Record<ContentLicense, string>,
  marks: { yours: "Yours", household: "Household", private: "Private" },
  units: { lb: "lb", kg: "kg" },
  starred: "Starred",
  /** Two facts on one line. */
  pair: (first: string, second: string) => `${first} · ${second}`,
  listOf,

  /** The band on every screen while a workout is open on this phone (§39). */
  band: {
    inProgress: (minutes: string) => `Workout in progress · ${minutes}`,
    resume: "Resume",
  },
  minutes: (count: number) =>
    count < 60
      ? `${count} min`
      : `${Math.floor(count / 60)} h${count % 60 === 0 ? "" : ` ${count % 60} min`}`,

  /** The Training place (§39). */
  place: {
    title: "Training",
    start: "Start a workout",
    resume: "Resume",
    open: (name: string, minutes: string) => `${name} is open · ${minutes}`,
    waiting: (count: number) =>
      `${plural(count, "workout", "workouts")} kept on this phone, waiting to be sent`,
    rows: {
      routines: "Routines",
      plan: "Plan",
      history: "History",
      exercises: "Exercises",
      timers: "Timers",
      settings: "Training settings",
    },
    planToday: (routine: string) => `Today on your plan: ${routine}`,
    back: "Training",
    /**
     * A part of Training whose screens are drawn and approved but not yet on
     * real data (T3.13): workouts, history, timers and the waiting list come
     * with T3.14 and T3.15.
     */
    notYet: {
      title: "Not connected yet",
      body: "Logging workouts, history and timers are being connected next. Your exercises, routines and plan are saved.",
    },
  },

  /** Log's row above the search field (§39). */
  log: {
    workout: "Workout",
    workoutHint: "Start one empty, from a routine, or from your plan",
    resume: "Resume workout",
    foods: "Foods",
    foodsHint: "Your foods and meals, and the household's",
    /** Log for a member who does not track food (T3.12, §39). */
    foodOff: {
      title: "Food tracking is off",
      body: "Meals, energy and nutrients are hidden. Nothing you logged before is gone.",
      turnOn: "Turn on in Food and training",
    },
  },

  /** More's new rows (§39, §55). */
  more: {
    training: "Training",
    foods: "Foods",
    credits: "Credits",
    exerciseLibrary: "Exercise library",
    about: "About",
  },

  library: {
    title: "Exercises",
    search: "Search exercises",
    newExercise: "New exercise",
    filters: {
      muscle: "Muscle",
      equipment: "Equipment",
      whose: "Whose",
      anyMuscle: "Any muscle",
      anyEquipment: "Any equipment",
      clear: "Show all",
      done: "Done",
    },
    whose: {
      all: "All",
      starred: "Starred",
      yours: "Yours",
      household: "Household",
    },
    nothingFound: (query: string) => `Nothing found for “${query}”.`,
    newNamed: (name: string) => `New exercise called “${name}”`,
    filtered: "No exercise here with these filters.",
    notSetUp:
      "The exercise library has not been set up yet. The owner or an admin does that under More.",
    noOwn: "You have no exercises of your own yet, and nobody in the household has shared one.",
    count: (count: number) => plural(count, "exercise", "exercises"),
    loadFailed: {
      title: "The exercises did not load",
      body: "The library did not arrive. Check the connection and try again.",
    },
    offline: "Searching works with no connection. Making an exercise needs one.",
    /** The library opened to choose from (§41.1). */
    chooser: {
      title: "Add exercises",
      recent: "Used lately",
      all: "All exercises",
      add: (count: number) =>
        count === 0 ? "Add" : `Add ${plural(count, "exercise", "exercises")}`,
      ticked: (name: string) => `${name}, chosen`,
    },
  },

  exercise: {
    back: "Exercises",
    star: "Star",
    unstar: "Starred",
    retired: "This exercise is no longer in the library.",
    pictures: "Pictures",
    picture: (index: number, count: number) => `Picture ${index} of ${count}`,
    previous: "Previous picture",
    next: "Next picture",
    diagram: "Muscles it works",
    diagramFront: "Front",
    diagramBack: "Back",
    works: (primary: string[], secondary: string[]) =>
      primary.length === 0
        ? "No muscle is named for this exercise."
        : secondary.length === 0
          ? `Works: ${listOf(primary)}.`
          : `Works: ${listOf(primary)}. Also: ${listOf(secondary)}.`,
    key: { primary: "Mainly works", secondary: "Also works" },
    instructions: "Instructions",
    noInstructions: "No instructions were given for this exercise.",
    needsConnection: "Instructions need a connection.",
    details: "Details",
    detail: {
      equipment: "Equipment",
      category: "Category",
      records: "A set records",
      level: "Level, as its source gives it",
    },
    from: "Where it came from",
    credit: (source: string, author: string | null, license: string) =>
      author ? `From ${source}, by ${author}, ${license}` : `From ${source}, ${license}`,
    pictureCredit: (author: string | null, license: string) =>
      author ? `Picture by ${author}, ${license}` : `Picture, ${license}`,
    atSource: "See it at its source",
    licenseLink: "The license",
    ownHint: {
      yours: "The household sees this. Only you can change it.",
      private: "Private: only you see this.",
      household: "Made by someone in the household. Only its maker can change it.",
    },
    catalogHint: "From the exercise library. Nobody changes it in the app.",
    actions: {
      edit: "Edit",
      delete: "Delete",
      copy: "Make my own copy",
      copyHint:
        "A copy is yours to change. It takes the name, the lists and what a set records; the instructions and pictures stay their author's.",
    },
    deleteSheet: {
      title: (name: string) => `Delete “${name}”?`,
      body: "Your workouts keep what you logged. It leaves the library.",
      confirm: "Delete exercise",
      cancel: "Keep it",
    },
    history: "Your history",
    loadFailed: {
      title: "This exercise did not load",
      body: "Check the connection and try again.",
    },
    gone: {
      title: "This exercise is not in the library",
      body: "It may have been deleted, or made private by its maker.",
    },
  },

  /** The member's own settings for an exercise (§41.3). */
  settings: {
    title: "Your settings",
    hint: "Yours alone, for this exercise. Each saves as you change it.",
    records: "What a set records",
    recordsOwn: (records: string) => `${records} (its own)`,
    recordsHint: "Your workouts record this from now on. Past ones keep what they recorded.",
    rest: "Usual rest",
    restUsual: (time: string) => `Your usual rest: ${time}`,
    step: (unit: string) => `Weight step (${unit})`,
    stepHint: (step: string) => `What a suggestion adds. Left empty: ${step}.`,
    note: "Note",
    noteHint: "Shown under its name in a workout, such as “Seat at 4”.",
    saving: "Saving…",
    saved: "Saved",
    failed: "That did not save. Check the connection and try again.",
    offline: "Changing these needs a connection.",
  },

  /** A member's own exercise, new or changed (§41.4). */
  editor: {
    newTitle: "New exercise",
    editTitle: "Edit exercise",
    name: "Name",
    nameTaken: "The library has an exercise called this. You can still save it.",
    nameMissing: "Give it a name.",
    records: "What a set records",
    equipment: "Equipment",
    category: "Category",
    primary: "Mainly works",
    secondary: "Also works",
    musclesHint: "Choose any number, or none.",
    instructions: "Instructions",
    instructionsHint: "Plain text. A picture cannot be added yet, so the muscle diagram is shown.",
    private: "Private",
    privateOn: "Only you see it.",
    privateOff: "The household sees it. Only you can change it.",
    householdEdit:
      "This is the household's: changing its name or details changes them for everyone from now on. Workouts already logged keep the name they had.",
    save: "Save",
    saving: "Saving…",
    failed: "That did not save. Check the connection and try again.",
    conflict:
      "This exercise was changed on another device. What it holds now is shown; make your change again.",
    atCap: (count: string) =>
      `You have ${count} exercises of your own, the most there can be. Delete one to make another.`,
    offline: "Saving needs a connection.",
    cancel: "Cancel",
  },

  routines: {
    title: "Routines",
    newRoutine: "New routine",
    empty:
      "A routine is a workout saved to start from: its exercises and the sets you plan for each. Make one, and start it from here, from Today or from your plan.",
    row: (exercises: number, lastUsed: string | null) =>
      lastUsed
        ? `${plural(exercises, "exercise", "exercises")} · last used ${lastUsed}`
        : `${plural(exercises, "exercise", "exercises")} · not used yet`,
    timerRow: (timer: string) => `A timer · ${timer}`,
    atCap: "You have 100 routines, the most there can be. Delete one to make another.",
    offline: "Routines can be read and started with no connection, not made or changed.",
    loadFailed: {
      title: "Your routines did not load",
      body: "Check the connection and try again.",
    },
  },

  routine: {
    loadFailed: {
      title: "This routine did not load",
      body: "Check the connection and try again.",
    },
    gone: {
      title: "This routine is not there",
      body: "It may have been deleted on another device.",
    },
    back: "Routines",
    start: "Start",
    edit: "Edit",
    duplicate: "Duplicate",
    /** The name a duplicated routine is given, to change in its editor. */
    copyName: (name: string) => `${name} (copy)`,
    duplicateFailed: "That did not make a copy. Check the connection and try again.",
    deleteFailed: "That did not delete. Check the connection and try again.",
    delete: "Delete",
    note: "Note",
    superset: (letter: string) => `Superset ${letter}`,
    sets: (count: number) => plural(count, "set", "sets"),
    /** A planned set in a line: "Work · 5 reps · 135 lb to start". */
    set: {
      reps: (count: number) => plural(count, "rep", "reps"),
      startingAt: (weight: string) => `${weight} to start`,
      added: (weight: string) => `${weight} added to start`,
      assisted: (weight: string) => `${weight} taken off to start`,
    },
    rules: {
      none: "No suggestion",
      add_when_done: "Add weight when every set is done",
      reps_then_weight: "Add reps, then weight",
    },
    ruleLine: {
      none: "Each set starts from what you did last time.",
      add_when_done: (step: string) =>
        `When every work set reaches its reps, the next workout adds ${step}.`,
      reps_then_weight: (min: number, max: number, step: string) =>
        `Work from ${min} to ${max} reps. When every work set reaches ${max}, add ${step} and start again at ${min}.`,
    },
    timer: "Timer",
    deleteSheet: {
      title: (name: string) => `Delete “${name}”?`,
      body: "Workouts you did from it stay in your history.",
      onPlan: (days: string) => `It is on your plan on ${days}, and will leave it.`,
      confirm: "Delete routine",
      cancel: "Keep it",
    },
    offline: "Starting works with no connection. Changing a routine needs one.",
  },

  routineEditor: {
    newTitle: "New routine",
    editTitle: "Edit routine",
    name: "Name",
    nameMissing: "Give it a name.",
    note: "Note",
    exercises: "Exercises",
    addExercise: "Add exercise",
    noExercises: "Add the exercises this routine holds.",
    sets: "Planned sets",
    setKind: "Kind",
    reps: "Reps",
    time: "Time",
    timeHint: "Minutes and seconds, such as 1:30",
    distance: (unit: string) => `Distance (${unit})`,
    startingWeight: (unit: string) => `Start (${unit})`,
    addedWeight: (unit: string) => `Added (${unit})`,
    startingHint:
      "Start: a work set's weight until you have logged this exercise once. Leave it empty to choose in the workout.",
    addedHint:
      "Added: weight added to a work set until you have logged this exercise once, or taken off with a minus, such as -15.",
    addSet: "Add a set",
    removeSet: (n: number) => `Remove set ${n}`,
    setNumber: (n: number) => `Set ${n}`,
    rule: "Suggestion",
    ruleHint: "How the next workout's sets are suggested. You can always change them.",
    range: { from: "From reps", to: "To reps", problem: "The bottom must be under the top." },
    superset: "Superset with…",
    supersetNone: "Not in a superset",
    supersetWith: (letter: string, names: string) => `${letter}: with ${names}`,
    supersetNew: (letter: string) => `${letter}: a new superset`,
    moveUp: (name: string) => `Move ${name} up`,
    moveDown: (name: string) => `Move ${name} down`,
    remove: (name: string) => `Remove ${name}`,
    replace: "Replace",
    timer: "Timer",
    timerNone: "No timer",
    timerHint: "A timer to run this routine with.",
    atExerciseCap: "A routine holds at most 30 exercises.",
    atSetCap: "An exercise holds at most 20 planned sets.",
    save: "Save",
    saving: "Saving…",
    failed: "That did not save. Check the connection and try again.",
    conflict:
      "This routine was changed on another device. What it holds now is shown; make your change again.",
    offline: "Saving needs a connection.",
  },

  plan: {
    title: "Plan",
    makePlan: "Make a plan",
    empty:
      "A plan puts your routines on days of the week. Today then offers the day's routine. Nothing is carried over when a day goes by.",
    weekOf: (week: number, weeks: number) => `Week ${week} of ${weeks}`,
    week: (week: number) => `Week ${week}`,
    nothing: "Nothing",
    today: "Today",
    startsOn: (day: string) => `Starts on ${day}`,
    began: (day: string) => `Since ${day}`,
    endsOn: (day: string) => `Ends on ${day}`,
    routineDeleted: "A routine on this plan was deleted. Its days now have nothing.",
    edit: "Change the plan",
    stop: "Stop this plan",
    stopSheet: {
      title: "Stop this plan?",
      body: "It ends yesterday. Nothing you logged changes, and Today stops offering its routines.",
      confirm: "Stop the plan",
      cancel: "Keep it",
    },
    offline: "Your plan works with no connection. Changing it needs one.",
    loadFailed: { title: "Your plan did not load", body: "Check the connection and try again." },
    stopFailed: "That did not stop the plan. Check the connection and try again.",
  },

  planEditor: {
    newTitle: "New plan",
    editTitle: "Change the plan",
    name: "Name",
    nameMissing: "Give it a name.",
    weeks: "Weeks in its cycle",
    weeksHint: "After the last week the cycle begins again.",
    weekCount: (n: number) => plural(n, "week", "weeks"),
    copyWeek: "Copy week 1 to every week",
    nothing: "Nothing",
    startsOn: "Starts on",
    startsHint: "Today or later. Weeks are counted from this day, seven days at a time.",
    endsOn: "Ends on",
    endsHint: "Leave it empty to keep it going.",
    changeHint:
      "Saving makes this the plan from today. The days before keep nothing and need nothing.",
    noRoutines: "You have no routines to put on a plan yet.",
    save: "Save",
    saving: "Saving…",
    failed: "That did not save. Check the connection and try again.",
    conflict:
      "Your plan was changed on another device. What it holds now is shown; make your change again.",
    offline: "Saving needs a connection.",
  },

  /** Exercise library, under More, for the owner and admins (§55.1). */
  sources: {
    loadFailed: {
      title: "The exercise library's sources did not load",
      body: "Check the connection and try again.",
    },
    startFailed: "That did not start. Check the connection and try again.",
    title: "Exercise library",
    back: "More",
    intro:
      "The exercises every member can find in Training, brought into this install from the sources below. Bringing them in changes nothing any member has logged.",
    gives: { words: "Exercises in words", wordsAndPictures: "Exercises in words and pictures" },
    license: (license: string) => `Under ${license}`,
    licenseLink: "Read its license",
    never: "Not brought in yet",
    last: (day: string, exercises: number, pictures: number) =>
      pictures === 0
        ? `Brought in ${day}: ${plural(exercises, "exercise", "exercises")}`
        : `Brought in ${day}: ${plural(exercises, "exercise", "exercises")}, ${plural(pictures, "picture", "pictures")}`,
    bringIn: "Bring in the library",
    update: "Update",
    confirm: {
      title: "Bring in the library?",
      updateTitle: "Update the library?",
      body: "Exercises and their licensed pictures are fetched from the sources named here into this install. It takes some minutes, and you can leave this screen while it works. Nothing any member has logged changes.",
      go: "Bring it in",
      goUpdate: "Update it",
      cancel: "Not now",
    },
    working: {
      title: "Bringing in the library",
      reading: (done: string, total: string) => `Reading exercises: ${done} of ${total}`,
      pictures: (done: string, total: string) => `Fetching pictures: ${done} of ${total}`,
      leave: "You can leave this screen. It carries on.",
    },
    result: {
      title: "Brought in",
      added: (n: number) => `${plural(n, "exercise", "exercises")} added`,
      updated: (n: number) => `${plural(n, "exercise", "exercises")} updated`,
      retired: (n: number) =>
        `${plural(n, "exercise", "exercises")} no longer at their source, taken out of the library. Workouts and routines that hold them keep them.`,
      pictures: (n: number) => `${plural(n, "picture", "pictures")} added`,
      leftOut: "Left out",
      leftOutHint: "Nothing left out is an error.",
      license: (n: number) =>
        `${plural(n, "exercise or picture", "exercises or pictures")} under a license this app does not take`,
      notImage: (n: number) =>
        plural(n, "picture that was not an image", "pictures that were not images"),
    },
    failed: {
      title: "Bringing in the library stopped",
      body: (stage: string, kept: string) => `It stopped while ${stage}. ${kept}`,
      stage: { reading: "reading exercises", pictures: "fetching pictures" },
      kept: (n: number) =>
        `The ${plural(n, "exercise", "exercises")} already brought in are kept. Try again goes on from where it stopped.`,
    },
    noLongerAdmin:
      "This was stopped because the person who started it is no longer an admin. The owner or an admin can start it again.",
    offline: "Bringing in the library needs a connection.",
  },

  /** Credits, under More, for every member (§55.2). */
  credits: {
    title: "Credits",
    back: "More",
    intro:
      "The exercise library is brought in from these sources. Each exercise and each picture names its own author and license on its own screen.",
    gave: (exercises: number, pictures: number) =>
      pictures === 0
        ? `Gave ${plural(exercises, "exercise", "exercises")}`
        : `Gave ${plural(exercises, "exercise", "exercises")} and ${plural(pictures, "picture", "pictures")}`,
    license: (license: string) => `Under ${license}`,
    licenseLink: "Read its license",
    sourceLink: (source: string) => `Visit ${source}`,
    none: "No exercise library has been brought in yet, so nothing is credited here.",
    else: "Also in the app",
    icons: "Icons from Lucide, under the ISC license.",
  },
} as const;
