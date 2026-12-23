import type { Sport } from "@fitnessflare/schema";

const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const at = (date: string) => new Date(`${date}T00:00:00Z`);
const days = (n: number) => (n === 1 ? "1 day" : `${n.toLocaleString("en-US")} days`);
const weeks = (n: number) => (n === 1 ? "1 week" : `${n.toLocaleString("en-US")} weeks`);
const count = (n: number, one: string, many: string) =>
  `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

/**
 * Training in Trends (feature spec §72): four sections with their headlines,
 * spoken summaries and tables. A day with no training is a day not trained,
 * never missed or a rest day; nothing is predicted and no score is made, and
 * no zone is named or called good (§60.4).
 */
export const trainingTrendsStrings = {
  sections: {
    trainingDays: "Training days",
    strength: "Strength",
    distance: "Distance",
    zones: "Heart-rate zones",
  },
  /** Distance's title is the sport picked. */
  sportTitles: {
    run: "Running",
    walk: "Walking",
    hike: "Hiking",
    ride: "Riding",
    swim: "Swimming",
    other: "Other activities",
  } satisfies Record<Sport, string>,
  pickSport: "Sport",
  pickExercise: "Exercise",

  // Training days.
  daysAWeek: "days a week",
  daysWords: (n: number) => `over ${days(n)}`,
  trainedOf: (trained: number, of: number) => `${trained} of ${days(of)} with training`,
  dayTrained: (when: string, what: string) => `${when} · ${what}`,
  dayNot: (when: string) => `${when} · no training`,
  dayWhat: (workouts: number, activities: number) =>
    [
      workouts > 0 ? count(workouts, "workout", "workouts") : null,
      activities > 0 ? count(activities, "activity", "activities") : null,
    ]
      .filter(Boolean)
      .join(", "),
  weekDays: (n: number) => count(n, "day", "days"),
  /** The strip, to a screen reader (§72). */
  stripSummary: (range: string, trained: number, perWeek: string) =>
    `Training days, ${range}. ${count(trained, "day", "days")} with training, ${perWeek} a week. Every day is in the table that follows.`,
  stripKey: { trained: "A day with training", not: "A day without" },

  // Strength.
  strengthHeadline: (workouts: string, sets: string) =>
    `${workouts} workouts a week · ${sets} work sets a week`,
  workoutsAWeek: "workouts a week",
  setsAWeek: (sets: string) => `${sets} work sets a week`,
  volumeName: "Volume a week",
  volumeMonthName: "Volume a month",
  volumeWeek: (when: string, workouts: number, sets: number) =>
    `${when} · ${count(workouts, "workout", "workouts")}, ${count(sets, "work set", "work sets")}`,
  maxName: (exercise: string) => `${exercise}: best estimated maximum`,
  heaviestLine: "The quieter line is the heaviest set.",
  maxReadout: (when: string, heaviest: string) => `${when} · heaviest set ${heaviest}`,
  onceOnly: "Done once in this range.",
  musclesName: "Work sets a muscle",
  muscleSets: (sets: string) => `${sets} a week`,
  musclesHint: "A set counts for each muscle its exercise mainly works.",
  volumeSummary: (range: string, workouts: string, sets: string) =>
    `Strength, ${range}. ${workouts} workouts and ${sets} work sets a week. Every week is in the table that follows.`,
  maxSummary: (exercise: string, n: number, first: string, last: string) =>
    `${exercise}, its best estimated maximum on ${days(n)} it was done, from ${first} to ${last}, with the heaviest set as a second line.`,

  // Distance.
  distanceHeadline: (n: number) => `a week, over ${weeks(n)}`,
  longest: (distance: string, day: string) => `longest ${distance} on ${day}`,
  distanceName: "Distance a week",
  paceUnits: { mi: "/mi", km: "/km", "100yd": "/100 yd", "100m": "/100 m" },
  speedUnits: { mph: "mph", "km/h": "km/h" },
  hrUnit: "bpm",
  paceName: "Pace, faster at the top",
  speedName: "Speed, faster at the top",
  hrName: "Average heart rate",
  activityOn: (name: string, when: string) => `${name} · ${when}`,
  distanceWeek: (when: string, n: number) => `${when} · ${count(n, "activity", "activities")}`,
  distanceSummary: (sport: string, range: string, perWeek: string, n: number) =>
    `${sport}, ${range}. ${perWeek} a week over ${count(n, "activity", "activities")}. Every activity is in the table that follows.`,
  paceSummary: (n: number, fastest: string, slowest: string) =>
    `Each of ${count(n, "activity", "activities")} as a point, from ${slowest} to ${fastest}.`,
  hrSummary: (n: number, low: string, high: string) =>
    `${count(n, "activity", "activities")} with heart rate, from ${low} to ${high} beats a minute.`,

  // Zones.
  zonesHeadline: (range: string) => `with heart rate, ${range}`,
  zone: (n: number) => `Zone ${n}`,
  below: "Below zone 1",
  zonesKey: "Zones, from zone 1 at the foot of each bar",
  zonesWeek: (when: string, parts: string) => `${when} · ${parts}`,
  zonePart: (zone: string, length: string) => `${zone} ${length}`,
  zonesSummary: (range: string, total: string) =>
    `Heart-rate zones, ${range}. ${total} with heart rate, each week stacked from zone 1. Each activity counts with the zones it kept.`,
  zonesNote:
    "Each activity counts with the zones it kept when it was added. Time below zone 1 is in the table.",

  // Tables.
  table: {
    workouts: "Workouts",
    activities: "Activities",
    time: "Time",
    workSets: "Work sets",
    volume: "Volume",
    best: (exercise: string) => `${exercise} best`,
    name: "Activity",
    distance: "Distance",
    pace: "Pace",
    speed: "Speed",
    heartRate: "Heart rate",
    total: "Total",
    footDays: (trained: number) => `Days trained: ${trained}`,
    footWeeks: (n: number) => `Weeks with one: ${n}`,
    footRun: (n: number) => `Most weeks in a row: ${n}`,
    downloadWorkouts: "Download workouts CSV",
    downloadActivities: "Download activities CSV",
    downloadLine: "The workouts file has a row a set; the activities file a row an activity.",
  },
  footWeek: (date: string) => DAY.format(at(date)),
} as const;
