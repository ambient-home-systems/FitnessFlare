/**
 * The mock harness's words for T3.22's screens: run programs, fitness tests,
 * exercise in the energy target, weather, and Training in Trends. Each
 * screen's name on the index and its states under Mock controls. Spread into
 * `mock.ts`.
 */
export const programsMockScreens = {
  programs: {
    name: "Run programs",
    detail:
      "The list: none in progress with which one fits, one in progress, earlier programs, offline. Walking start and the guide are new, for review.",
  },
  program: {
    name: "A program",
    detail:
      "Each program read through, starting at a week of your choosing on two or three days, another in progress, on it, begun later, a week just done, moving to another week, changing days, the last session done, stopping. The options are new, for review.",
  },
  programSession: {
    name: "A program session",
    detail:
      "Its steps with repeats, by distance, due, waiting, early, marked each way, not done again, the timer on a walk and a run step, its end, the forecast. New in T3.22.",
  },
  fitnessTests: {
    name: "Fitness tests",
    detail: "The list with nothing tried, with results, offline. New in T3.22, for review.",
  },
  fitnessTest: {
    name: "A fitness test",
    detail:
      "Each test empty, with one result and many; the estimate and under 18; adding, using an activity, deleting; the tested line on an exercise. New in T3.22.",
  },
  exerciseEnergy: {
    name: "Exercise in the energy target",
    detail:
      "Calculation settings' Exercise and Different days of the week, the breakdown's lines, Today's line, under 18, with the adaptive figure. New in T3.22.",
  },
  weatherSettings: {
    name: "Weather",
    detail:
      "Under More for the owner and admins, off and on; a member's own switch in Training settings; a member who is not an admin. New in T3.22.",
  },
  trainingTrends: {
    name: "Training in Trends",
    detail:
      "Training days, Strength, Distance and Heart-rate zones at every range, first or last, compare, a section failing. New in T3.22, for review.",
  },
  trainingTrendsTable: {
    name: "Training in Trends: tables",
    detail: "Each of the four sections' tables, with their downloads. New in T3.22.",
  },
} as const;

export const programsMockScenes = {
  programs: {
    none: ["None in progress", "Which one fits, and the four programs, none started."],
    "in-progress": ["In progress", "First 5K first, with week 3's first session next."],
    earlier: [
      "Earlier",
      "In progress, and two earlier programs under it: one finished, one stopped.",
    ],
    offline: ["Offline", "The list from the phone; starting one needs a connection."],
  },
  program: {
    read: [
      "First 5K",
      "Not started: every week written out, its three same sessions written once.",
    ],
    "read-10k": [
      "5K to 10K",
      "Not started: three different sessions a week, steady parts, and a last session of 10 km.",
    ],
    "read-steady": ["Steady running", "Not started: all easy, weeks 4 and 8 lighter."],
    "read-walking": [
      "Walking start",
      "Not started: four weeks of brisk walks, 10 minutes to 30, leading to First 5K. New, for review.",
    ],
    start: [
      "Starting",
      "Start pressed: the week to begin at (week 1), three days a week, the day to begin and Monday, Wednesday and Friday.",
    ],
    "start-later": [
      "Starting later, two days",
      "Week 3 chosen and two days a week, Tuesday and Saturday: the length moves to about 12 weeks. New, for review.",
    ],
    switch: ["Another in progress", "Starting 5K to 10K while on First 5K: it asks first."],
    "in-progress": [
      "On it",
      "First 5K, week 3's first session today; weeks 1 and 2 marked, one by an activity, one skipped.",
    ],
    weekdays: [
      "Changing days",
      "Change days pressed: two or three days a week, which ones, and what it changes.",
    ],
    "weekdays-two": ["Changing days, two", "Change days on a program at two days a week."],
    "began-later": [
      "Begun at week 4",
      "First 5K begun at week 4 on Tuesdays and Saturdays: weeks 1 to 3 passed over, not counted. New, for review.",
    ],
    "week-done": [
      "A week just done",
      "Week 3 finished: what week 4 asks, and Repeat week 3 if it felt hard. New, for review.",
    ],
    move: [
      "Moving to another week",
      "Move to another week pressed: every week with what it asks, week 3 marked. New, for review.",
    ],
    "move-forward": ["Moving forward", "Week 5 chosen: weeks 3 and 4 passed over."],
    "move-back": ["Moving back", "Week 2 chosen: weeks 2 and 3 begin again."],
    finished: ["Every session done", "One plain line, and the programs that could follow."],
    stop: ["Stopping", "Stop pressed: it asks, and says what stays."],
    conflict: ["Changed elsewhere", "The program changed on another device."],
    offline: ["Offline", "Read from the phone; starting, marking and stopping need a connection."],
  },
  programSession: {
    due: [
      "Due today, with repeats",
      "First 5K week 3, session 1: a repeat written once, the timer, and the ways to mark it.",
    ],
    waiting: ["Waiting", "Its day was Friday: it waits, with no word about the days."],
    early: ["Early", "Its day is Wednesday: it can be done today."],
    distance: ["By distance", "5K to 10K's last session, 10 km: the stopwatch, not the timer."],
    later: ["A later session", "Week 5's: read only, no buttons."],
    passed: [
      "Passed over",
      "Week 2's, on a program begun at week 4: passed over, and how to go back to it. New, for review.",
    ],
    "mark-done": ["Mark as done", "The day it was done, today unless changed."],
    "use-activity": ["Use an activity", "The runs and walks that do no session yet."],
    "no-activities": ["No activity free", "No run, walk or hike is free to use."],
    "done-activity": ["Done by an activity", "Its day and the activity that did it, and Not done."],
    "done-tick": ["Done by hand", "Its day, and Not done."],
    skipped: ["Skipped", "Marked skipped, and Not done."],
    forecast: ["With the forecast", "Weather on for the install: the next six hours."],
    "forecast-failed": ["Forecast failed", "The weather service did not answer."],
    "timer-walk": ["Timer: a walk step", "The Steps timer running the session, on its first walk."],
    "timer-run": ["Timer: a run step", "Partway through, on a run step."],
    "timer-end": ["Timer's end", "Done, or Add it as an activity."],
    "timer-end-offline": [
      "Timer's end, offline",
      "The result stays on this screen until there is a connection.",
    ],
    offline: ["Offline", "Read from the phone; the timer still starts."],
  },
  fitnessTests: {
    none: ["Nothing tried", "Each test with what it is, and Not tried yet."],
    results: ["With results", "Each test's latest result and day."],
    offline: ["Offline", "Read from the phone."],
  },
  fitnessTest: {
    "cooper-empty": ["12-minute run, empty", "How it is done, and Add a result."],
    "cooper-one": ["One result", "One run, its estimate, and its source."],
    "cooper-many": [
      "Many results",
      "Eight results over a year, as a line with points, and the list.",
    ],
    "under-18": ["Under 18", "Sam's results: no estimate, with the one line why."],
    "five-km": ["5 km time", "Results, one from an activity."],
    "push-ups": ["Push-ups", "A count, typed."],
    "one-rep": ["One-rep maximum", "Back squat picked: its results."],
    "one-rep-picker": ["Choosing an exercise", "The picker for the exercise."],
    "max-hr": ["Maximum heart rate", "A result from an activity's highest heart rate."],
    add: ["Adding", "The day, the distance and a note."],
    "add-bad": ["A number out of range", "Check this number."],
    "use-activity": ["Using an activity", "The runs that fit, each with its number worked out."],
    "no-activity": ["No activity fits", "Nothing has what this test needs."],
    "too-short": ["Too short", "A run shorter than 12 minutes is listed with why."],
    edit: ["Changing a result", "A result opened to change."],
    delete: ["Deleting", "It asks first."],
    conflict: ["Changed elsewhere", "The result changed on another device."],
    offline: ["Offline", "Read from the phone; adding needs a connection."],
    exercise: [
      "On an exercise",
      "Back squat's screen: the tested line beside the estimated maximum.",
    ],
  },
  exerciseEnergy: {
    default: ["At its default", "Exercise: Do not add exercise. Different days of the week off."],
    half: ["Add half", "Half of today's 240 kcal run, with the breakdown's line."],
    all: ["Add all", "All of it, the breakdown's line open with the day's training."],
    "activity-level": [
      "The activity level",
      "Add half just chosen: once, the line about the activity level, its picker beside it.",
    ],
    "nothing-yet": ["Nothing logged yet", "Add half chosen, with nothing logged today."],
    "three-kinds": ["Three kinds", "A device's figure, an estimate and a typed one together."],
    "no-weight": ["No weight", "No weight logged: no estimate, and what it needs."],
    typed: [
      "A typed goal",
      "Today's goal was typed: exercise does not change it, and the line says so.",
    ],
    adaptive: [
      "With the adaptive figure",
      "From your food and weight chosen: Exercise listed and not offered.",
    ],
    "weekdays-empty": ["Days of the week, empty", "Seven rows at 0%."],
    "weekdays-helper": [
      "The helper",
      "Higher on Saturday and Sunday by 10%: the other five at −4%, so the sum is zero.",
    ],
    "weekdays-bad": ["Not summing to zero", "They add up to +5%; Save waits."],
    "weekdays-floor": [
      "The floor raises a day",
      "Monday lowered by 20% and held at the floor: the week comes to more.",
    ],
    "under-18": [
      "Under 18",
      "Sam: Exercise offered; Different days of the week listed and not offered.",
    ],
    today: ["Today's card", "The energy card's line: Includes 120 kcal for exercise."],
    "past-day": ["A past day", "A past day's breakdown, with its training as it is now."],
  },
  weatherSettings: {
    off: ["Off", "The owner's Weather screen with the switch off, and what turning it on does."],
    on: ["On", "On for the install, with the credit."],
    saving: ["Saving", "The switch just turned on."],
    "more-admin": ["More, an admin", "The Weather row beside the household screens."],
    "more-member": ["More, a member", "A member who is not an admin: no Weather row."],
    "member-on": ["Training settings", "With the install on: Weather on my activities."],
    "member-off": [
      "Training settings, install off",
      "With the install off: no weather switch at all.",
    ],
    offline: ["Offline", "Changing it needs a connection."],
  },
  trainingTrends: {
    "thirty-first": [
      "30 days, Training first",
      "A member whose tab is Training: the four sections above Energy.",
    ],
    "thirty-last": ["30 days, Foods tab", "A member who keeps Foods: the four after Mindfulness."],
    seven: ["7 days", "The strip of a week."],
    ninety: ["90 days", "The strip of 13 weeks."],
    year: ["A year", "Training days as a bar a week."],
    "lifts-only": [
      "Only lifts",
      "No Distance and no zones: they show only when there is something.",
    ],
    "runs-only": ["Only runs", "No Strength."],
    "exercise-once": ["An exercise done once", "Strength's exercise chart with one point."],
    ride: ["A ride", "Distance picked as Riding: speed, faster at the top."],
    "walk-no-hr": ["Walks, no heart rate", "Walking: no heart-rate chart."],
    "two-zones": [
      "Two sets of zones",
      "Activities under the zones they kept, before and after a change.",
    ],
    compare: ["Compare on", "Each headline with the range before."],
    marked: ["Under a finger", "A week marked on each chart."],
    failing: ["A section failing", "Strength did not load; the others did."],
  },
  trainingTrendsTable: {
    days: ["Training days", "A row a day, the foot's three numbers, two downloads."],
    strength: ["Strength", "Workouts, work sets, volume and the picked exercise's best."],
    distance: ["Distance", "A row an activity."],
    zones: ["Heart-rate zones", "The time in each, below zone 1 too."],
  },
} as const;
