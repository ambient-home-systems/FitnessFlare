import type { FormatFile, TransferRow } from "../transfer";
import { FIXTURE_GROUP, fixtureId } from "./ids";

/*
 * Alex's invented history in this app's CSV format (T2.4): a few days of
 * every file, for the importers' tests and the mock screens. Every value is
 * made up. Some rows are chosen to be awkward: a name with a comma and a
 * quote, a note over two lines, a food named like a spreadsheet formula, a
 * fast still open, a night with stages and one without, a custom category.
 */

const oats = fixtureId(FIXTURE_GROUP.transfer, 1);
const eggs = fixtureId(FIXTURE_GROUP.transfer, 2);
const tea = fixtureId(FIXTURE_GROUP.transfer, 3);

const foods: TransferRow<"foods">[] = [
  {
    id: oats,
    name: "Rolled oats",
    brand: "Hillside Mill",
    barcode: "4006381333931",
    basisAmount: 100,
    basisUnit: "g",
    basisLabel: null,
    basisPlural: null,
    portions: [{ name: "bowl", plural: "bowls", size: 40, isDefault: true }],
    note: null,
    nutrients: { energy: 372, protein: 13.5, carbs: 58.7, fat: 7, fiber: 10.1, sodium: 6 },
  },
  {
    id: eggs,
    name: "Egg, large",
    brand: null,
    barcode: null,
    basisAmount: 1,
    basisUnit: "count",
    basisLabel: "egg",
    basisPlural: "eggs",
    portions: null,
    note: "Weighed one once: about 50 g\nwithout the shell",
    nutrients: { energy: 72, protein: 6.3, carbs: 0.4, fat: 4.8, cholesterol: 186 },
  },
  {
    id: tea,
    name: '=Tea "green", loose',
    brand: null,
    barcode: null,
    basisAmount: 250,
    basisUnit: "ml",
    basisLabel: null,
    basisPlural: null,
    portions: [],
    note: null,
    nutrients: { energy: 2, caffeine: 28.75 },
  },
];

const diary: TransferRow<"diary">[] = [
  {
    date: "2026-11-01",
    meal: "Breakfast",
    food: "Rolled oats",
    brand: "Hillside Mill",
    amount: 1,
    unit: "bowl",
    foodId: oats,
    fromMeal: null,
    mealServings: null,
    loggedAt: "2026-11-01T08:10:00.000Z",
    note: null,
    nutrients: { energy: 148.8, protein: 5.4, carbs: 23.48, fat: 2.8, fiber: 4.04, sodium: 2.4 },
  },
  {
    date: "2026-11-01",
    meal: "Breakfast",
    food: "Egg, large",
    brand: null,
    amount: 2,
    unit: "eggs",
    foodId: eggs,
    fromMeal: "Weekend breakfast",
    mealServings: 1,
    loggedAt: "2026-11-01T08:12:00.000Z",
    note: null,
    nutrients: { energy: 144, protein: 12.6, carbs: 0.8, fat: 9.6, cholesterol: 372 },
  },
  {
    date: "2026-11-02",
    meal: "Snack",
    food: '=Tea "green", loose',
    brand: null,
    amount: 500,
    unit: "ml",
    foodId: tea,
    fromMeal: null,
    mealServings: null,
    loggedAt: null,
    note: "Two mugs, one after the other",
    nutrients: { energy: 4, caffeine: 57.5 },
  },
  {
    date: "2026-11-02",
    meal: "Dinner",
    food: "Lentil soup",
    brand: null,
    amount: 350,
    unit: "g",
    foodId: null,
    fromMeal: null,
    mealServings: null,
    loggedAt: null,
    note: null,
    nutrients: { energy: 266 + 1 / 3, protein: 9.1, carbs: 25.2, fat: 2.45 },
  },
];

const water: TransferRow<"water">[] = [
  { date: "2026-11-01", amountMl: 250, loggedAt: "2026-11-01T09:00:00.000Z" },
  { date: "2026-11-01", amountMl: 236.5882365, loggedAt: null },
  { date: "2026-11-02", amountMl: 500, loggedAt: "2026-11-02T13:30:00.000Z" },
];

const weight: TransferRow<"weight">[] = [
  { date: "2026-11-01", weightKg: 72.3 },
  { date: "2026-11-02", weightKg: 72.12 },
];

const reading = (fields: Partial<TransferRow<"measurements">>): TransferRow<"measurements"> => ({
  date: "2026-11-01",
  time: null,
  kind: null,
  category: null,
  unit: null,
  value: null,
  value2: null,
  text: null,
  method: null,
  note: null,
  ...fields,
});

const measurements: TransferRow<"measurements">[] = [
  reading({ kind: "waist", unit: "cm", value: 81.5 }),
  reading({ kind: "neck", value: 35 }),
  reading({ kind: "bodyFat", unit: "percent", value: 22.418, method: "hodgdonBeckett" }),
  reading({ kind: "steps", value: 8412 }),
  reading({ kind: "bloodPressure", time: "07:45", unit: "mmHg", value: 118, value2: 76 }),
  reading({ kind: "bloodPressure", time: "21:10", value: 121, value2: 79, note: "After a walk" }),
  reading({ kind: "bodyTemperature", time: "07:50", unit: "c", value: 36.7 }),
  reading({ kind: "bloodGlucose", time: "07:55", unit: "mgdl", value: 92 }),
  reading({ date: "2026-11-02", category: "Grip strength", unit: "kg", value: 31 }),
  reading({ date: "2026-11-02", category: "How my knee felt", text: "Fine on the stairs" }),
];

const sleep: TransferRow<"sleep">[] = [
  {
    date: "2026-11-01",
    startedAt: "2026-10-31T22:40:00.000Z",
    endedAt: "2026-11-01T06:10:00.000Z",
    asleepMinutes: 420,
    awakeMinutes: 30,
    lightMinutes: 240,
    deepMinutes: 80,
    remMinutes: 100,
    stages: [
      { stage: "light", startedAt: "2026-10-31T22:40:00.000Z", minutes: 120 },
      { stage: "deep", startedAt: "2026-11-01T00:40:00.000Z", minutes: 80 },
      { stage: "rem", startedAt: "2026-11-01T02:00:00.000Z", minutes: 100 },
      { stage: "awake", startedAt: "2026-11-01T03:40:00.000Z", minutes: 30 },
      { stage: "light", startedAt: "2026-11-01T04:10:00.000Z", minutes: 120 },
    ],
    note: null,
  },
  {
    date: "2026-11-02",
    startedAt: "2026-11-01T23:15:00.000Z",
    endedAt: "2026-11-02T06:45:00.000Z",
    asleepMinutes: null,
    awakeMinutes: null,
    lightMinutes: null,
    deepMinutes: null,
    remMinutes: null,
    stages: null,
    note: "Woke at 3",
  },
];

const mood: TransferRow<"mood">[] = [
  { date: "2026-11-01", time: "09:00", mood: 4, energy: 3, tags: ["rested", "busy"], note: null },
  { date: "2026-11-01", time: "20:30", mood: null, energy: 2, tags: null, note: null },
  {
    date: "2026-11-02",
    time: "12:00",
    mood: null,
    energy: null,
    tags: null,
    note: 'A quiet day, said so twice, "really"',
  },
];

const fasts: TransferRow<"fasts">[] = [
  {
    date: "2026-11-01",
    startedAt: "2026-11-01T19:30:00.000Z",
    endedAt: "2026-11-02T11:45:00.000Z",
    targetHours: 16,
    note: null,
  },
  {
    date: "2026-11-02",
    startedAt: "2026-11-02T20:00:00.000Z",
    endedAt: null,
    targetHours: 14.5,
    note: null,
  },
];

const mindfulness: TransferRow<"mindfulness">[] = [
  { date: "2026-11-01", time: "07:00", minutes: 10, kind: "meditation", note: null },
  { date: "2026-11-02", time: "22:15", minutes: 4.5, kind: "breathing", note: "Before bed" },
];

/** Alex's history, one list of rows per file. */
const plank = fixtureId(FIXTURE_GROUP.transfer, 4);

/** Alex's own exercises (T3.16). */
const exercises: TransferRow<"exercises">[] = [
  {
    id: plank,
    name: "Plank, hands on a bench",
    category: "strength",
    equipment: "bodyweight",
    records: "time",
    primaryMuscles: ["abdominals"],
    secondaryMuscles: [],
    instructions: "Hands on a bench, body straight.\nHold.",
  },
];

const legDay = {
  date: "2026-11-01",
  workout: "Legs",
  workoutKind: "strength",
  startedAt: "2026-11-01T17:30:00.000Z",
  workoutSeconds: 3240,
  result: null,
  note: 'Felt strong, "easy" day',
} as const;

/** A strength workout of two exercises and a timed one, a set a row (T3.16). */
const workouts: TransferRow<"workouts">[] = [
  {
    ...legDay,
    exercise: "Back squat",
    exerciseId: "catalog:00000000-0000-7000-8000-060000000001",
    superset: null,
    exerciseNote: null,
    set: 1,
    setKind: "warmup",
    weightKg: 40,
    reps: 8,
    seconds: null,
    distanceM: null,
    effort: null,
  },
  {
    ...legDay,
    exercise: "Back squat",
    exerciseId: "catalog:00000000-0000-7000-8000-060000000001",
    superset: null,
    exerciseNote: null,
    set: 2,
    setKind: "work",
    weightKg: 82.5 + 1 / 3,
    reps: 5,
    seconds: null,
    distanceM: null,
    effort: 8,
  },
  {
    ...legDay,
    exercise: "Plank, hands on a bench",
    exerciseId: plank,
    superset: "A",
    exerciseNote: "On the low bench",
    set: 1,
    setKind: "work",
    weightKg: null,
    reps: null,
    seconds: 45,
    distanceM: null,
    effort: null,
  },
  {
    date: "2026-11-02",
    workout: null,
    workoutKind: "timed",
    startedAt: null,
    workoutSeconds: null,
    result: { kind: "rounds", rounds: 7, reps: 3 },
    note: null,
    exercise: "Burpee",
    exerciseId: null,
    superset: null,
    exerciseNote: null,
    set: null,
    setKind: null,
    weightKg: null,
    reps: 10,
    seconds: null,
    distanceM: null,
    effort: null,
  },
];

/** A run from a file and a typed swim, as summaries (T3.16). */
const activities: TransferRow<"activities">[] = [
  {
    date: "2026-11-01",
    startedAt: "2026-11-01T07:00:00.000Z",
    sport: "run",
    name: "Morning run",
    movingSeconds: 1864,
    elapsedSeconds: 1930,
    distanceM: 5005.2,
    ascentM: 43.2,
    descentM: 41.8,
    avgHr: 151.25,
    maxHr: 172,
    avgCadence: 168.4,
    avgPower: null,
    energyKcal: 402,
    energySource: "device",
    shoes: "Blue trail pair",
    note: null,
  },
  {
    date: "2026-11-02",
    startedAt: "2026-11-02T18:15:00.000Z",
    sport: "swim",
    name: "Evening swim",
    movingSeconds: 1800,
    elapsedSeconds: null,
    distanceM: null,
    ascentM: null,
    descentM: null,
    avgHr: null,
    maxHr: null,
    avgCadence: null,
    avgPower: null,
    energyKcal: null,
    energySource: null,
    shoes: null,
    note: "Pool, slow lanes",
  },
];

export const alexTransfer: { [F in FormatFile]: TransferRow<F>[] } = {
  diary,
  water,
  weight,
  measurements,
  sleep,
  mood,
  fasts,
  mindfulness,
  foods,
  workouts,
  activities,
  exercises,
};

/**
 * Alex's water as a file another program might have written: the columns in
 * another order, one this format does not have, a byte order mark, LF line
 * ends, a blank line and no line break at the end.
 */
export const alexWaterCsvByHand =
  "﻿logged_at,Amount_ML,source,date\n2026-11-01T09:00:00.000Z,250,bottle,2026-11-01\n\n,500,,2026-11-02";
