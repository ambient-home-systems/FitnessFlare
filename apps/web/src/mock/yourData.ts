import { addDays, type LocalDate, TRANSFER_COLUMNS, type TransferFile } from "@fitnessflare/schema";
import { fieldLabel } from "../pages/data/ImportScreens";
import type { ImportSummary, Mapping, MappingField, Review } from "../pages/data/types";
import type { Breakdown } from "../pages/today/types";
import { strings } from "../strings";
import { MEAL_TYPES } from "./goals";
import { BREAKDOWN, MOCK_TODAY } from "./today";

/*
 * Invented imports, exports and adaptive-target histories for T2.12's mock
 * screens. No column here is any other product's: the files are made up,
 * with headers in the plain words a spreadsheet of one's own would use.
 */

const day = (n: number): LocalDate => addDays(MOCK_TODAY, n);
const id = (n: number) => `0193a7c0-0000-7000-8000-00000000${String(n).padStart(4, "0")}`;

// ---------------------------------------------------------------------------
// The Import screen.

export const IMPORTS: ImportSummary[] = [
  {
    id: id(1),
    fileName: "weights-2026.csv",
    kind: "weight",
    createdAt: "2026-11-28T14:05:00Z",
    status: "done",
    progress: null,
    expired: false,
  },
  {
    id: id(2),
    fileName: "food-log-autumn.csv",
    kind: "diary",
    createdAt: "2026-11-21T19:42:00Z",
    status: "undone",
    progress: null,
    expired: false,
  },
  {
    id: id(3),
    fileName: "sleep.csv",
    kind: "sleep",
    createdAt: "2026-11-14T08:10:00Z",
    status: "failed",
    progress: null,
    expired: false,
  },
  {
    id: id(4),
    fileName: "water.csv",
    kind: "water",
    createdAt: "2026-11-02T12:30:00Z",
    status: "cancelled",
    progress: null,
    expired: true,
  },
];

export const OPEN_IMPORT: ImportSummary = {
  id: id(5),
  fileName: "food-log-autumn.csv",
  kind: "diary",
  createdAt: "2026-11-30T16:20:00Z",
  status: "review",
  progress: null,
  expired: false,
};

export const RUNNING_IMPORT: ImportSummary = {
  ...OPEN_IMPORT,
  status: "importing",
  progress: { done: 1200, total: 4212 },
};

// ---------------------------------------------------------------------------
// Choosing a file.

export const CHOSEN_FILE = { name: "food-log-autumn.csv", bytes: 1_840_000 };
export const OWN_FILE = { name: "fitnessflare-weight.csv", bytes: 9_200 };
export const SHEET_FILE = { name: "food-log.xlsx", bytes: 410_000 };
export const EMPTY_FILE = { name: "export.csv", bytes: 0 };
export const LARGE_FILE = { name: "everything.csv", bytes: 31_400_000 };

// ---------------------------------------------------------------------------
// Mapping.

/** This app's fields for a kind, named in plain words. */
export function fieldsOf(kind: TransferFile): MappingField[] {
  return TRANSFER_COLUMNS[kind].map((column) => ({
    name: column.name,
    label: fieldLabel(column.name),
  }));
}

const label = (kind: TransferFile, name: string) =>
  fieldsOf(kind).find((f) => f.name === name)?.label ?? name;
const need = (kind: TransferFile, names: string[]) =>
  names.map((name) => ({ name, label: label(kind, name) }));

const WEIGHT_UNITS = [
  { value: "kg", label: "Kilograms" },
  { value: "lb", label: "Pounds" },
  { value: "st", label: "Stones and pounds" },
];

const base = {
  questions: [],
  mealNames: [],
  mealTypes: MEAL_TYPES.map((m) => ({ id: m.id, name: m.name })),
  mealTypeRoom: 12 - MEAL_TYPES.length,
  totalsOnly: false,
  saved: [],
  applied: null,
} satisfies Partial<Mapping>;

/** A weight file whose headers are the generic words: every column matched. */
export const WEIGHT_MAPPING: Mapping = {
  ...base,
  fileName: "weights-2026.csv",
  kind: "weight",
  fields: fieldsOf("weight"),
  needs: need("weight", ["date", "weight_kg"]),
  columns: [
    {
      header: "Date",
      samples: ["2026-01-04", "2026-01-11", "2026-01-18"],
      field: "date",
      matched: true,
    },
    { header: "Weight", samples: ["182.4", "181.9", "181.0"], field: "weight_kg", matched: true },
    { header: "Comment", samples: ["", "after the holidays", ""], field: null, matched: false },
  ],
  questions: [
    {
      kind: "unit",
      field: "weight_kg",
      label: label("weight", "weight_kg"),
      header: "Weight",
      choices: WEIGHT_UNITS,
      answer: "lb",
    },
  ],
};

const DIARY_COLUMNS: Mapping["columns"] = [
  {
    header: "Date",
    samples: ["2026-09-01", "2026-09-01", "2026-09-01"],
    field: "date",
    matched: true,
  },
  { header: "Meal", samples: ["Breakfast", "Breakfast", "Lunch"], field: "meal", matched: true },
  {
    header: "Food",
    samples: ["Porridge oats", "Blueberries", "Lentil soup"],
    field: "food",
    matched: true,
  },
  { header: "Qty", samples: ["40", "75", "1"], field: null, matched: false },
  { header: "Measure", samples: ["g", "g", "bowl"], field: null, matched: false },
  { header: "Cals", samples: ["152", "43", "230"], field: null, matched: false },
  { header: "Carbohydrates", samples: ["27", "11", "34"], field: "carbs_g", matched: true },
  { header: "Protein", samples: ["5.4", "0.5", "13"], field: "protein_g", matched: true },
];

/** A diary with no column matched to energy yet. */
export const MISSING_MAPPING: Mapping = {
  ...base,
  fileName: "food-log-autumn.csv",
  kind: "diary",
  fields: fieldsOf("diary"),
  needs: need("diary", ["date", "meal", "food", "energy_kcal"]),
  columns: DIARY_COLUMNS,
};

/** A date that reads two ways, and a weight with no unit. */
export const DATE_MAPPING: Mapping = {
  ...WEIGHT_MAPPING,
  fileName: "scale-readings.csv",
  columns: [
    {
      header: "Date",
      samples: ["03/04/2026", "10/04/2026", "17/04/2026"],
      field: "date",
      matched: true,
    },
    { header: "Weight", samples: ["82,6", "82,3", "81,9"], field: "weight_kg", matched: true },
  ],
  questions: [
    {
      kind: "dateOrder",
      example: "03/04/2026",
      reads: { dmy: "3 April 2026", mdy: "4 March 2026" },
      answer: null,
    },
    { kind: "decimal", example: "82,6", answer: null },
    {
      kind: "unit",
      field: "weight_kg",
      label: label("weight", "weight_kg"),
      header: "Weight",
      choices: WEIGHT_UNITS,
      answer: null,
    },
  ],
};

const DIARY_MATCHED: Mapping["columns"] = DIARY_COLUMNS.map((c) =>
  c.header === "Qty"
    ? { ...c, field: "amount" }
    : c.header === "Measure"
      ? { ...c, field: "unit" }
      : c.header === "Cals"
        ? { ...c, field: "energy_kcal" }
        : c,
);

/** A diary whose meal names Alex does not have. */
export const MEALS_MAPPING: Mapping = {
  ...MISSING_MAPPING,
  columns: DIARY_MATCHED,
  mealNames: [
    { name: "Brunch", rows: 31, mealType: null },
    { name: "Supper", rows: 88, mealType: null },
  ],
};

export const SAVED_MAPPINGS = [
  { id: id(20), name: "Spreadsheet food log", kind: "diary" as const },
  { id: id(21), name: "Bathroom scale app", kind: "weight" as const },
];

/** Using a saved mapping that names two headers this file lacks. */
export const SAVED_MAPPING: Mapping = {
  ...MISSING_MAPPING,
  columns: DIARY_MATCHED.filter((c) => c.header !== "Protein"),
  saved: SAVED_MAPPINGS,
  applied: { id: id(20), name: "Spreadsheet food log", missing: ["Fibre", "Sodium mg"] },
};

/** A diary with a total for each meal and no foods. */
export const TOTALS_MAPPING: Mapping = {
  ...MISSING_MAPPING,
  fileName: "meal-totals.csv",
  totalsOnly: true,
  needs: need("diary", ["date", "meal", "energy_kcal"]),
  columns: [
    {
      header: "Date",
      samples: ["2026-10-01", "2026-10-01", "2026-10-01"],
      field: "date",
      matched: true,
    },
    { header: "Meal", samples: ["Breakfast", "Lunch", "Dinner"], field: "meal", matched: true },
    { header: "Calories", samples: ["420", "610", "780"], field: "energy_kcal", matched: true },
    { header: "Protein", samples: ["18", "32", "41"], field: "protein_g", matched: true },
  ],
};

// ---------------------------------------------------------------------------
// Review.

/** The same number of rows on each of a run of days. */
function rowsByDay(from: LocalDate, days: number, perDay: number): [LocalDate, number][] {
  return Array.from({ length: days }, (_, i) => [addDays(from, i), perDay] as [LocalDate, number]);
}

export const WEIGHT_REVIEW: Review = {
  fileName: "weights-2026.csv",
  kind: "weight",
  counts: [{ label: strings.imports.kinds.weight, rows: 46 }],
  first: "2026-01-04",
  last: "2026-11-15",
  days: 46,
  sample: {
    columns: ["Date", "Weight"],
    rows: [
      ["4 Jan 2026", "182.4 lb"],
      ["11 Jan 2026", "181.9 lb"],
      ["18 Jan 2026", "181.0 lb"],
      ["25 Jan 2026", "181.2 lb"],
      ["1 Feb 2026", "180.6 lb"],
      ["8 Feb 2026", "180.1 lb"],
      ["15 Feb 2026", "179.8 lb"],
      ["22 Feb 2026", "179.9 lb"],
      ["1 Mar 2026", "179.2 lb"],
      ["8 Mar 2026", "178.8 lb"],
    ],
  },
  bad: { count: 0, first: [] },
  existingDays: 0,
  distinctFoods: null,
  rowsByDay: Array.from({ length: 46 }, (_, i) => [addDays("2026-01-04", i * 7), 1]),
  keptUntil: day(7),
};

export const DIARY_REVIEW: Review = {
  fileName: "food-log-autumn.csv",
  kind: "diary",
  counts: [{ label: strings.imports.kinds.diary, rows: 4212 }],
  first: "2026-07-01",
  last: "2026-11-15",
  days: 138,
  sample: {
    columns: ["Date", "Meal", "Food", "Amount", "Energy"],
    rows: [
      ["1 Jul 2026", "Breakfast", "Porridge oats", "40 g", "152 kcal"],
      ["1 Jul 2026", "Breakfast", "Blueberries", "75 g", "43 kcal"],
      ["1 Jul 2026", "Lunch", "Lentil soup", "1 bowl", "230 kcal"],
      ["1 Jul 2026", "Lunch", "Rye bread", "2 slices", "166 kcal"],
      ["1 Jul 2026", "Dinner", "Chicken stir-fry", "1 plate", "540 kcal"],
      ["1 Jul 2026", "Snack", "Apple", "1 medium", "95 kcal"],
      ["2 Jul 2026", "Breakfast", "Greek yoghurt", "170 g", "100 kcal"],
      ["2 Jul 2026", "Breakfast", "Granola", "45 g", "200 kcal"],
      ["2 Jul 2026", "Lunch", "Tuna salad", "1 bowl", "320 kcal"],
      ["2 Jul 2026", "Dinner", "Pasta with pesto", "1 plate", "610 kcal"],
    ],
  },
  bad: {
    count: 12,
    first: [
      { line: 88, reason: { why: "date" } },
      { line: 140, reason: { why: "notNumber", field: "energy_kcal" } },
      { line: 141, reason: { why: "missing", field: "food" } },
      { line: 902, reason: { why: "range", field: "amount" } },
      { line: 1533, reason: { why: "tooLong", field: "note" } },
    ],
  },
  existingDays: 0,
  distinctFoods: 214,
  rowsByDay: rowsByDay("2026-07-01", 138, 30),
  keptUntil: day(7),
};

export const FASTS_REVIEW: Review = {
  fileName: "fasts.csv",
  kind: "fasts",
  counts: [{ label: strings.imports.kinds.fasts, rows: 0 }],
  first: null,
  last: null,
  days: 0,
  sample: { columns: [], rows: [] },
  bad: {
    count: 9,
    first: [
      { line: 2, reason: { why: "under18" } },
      { line: 3, reason: { why: "under18" } },
      { line: 4, reason: { why: "under18" } },
    ],
  },
  existingDays: 0,
  distinctFoods: null,
  rowsByDay: [],
  keptUntil: day(7),
};

// ---------------------------------------------------------------------------
// The export.

export const EXPORT_MADE_AT = "2026-11-30T15:12:00Z";
export const PHOTO_COUNT = 27;

// ---------------------------------------------------------------------------
// The adaptive target (feature spec §33). Alex's figures from Today's mock:
// resting energy by Mifflin-St Jeor, lightly active, losing gently.

const FORMULA_KCAL = BREAKDOWN.activity.kcal;
const DAILY = 7700 / 7;

function withGoal(b: Omit<Breakdown, "goal" | "calculated" | "floor">, used: number): Breakdown {
  const goalKcal = used * 0.9;
  const floor = goalKcal < b.resting.kcal ? b.resting.kcal : null;
  return {
    ...b,
    goal: { mode: "loseGently", percent: -10, kcal: goalKcal },
    floor: floor === null ? null : { from: goalKcal, to: floor, by: "resting" },
    calculated: floor ?? goalKcal,
  };
}

const ENOUGH = { days: 24, weights: 9, spanDays: 26 };
const ESTIMATE_KCAL = 2250 + 0.3 * DAILY;
const USED_KCAL = 0.6 * ESTIMATE_KCAL + 0.4 * FORMULA_KCAL;

export const ADAPTIVE_HAVE = { notEnough: { days: 12, weights: 3, spanDays: 9 }, enough: ENOUGH };

export const NOT_ENOUGH_BREAKDOWN: Breakdown = {
  ...BREAKDOWN,
  expenditure: { kind: "notEnough", have: ADAPTIVE_HAVE.notEnough },
};

export const ENOUGH_BREAKDOWN: Breakdown = withGoal(
  {
    ...BREAKDOWN,
    expenditure: {
      kind: "estimate",
      have: ENOUGH,
      before: MOCK_TODAY,
      meanKcal: 2250,
      kgPerWeek: -0.3,
      trendKcal: -0.3 * DAILY,
      estimateKcal: ESTIMATE_KCAL,
      usedKcal: USED_KCAL,
      share: 0.6,
      held: false,
    },
  },
  USED_KCAL,
);

const LOW_ESTIMATE = 1500 - 0.1 * DAILY;
const HELD_KCAL = 0.75 * FORMULA_KCAL;

export const HELD_BREAKDOWN: Breakdown = withGoal(
  {
    ...BREAKDOWN,
    expenditure: {
      kind: "estimate",
      have: { days: 27, weights: 12, spanDays: 27 },
      before: MOCK_TODAY,
      meanKcal: 1500,
      kgPerWeek: 0.1,
      trendKcal: 0.1 * DAILY,
      estimateKcal: LOW_ESTIMATE,
      usedKcal: HELD_KCAL,
      share: 0.8,
      held: true,
    },
  },
  HELD_KCAL,
);

export const MEASURED_READING = { date: "2026-11-02", kcal: 1810 };
const MEASURED_ACTIVITY = MEASURED_READING.kcal * BREAKDOWN.activity.multiplier;

export const MEASURED_BREAKDOWN: Breakdown = withGoal(
  {
    ...BREAKDOWN,
    resting: { ...BREAKDOWN.resting, kcal: MEASURED_READING.kcal },
    activity: { ...BREAKDOWN.activity, kcal: MEASURED_ACTIVITY },
    measured: {
      kind: "used",
      date: MEASURED_READING.date,
      kcal: MEASURED_READING.kcal,
      formulaKcal: BREAKDOWN.resting.kcal,
    },
  },
  MEASURED_ACTIVITY,
);

export const OLD_READING = { date: "2026-08-14", kcal: 1790 };

export const RAN_OUT_BREAKDOWN: Breakdown = {
  ...BREAKDOWN,
  measured: { kind: "ranOut", date: OLD_READING.date },
};

export const NONE_YET_BREAKDOWN: Breakdown = { ...BREAKDOWN, measured: { kind: "none" } };

const BOTH_USED = 0.6 * ESTIMATE_KCAL + 0.4 * MEASURED_ACTIVITY;
export const BOTH_BREAKDOWN: Breakdown = withGoal(
  {
    ...MEASURED_BREAKDOWN,
    expenditure: {
      kind: "estimate",
      have: ENOUGH,
      before: MOCK_TODAY,
      meanKcal: 2250,
      kgPerWeek: -0.3,
      trendKcal: -0.3 * DAILY,
      estimateKcal: ESTIMATE_KCAL,
      usedKcal: BOTH_USED,
      share: 0.6,
      held: false,
    },
  },
  BOTH_USED,
);

export const PAST_DAY = day(-4);
const PAST_ESTIMATE = 2210 + 0.25 * DAILY;
const PAST_USED = 0.55 * PAST_ESTIMATE + 0.45 * FORMULA_KCAL;
export const PAST_BREAKDOWN: Breakdown = withGoal(
  {
    ...BREAKDOWN,
    expenditure: {
      kind: "estimate",
      have: { days: 22, weights: 8, spanDays: 24 },
      before: PAST_DAY,
      meanKcal: 2210,
      kgPerWeek: -0.25,
      trendKcal: -0.25 * DAILY,
      estimateKcal: PAST_ESTIMATE,
      usedKcal: PAST_USED,
      share: 0.55,
      held: false,
    },
  },
  PAST_USED,
);
