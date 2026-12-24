import type { ActivityFileProblem, DayPart, Sport } from "@fitnessflare/schema";

/*
 * The words of activities (feature spec §62 to §68): the add sheet and its
 * files, review, an activity, a typed one, the track, heart-rate zones,
 * shoes, and Map under More. Every sentence is whole here; a screen never
 * assembles one from fragments.
 */

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
const count = (n: number) => n.toLocaleString("en-US");

const SPORT_NAMES: Record<Sport, string> = {
  run: "Run",
  walk: "Walk",
  hike: "Hike",
  ride: "Ride",
  swim: "Swim",
  other: "Other",
};

/** A sport as a lower-case noun, inside a sentence: "Delete this run?" */
const SPORT_NOUNS: Record<Sport, string> = {
  run: "run",
  walk: "walk",
  hike: "hike",
  ride: "ride",
  swim: "swim",
  other: "activity",
};

const DAY_PARTS: Record<DayPart, string> = {
  morning: "Morning",
  afternoon: "Afternoon",
  evening: "Evening",
  night: "Night",
};

const FILE_PROBLEMS: Record<ActivityFileProblem | "server", string> = {
  no_activity: "This file has no activity this app can read.",
  route_only: "This file is a planned route, not a recorded activity. It has no times.",
  not_recorded: "This FIT file is not a recorded activity.",
  in_future: "This file says it starts in the future. Check the clock of the device that made it.",
  damaged: "This file is damaged and could not be read.",
  server: "This file could not be read just now. Nothing was saved.",
};

export const activityStrings = {
  sports: SPORT_NAMES,
  sportNoun: (sport: Sport) => SPORT_NOUNS[sport],
  /** The name an activity gets when it has none of its own (Default): "Morning run". */
  defaultName: (part: DayPart, sport: Sport) =>
    sport === "other" ? `${DAY_PARTS[part]} activity` : `${DAY_PARTS[part]} ${SPORT_NOUNS[sport]}`,

  /** Pace and speed, in the member's unit (§60.3). */
  pace: {
    mi: (clock: string) => `${clock} /mi`,
    km: (clock: string) => `${clock} /km`,
    "100yd": (clock: string) => `${clock} /100 yd`,
    "100m": (clock: string) => `${clock} /100 m`,
  },
  speed: { mph: (value: string) => `${value} mph`, "km/h": (value: string) => `${value} km/h` },
  distance: (value: string, unit: "mi" | "km") => `${value} ${unit}`,
  climb: (value: string, unit: "ft" | "m") => `${value} ${unit}`,
  beats: (value: number) => `${value} bpm`,
  beatsRange: (from: number, to: number | null) =>
    to === null ? `${from} bpm and up` : `${from} to ${to} bpm`,
  cadence: (value: number, sport: Sport) =>
    sport === "ride" ? `${value} rpm` : `${value} steps a minute`,
  power: (value: number) => `${value} W`,

  /** A row on Today's Training card and in History (§62). */
  row: (name: string, distance: string | null, time: string) =>
    distance === null ? `${name} · ${time}` : `${name} · ${distance} · ${time}`,
  historyLine: (distance: string | null, time: string, pace: string | null) =>
    [distance, time, pace].filter((part) => part !== null).join(" · "),

  /** Log's row (§61). */
  log: {
    activity: "Activity",
    activityHint: "From a watch's file, or typed",
  },

  today: {
    addActivity: "Add activity",
    addWorkout: "Add a workout",
    toReview: (n: number) => `${count(n)} ${plural(n, "activity", "activities")} to review`,
    reading: "Reading a file…",
    session: (program: string, week: number, session: number) =>
      `${program} · Week ${week}, session ${session}`,
    sessionLength: (minutes: number) => `About ${minutes} min`,
    sessionDone: "Done",
    sessionDoneBy: (activity: string) => `Done with ${activity}`,
    needsConnection: "Adding an activity needs a connection.",
  },

  history: {
    filter: "Show",
    filters: { all: "All", workouts: "Workouts", activities: "Activities" },
    toReview: "To review",
    expired: "A file you did not review was removed.",
    emptyActivities: "No activities yet. Add one from a file or type one.",
  },

  /** The add sheet (§63.1, §63.2). */
  add: {
    title: "Add an activity",
    fromFile: "From a file",
    fromFileHint: "A watch or a recording app can save or share an activity as a FIT or GPX file.",
    typeOne: "Type one",
    typeOneHint: "A time, and a distance if you have one.",
    chooseLabel: "Choose FIT or GPX files",
    files: "Files",
    sending: (percent: number) => `Sending… ${percent}%`,
    reading: "Reading…",
    ready: "Ready to review",
    review: "Review",
    reviewAll: (n: number) => `Review ${count(n)} ${plural(n, "activity", "activities")}`,
    leave: "You can leave this screen. Files keep being read, and wait under To review.",
    duplicate: "You already have this activity.",
    duplicateOpen: "Open it",
    failed: (reason: ActivityFileProblem | "server") => FILE_PROBLEMS[reason],
    remove: "Remove",
    refused: {
      type: "This is not a FIT or GPX file.",
      empty: "This file is empty.",
      big: "Files up to 4 MB can be read. That is more than a day of recording.",
      room: (left: number) =>
        left === 0
          ? "Ten files are waiting for review. Save or remove one to add more."
          : `Only ${count(left)} more ${plural(left, "file", "files")} can wait for review. Save or remove one to add more.`,
    },
    full: "Ten files are waiting for review. Save or remove one to add another.",
    needsConnection: "Adding an activity needs a connection.",
  },

  /** Review (§63.3). */
  review: {
    title: "Review",
    position: (index: number, total: number) => `${index} of ${total}`,
    saveAll: "Save all",
    noTrack: "No track in this file.",
    fromFile: "What the file says",
    distance: "Distance",
    time: "Time",
    elapsed: "Elapsed time",
    climb: "Climb",
    avgHr: "Average heart rate",
    maxHr: "Highest heart rate",
    energy: "Energy",
    energyDevice: (amount: string) => `${amount}, from your device`,
    leftOut: (n: number) =>
      `${count(n)} ${plural(n, "point was", "points were")} left out because their place, time or heart rate could not be right.`,
    thinned: (keep: number) =>
      keep === 2
        ? "This is a long recording. One point in two was kept."
        : keep === 3
          ? "This is a long recording. One point in three was kept."
          : `This is a long recording. One point in ${count(keep)} was kept.`,
    several:
      "This file held several activities in one recording. It is read as one, by the sport of its longest part.",
    change: "What you can change",
    name: "Name",
    sport: "Sport",
    sportUnknown: "The file does not say which sport this was.",
    day: "Day",
    start: "Start time",
    shoes: "Shoes",
    noShoes: "None",
    noPairs: "No shoes set up. Add a pair under Training > Shoes.",
    note: "Note",
    session: (label: string) => `This was ${label}`,
    sessionHint: "Ticked when the activity is on or after the day the session falls on.",
    save: "Save",
    saving: "Saving…",
    saveNext: "Save and review the next",
    remove: "Remove",
    removeTitle: "Remove this file?",
    removeBody: "Nothing from it is saved, and the file is deleted.",
    removeConfirm: "Remove the file",
    keep: "Keep reviewing",
    failed: "This did not save. Check the connection and try again.",
    needsConnection: "Saving needs a connection.",
    expired: "This review was left for seven days, so its file was removed.",
  },

  /** An activity (§64). */
  activity: {
    numbers: "Distance, time and pace",
    distance: "Distance",
    time: "Time",
    pace: "Pace",
    speed: "Speed",
    details: "Details",
    elapsed: "Elapsed time",
    climb: "Climb",
    descent: "Descent",
    avgHr: "Average heart rate",
    maxHr: "Highest heart rate",
    cadence: "Average cadence",
    power: "Average power",
    energy: "Energy",
    energySource: {
      device: "From your device",
      estimate: "Estimated",
      typed: "You typed this",
    },
    energyLine: (amount: string, source: string) => `${amount} · ${source}`,
    heartRate: "Heart rate",
    heartRateSummary: (avg: number, max: number) =>
      `Heart rate over the activity: an average of ${avg} and a highest of ${max} beats a minute.`,
    zones: "Time in zones",
    zone: (n: number) => `Zone ${n}`,
    below: "Below zone 1",
    zoneShare: (time: string, percent: number) => `${time} · ${percent}%`,
    zonesFrom: (day: string) => `Your zones on ${day}, when this was added.`,
    zonesAgain: "Work out again with today's zones",
    zonesWorking: "Working out the time in zones again…",
    zonesNotSetUp: "Set up your heart-rate zones to see where the time went.",
    zonesSetUp: "Set up zones",
    zonesOffer: "Your zones are set up now. This activity was added before them.",
    splits: "Splits",
    splitsCaption: (unit: "mi" | "km") =>
      unit === "mi" ? "Splits, a row a mile" : "Splits, a row a kilometre",
    splitColumns: { split: "Split", time: "Time", climb: "Climb", hr: "Heart rate" },
    lastSplit: (distance: string) => `Last ${distance}`,
    laps: "Laps",
    lapsCaption: "Laps as the device marked them",
    lapColumns: { lap: "Lap", distance: "Distance", time: "Time", hr: "Heart rate" },
    shoes: "Shoes",
    weather: "Weather",
    session: "Program session",
    test: "Fitness test",
    note: "Note",
    edit: "Edit",
    delete: "Delete",
    useAsTest: "Use as a test result",
    useForSession: "Use for a program session",
    deleteTitle: (sport: Sport) => `Delete this ${SPORT_NOUNS[sport]}?`,
    deleteFile: "Its track and its file are deleted too. This cannot be undone.",
    deleteTyped: "This cannot be undone.",
    deleteSession: (session: string) => `${session} will be marked not done.`,
    deleteTest: "The fitness test result made from it will be removed.",
    deleteShoes: (pair: string) => `${pair} loses its distance.`,
    deleteConfirm: "Delete",
    keep: "Keep it",
    deleted: "Deleted.",
    offline: "The track needs a connection.",
    trackFailed: "The track did not load.",
    started: (day: string, time: string) => `${day}, ${time}`,
    failed: {
      title: "This activity did not load",
      body: "Check the connection and try again.",
    },
  },

  /** The track and the map (§66). */
  track: {
    title: "Track",
    start: "Start",
    end: "End",
    summary: (sport: Sport, distance: string, climb: string | null) =>
      climb === null
        ? `Track of a ${distance} ${SPORT_NOUNS[sport]}.`
        : `Track of a ${distance} ${SPORT_NOUNS[sport]}, ${climb} of climb.`,
    scale: (value: string) => value,
    elevation: "Elevation",
    elevationSummary: (low: string, high: string) =>
      `Elevation along the track, from ${low} to ${high}.`,
    marked: (distance: string, time: string, elevation: string | null, hr: number | null) =>
      [distance, time, elevation, hr === null ? null : `${hr} bpm`]
        .filter((part) => part !== null)
        .join(" · "),
    lineOnly: "Line only",
    map: "Map",
    view: "How the track is drawn",
    mapFailed: "The map could not be shown.",
    outside: "This track is outside the map's area, so it is drawn as a line.",
  },

  /** A typed activity, and editing any activity (§65, §64). */
  editor: {
    newTitle: "Type an activity",
    editTitle: "Edit activity",
    sport: "Sport",
    sportPick: "Choose a sport",
    sportMissing: "Choose a sport.",
    day: "Day",
    start: "Start time",
    startHint: "Now less the time, unless you change it.",
    time: "Time",
    hours: "Hours",
    minutes: "Minutes",
    seconds: "Seconds",
    timeMissing: "Type how long it took.",
    timeRange: "Check this number. A time is up to 48 hours.",
    distance: (unit: "mi" | "km") =>
      unit === "mi" ? "Distance in miles" : "Distance in kilometres",
    distanceHint: "Leave it empty if you did not measure it.",
    distanceRange: "Check this number.",
    paceLine: (pace: string) => `That is ${pace}.`,
    name: "Name",
    nameHint: (name: string) => `${name}, unless you type another.`,
    avgHr: "Average heart rate",
    climb: (unit: "ft" | "m") => (unit === "ft" ? "Climb in feet" : "Climb in metres"),
    numberRange: "Check this number.",
    energy: (unit: string) => `Energy in ${unit}`,
    energyHint: "Leave it empty to use the estimate.",
    energyOwn: "Use my own figure",
    energyBackEstimate: "Back to the estimate",
    energyBackDevice: "Back to your device's figure",
    energyNow: (amount: string, source: string) => `${amount} · ${source}`,
    shoes: "Shoes",
    note: "Note",
    fromFile:
      "The distance, the times, the climb and the heart rate are the file's, and are not changed here.",
    ahead: "This day has not come yet. Choose today or earlier.",
    save: "Save",
    saving: "Saving…",
    failed: "This did not save. Check the connection and try again.",
    conflict:
      "This activity was changed on another device. Here is how it is now; make your change again.",
    needsConnection: "Saving needs a connection.",
  },

  /** Heart-rate zones (§67). */
  zones: {
    title: "Heart-rate zones",
    intro:
      "Zones sort an activity's heart rate into five bands, so you can see where the time went.",
    row: "Heart-rate zones",
    rowSet: (max: number) => `5 zones, from a maximum of ${max}`,
    rowOwn: "5 zones of your own",
    rowAge: "5 zones, from the estimate for your age",
    rowTested: "5 zones, from your tested maximum",
    rowNotSet: "Not set up",
    method: "How they are worked out",
    methods: {
      max: "A share of your maximum",
      reserve: "A share of your reserve",
      own: "My own zones",
    },
    methodHints: {
      max: "Each zone is a tenth of your maximum heart rate, from half of it up.",
      reserve:
        "Karvonen's method: your resting rate plus a share of the difference between it and your maximum.",
      own: "Type the lowest beat of each of the five zones.",
    },
    max: "Maximum heart rate",
    maxFrom: { age: "Estimated from my age", typed: "I'll type it", tested: "From a fitness test" },
    maxEstimate: (beats: number) => `Estimated from your age: ${beats}`,
    maxEstimateSource:
      "By Tanaka, Monahan and Seals' formula (2001): 208 less 0.7 times your age. It is an estimate.",
    maxUnder18:
      "The estimate from age was worked out from adults. A typed or tested maximum is better.",
    maxNoBirthDate:
      "There is no estimate without a birth date. Add one under Profile, or type a maximum.",
    maxTested: (beats: number, day: string) => `From your test on ${day}: ${beats}`,
    maxNoTest: "No measured maximum yet. Add one under Fitness tests.",
    maxTyped: "Your maximum, in beats a minute",
    resting: "Resting heart rate",
    restingFrom: { check_in: "My latest from Check-in", typed: "I'll type it" },
    restingCheckIn: (beats: number, day: string) => `From Check-in on ${day}: ${beats}`,
    restingNone: "There is no resting heart rate in Check-in yet. Add one there, or type it here.",
    restingTyped: "Your resting rate, in beats a minute",
    reserveNeeds: "This method needs a resting heart rate.",
    own: (n: number) => `Zone ${n} starts at`,
    ownOrder: "Each zone starts above the one before it.",
    table: "Your zones",
    tableCaption: "Your five zones, in beats a minute",
    tableColumns: { zone: "Zone", from: "From", to: "To" },
    tableTop: "and up",
    notSetUp: "Your zones are not set up yet.",
    range: "Check this number.",
    save: "Save",
    saving: "Saving…",
    saved:
      "New activities will use these. Activities you have already added keep the zones they had.",
    failed: "This did not save. Check the connection and try again.",
    needsConnection: "Saving needs a connection.",
  },

  /** Shoes (§68). */
  shoes: {
    title: "Shoes",
    row: "Shoes",
    intro: "Count the distance on a pair, so you know how far it has gone.",
    empty: "No shoes yet. Add a pair, and its distance counts up as you add activities with it.",
    newPair: "New pair",
    inUse: "In use",
    retired: "Retired",
    retiredOn: (day: string) => `Retired on ${day}`,
    distanceOf: (distance: string, target: string | null) =>
      target === null ? distance : `${distance} of ${target}`,
    past: (target: string, over: string) => `Past its ${target} target by ${over}.`,
    usual: (sport: Sport) => `Usual pair for ${SPORT_NOUNS[sport]}s`,
    atCap: "You have 50 pairs, which is as many as can be kept. Delete one to add another.",
    activities: "Activities with this pair",
    noActivities: "No activities name this pair yet.",
    sinceStart: (distance: string, day: string) => `${distance} on it on ${day}, before this app`,
    firstUsed: (day: string) => `First used on ${day}`,
    edit: "Edit",
    retire: "Retire",
    retireTitle: "Retire this pair?",
    retireBody: "It is offered on no new activity, and keeps its activities and its distance.",
    retireDay: "Retired on",
    retireConfirm: "Retire",
    useAgain: "Use again",
    delete: "Delete",
    deleteTitle: "Delete this pair?",
    deleteBody: (n: number) =>
      `Its ${count(n)} ${plural(n, "activity stays", "activities stay")}, with no shoes named.`,
    deleteHint: "Delete is for a pair made by mistake. Retire a pair that is worn out.",
    deleteConfirm: "Delete",
    keep: "Keep it",
    failed: {
      title: "Your shoes did not load",
      body: "Check the connection and try again.",
    },
    editor: {
      newTitle: "New pair",
      editTitle: "Edit pair",
      name: "Name",
      nameMissing: "Give the pair a name.",
      firstUsed: "First used on",
      startDistance: (unit: "mi" | "km") =>
        unit === "mi" ? "Miles on it that day" : "Kilometres on it that day",
      startHint: "0 for a new pair.",
      target: (unit: "mi" | "km") => (unit === "mi" ? "Target in miles" : "Target in kilometres"),
      targetHint: "Optional. The app suggests none.",
      usual: "Usual pair for",
      usualNone: "None",
      usualMoved: (other: string, sport: Sport) =>
        `${other} is the usual pair for ${SPORT_NOUNS[sport]}s now. Saving makes this pair the usual one instead.`,
      range: "Check this number.",
      save: "Save",
      saving: "Saving…",
      failed: "This did not save. Check the connection and try again.",
      conflict:
        "This pair was changed on another device. Here is how it is now; make your change again.",
      needsConnection: "Saving needs a connection.",
    },
  },

  /** Map, under More, for the owner and admins (§66.2). */
  map: {
    title: "Map",
    row: "Map",
    intro:
      "The map is drawn from a file this install holds. Nothing about where anyone ran leaves the app.",
    noFile: "This install has no map file.",
    noFileBody:
      "A map file is made once for the household's region and put in the install's storage, outside the app. It is far larger than the app can send, so it is not uploaded here. docs/operations.md in the app's repository has the steps.",
    file: "The map file",
    size: "Size",
    area: "Area",
    outline: (area: string) => `The area the map covers: ${area}.`,
    /** The area in words, from its edges in degrees: "51.28° N to 51.69° N, 0.51° W to 0.33° E". */
    areaOf: ([west, south, east, north]: readonly [number, number, number, number]) => {
      const lat = (v: number) => `${Math.abs(v).toFixed(2)}° ${v < 0 ? "S" : "N"}`;
      const lon = (v: number) => `${Math.abs(v).toFixed(2)}° ${v < 0 ? "W" : "E"}`;
      return `${lat(south)} to ${lat(north)}, ${lon(west)} to ${lon(east)}`;
    },
    credit: "Credit line",
    creditHint: "Shown on every map and on Credits, as the map's data asks.",
    show: "Show the map on activities",
    showOn: "Members see a map under a track inside this area.",
    showOff: "Tracks are drawn as a line alone.",
    save: "Save",
    saving: "Saving…",
    failed: "This did not save. Check the connection and try again.",
    needsConnection: "Changing this needs a connection.",
    loadFailed: { title: "Map did not load", body: "Check the connection and try again." },
  },
} as const;
