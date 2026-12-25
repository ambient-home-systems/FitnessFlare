import { z } from "zod";
import { sportFromWord } from "./activities";
import { CsvReader } from "./csv";
import { LocalDate } from "./dates";
import { Id } from "./id";
import { BUILT_IN_MEASUREMENT_KINDS, measurementKind } from "./measurements";
import { LIMITS, Name, Timestamp } from "./primitives";
import {
  ExerciseRef,
  SET_RECORDS,
  SetKind,
  type SetKind as SetKindType,
  SetRecords,
  type SetRecords as SetRecordsType,
  setProblem,
} from "./training";
import {
  type HeaderMatch,
  matchHeader,
  readRow,
  TRANSFER_COLUMNS,
  TRANSFER_FILES,
  type TransferFile,
  TransferFile as TransferFileSchema,
  type TransferIssue,
  type TransferRow,
} from "./transfer";
import {
  convert,
  convertGlucose,
  convertTemperature,
  type GlucoseUnit,
  type TemperatureUnit,
  type Unit,
  Unit as UnitSchema,
} from "./units";

/*
 * Importing a CSV file (Phase 2 plan §8, feature spec §31; built in T2.14).
 * The importer reads one format, this app's own (`transfer.ts`). A file
 * that is not in it is brought to it a cell at a time: each of the file's
 * columns is mapped to one of this app's, or left out, and the few things
 * a file cannot say (the order of a date's parts, the decimal mark, the
 * unit of a number) are answered by the member. The mapped cells are then
 * read by `readRow()`, so a file in the format and one mapped to it are held
 * to the same rules.
 *
 * Matching is by a column's header alone, never by its place or by what its
 * cells hold. The generic words here are this project's own list: no column
 * of another product's export is named in this repository (§8.4).
 *
 * Every cell is text until it is read as a date, a time, a moment or a
 * number. Nothing in a cell is ever run.
 */

// ---------------------------------------------------------------------------
// Matching a header.

/** A header as it is matched: case, surrounding space, and inner runs of space, `_` and `-` ignored. */
export function normalHeader(header: string): string {
  return header
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, " ");
}

/**
 * Generic words, written for this project (§8.2): a few plain headers a
 * spreadsheet of one's own might use, each with this app's column it means.
 * This app's own names are matched besides these.
 */
const GENERIC_WORDS: Record<TransferFile, Record<string, string>> = {
  diary: {
    date: "date",
    day: "date",
    meal: "meal",
    "meal type": "meal",
    food: "food",
    item: "food",
    "food name": "food",
    description: "food",
    brand: "brand",
    amount: "amount",
    quantity: "amount",
    servings: "amount",
    unit: "unit",
    units: "unit",
    "serving unit": "unit",
    calories: "energy_kcal",
    kcal: "energy_kcal",
    energy: "energy_kcal",
    protein: "protein_g",
    carbohydrates: "carbs_g",
    carbs: "carbs_g",
    fat: "fat_g",
    "total fat": "fat_g",
    "saturated fat": "saturated_fat_g",
    fiber: "fiber_g",
    fibre: "fiber_g",
    sugar: "sugars_g",
    sugars: "sugars_g",
    sodium: "sodium_mg",
    cholesterol: "cholesterol_mg",
    potassium: "potassium_mg",
    note: "note",
    notes: "note",
  },
  water: {
    date: "date",
    day: "date",
    water: "amount_ml",
    amount: "amount_ml",
    volume: "amount_ml",
    time: "logged_at",
  },
  weight: { date: "date", day: "date", weight: "weight_kg", "body weight": "weight_kg" },
  measurements: {
    date: "date",
    day: "date",
    time: "time",
    measurement: "kind",
    type: "kind",
    kind: "kind",
    value: "value",
    reading: "value",
    unit: "unit",
    note: "note",
    notes: "note",
  },
  sleep: {
    date: "date",
    day: "date",
    bedtime: "started_at",
    "went to bed": "started_at",
    start: "started_at",
    "sleep start": "started_at",
    "wake time": "ended_at",
    "woke up": "ended_at",
    end: "ended_at",
    "sleep end": "ended_at",
    asleep: "asleep_minutes",
    "minutes asleep": "asleep_minutes",
    awake: "awake_minutes",
    light: "light_minutes",
    deep: "deep_minutes",
    rem: "rem_minutes",
    note: "note",
    notes: "note",
  },
  mood: {
    date: "date",
    day: "date",
    time: "time",
    mood: "mood",
    energy: "energy",
    tags: "tags",
    note: "note",
    notes: "note",
  },
  fasts: {
    date: "date",
    day: "date",
    start: "started_at",
    started: "started_at",
    end: "ended_at",
    ended: "ended_at",
    target: "target_hours",
    "target hours": "target_hours",
    note: "note",
    notes: "note",
  },
  mindfulness: {
    date: "date",
    day: "date",
    time: "time",
    minutes: "minutes",
    duration: "minutes",
    kind: "kind",
    type: "kind",
    note: "note",
    notes: "note",
  },
  foods: {
    name: "name",
    food: "name",
    brand: "brand",
    barcode: "barcode",
    upc: "barcode",
    ean: "barcode",
    calories: "energy_kcal",
    kcal: "energy_kcal",
    energy: "energy_kcal",
    protein: "protein_g",
    carbohydrates: "carbs_g",
    carbs: "carbs_g",
    fat: "fat_g",
    fiber: "fiber_g",
    fibre: "fiber_g",
    sugar: "sugars_g",
    sugars: "sugars_g",
    sodium: "sodium_mg",
    note: "note",
    notes: "note",
  },
  workouts: {
    date: "date",
    day: "date",
    workout: "workout",
    "workout name": "workout",
    routine: "workout",
    start: "started_at",
    "start time": "started_at",
    started: "started_at",
    "workout duration": "workout_seconds",
    exercise: "exercise",
    "exercise name": "exercise",
    movement: "exercise",
    superset: "superset",
    "exercise note": "exercise_note",
    "exercise notes": "exercise_note",
    set: "set",
    "set number": "set",
    "set order": "set",
    "set type": "set_kind",
    "set kind": "set_kind",
    weight: "weight_kg",
    load: "weight_kg",
    reps: "reps",
    repetitions: "reps",
    duration: "seconds",
    time: "seconds",
    seconds: "seconds",
    distance: "distance_m",
    effort: "effort",
    rpe: "effort",
    note: "note",
    notes: "note",
  },
  activities: {
    date: "date",
    day: "date",
    start: "started_at",
    "start time": "started_at",
    started: "started_at",
    sport: "sport",
    activity: "sport",
    "activity type": "sport",
    type: "sport",
    name: "name",
    title: "name",
    duration: "moving_seconds",
    "moving time": "moving_seconds",
    time: "moving_seconds",
    "elapsed time": "elapsed_seconds",
    distance: "distance_m",
    ascent: "ascent_m",
    climb: "ascent_m",
    "elevation gain": "ascent_m",
    descent: "descent_m",
    "elevation loss": "descent_m",
    "average heart rate": "avg_hr",
    "avg heart rate": "avg_hr",
    "avg hr": "avg_hr",
    "max heart rate": "max_hr",
    "max hr": "max_hr",
    cadence: "avg_cadence",
    power: "avg_power",
    calories: "energy_kcal",
    kcal: "energy_kcal",
    energy: "energy_kcal",
    shoes: "shoes",
    gear: "shoes",
    note: "note",
    notes: "note",
  },
  exercises: {
    name: "name",
    exercise: "name",
    category: "category",
    equipment: "equipment",
    records: "records",
    "primary muscles": "primary_muscles",
    muscles: "primary_muscles",
    "secondary muscles": "secondary_muscles",
    instructions: "instructions",
    description: "instructions",
  },
};

/** This app's column for a header, matched by name alone, or null. */
export function autoField(kind: TransferFile, header: string): string | null {
  const name = normalHeader(header);
  const own = TRANSFER_COLUMNS[kind].find((c) => normalHeader(c.name) === name);
  if (own) return own.name;
  return GENERIC_WORDS[kind][name] ?? null;
}

/** Whether a header is wholly this app's own for a kind: every cell one of its names, nothing needed missing. */
export function isOwnHeader(kind: TransferFile, header: readonly string[]): boolean {
  const match = matchHeader(kind, header);
  return match.ok && match.unknown.length === 0;
}

/** Which kind of file a header is wholly this app's own for, if any (feature spec §31.2). */
export function ownKindOf(header: readonly string[]): TransferFile | null {
  return TRANSFER_FILES.find((kind) => isOwnHeader(kind, header)) ?? null;
}

// ---------------------------------------------------------------------------
// What a member answers.

export const DateOrder = z.enum(["dmy", "mdy", "ymd"]);
export type DateOrder = z.infer<typeof DateOrder>;

export const DecimalMark = z.enum(["point", "comma"]);
export type DecimalMark = z.infer<typeof DecimalMark>;

/**
 * The units a number in a column may be in, for the columns that have one
 * (§31.3): weight, water and energy. The first is the one stored. A
 * measurement's unit is read from its own `unit` cell instead.
 */
export const UNIT_FIELDS: Partial<Record<TransferFile, Record<string, readonly Unit[]>>> = {
  diary: { energy_kcal: ["kcal", "kj"] },
  foods: { energy_kcal: ["kcal", "kj"] },
  weight: { weight_kg: ["kg", "lb", "st"] },
  water: { amount_ml: ["ml", "l", "floz", "cup"] },
  workouts: { weight_kg: ["kg", "lb"], distance_m: ["m", "km", "mi"] },
  activities: { distance_m: ["m", "km", "mi"], energy_kcal: ["kcal", "kj"] },
};

/** A meal name in a diary file mapped to one of the member's meal types, or to a new one. */
export const MealTypeChoice = z.union([Id, z.literal("new")]);
export type MealTypeChoice = z.infer<typeof MealTypeChoice>;

/**
 * The member's mapping of one file (§31.3): this app's column for each of
 * the file's, in order, or null to leave it out; the answers; and a diary's
 * meal names. It lives in its import's job (§8.2).
 */
export const ImportAnswers = z
  .object({
    columns: z.array(z.string().nullable()).max(LIMITS.csvRecordCells),
    dateOrder: DateOrder.nullable(),
    decimal: DecimalMark.nullable(),
    /** This app's column to the unit its numbers are in. */
    units: z.record(z.string(), z.string()),
    /** A meal name as the file has it, trimmed, to a meal type. */
    mealTypes: z.record(z.string(), MealTypeChoice),
    /**
     * A workout file's word for a set's kind, trimmed, to one of this app's
     * (feature spec §74.2). A word this app knows by itself needs none.
     */
    setKinds: z.record(z.string(), SetKind).default({}),
  })
  .strict();
export type ImportAnswers = z.infer<typeof ImportAnswers>;

/** What a kind needs mapped before it can be read (§31.3). A diary of meal totals needs no food. */
export function neededFields(kind: TransferFile, totalsOnly = false): string[] {
  const required = TRANSFER_COLUMNS[kind].filter((c) => c.required).map((c) => c.name);
  if (kind === "diary") {
    // A diary row's amount and unit are 1 serving when a file has none.
    const needs = required.filter((name) => name !== "amount" && name !== "unit");
    return totalsOnly ? needs.filter((name) => name !== "food") : needs;
  }
  // A foods file's rows are numbered when it has no ID, and stated per serving when it has no basis.
  if (kind === "foods") {
    return required.filter((name) => !["id", "basis_amount", "basis_unit"].includes(name));
  }
  // A workout file needs its exercise's name besides its date (§74.2), and an
  // exercises file is numbered when it has no ID, as a foods file is.
  if (kind === "workouts") return [...required, "exercise"];
  if (kind === "exercises") return required.filter((name) => name !== "id");
  return required;
}

/** A workout file needs at least one of these mapped besides its date and exercise (§74.2). */
export const WORKOUT_SET_FIELDS = ["weight_kg", "reps", "seconds", "distance_m"] as const;

/** Why the answers do not fit the file, or null when they do. */
export function answersProblem(
  kind: TransferFile,
  columnCount: number,
  answers: ImportAnswers,
): string | null {
  if (answers.columns.length !== columnCount) return "Each of the file's columns needs an answer";
  const names = new Set(TRANSFER_COLUMNS[kind].map((c) => c.name));
  const chosen = answers.columns.filter((field): field is string => field !== null);
  if (chosen.some((field) => !names.has(field))) return "A column is mapped to a field it lacks";
  if (new Set(chosen).size !== chosen.length) return "A field is mapped from two columns";
  const totalsOnly = kind === "diary" && !chosen.includes("food");
  const missing = neededFields(kind, totalsOnly).filter((name) => !chosen.includes(name));
  if (missing.length > 0) return `Needs ${missing.join(", ")}`;
  if (kind === "workouts" && !WORKOUT_SET_FIELDS.some((name) => chosen.includes(name))) {
    return `Needs one of ${WORKOUT_SET_FIELDS.join(", ")}`;
  }
  for (const [field, unit] of Object.entries(answers.units)) {
    const choices = UNIT_FIELDS[kind]?.[field];
    if (!choices || !(choices as readonly string[]).includes(unit))
      return `Not a unit for ${field}`;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Scanning a file before it is mapped.

/** Values kept of each column to show the member: the first few, as the file has them. */
export const IMPORT_SAMPLES = 3;
/** Different values kept of each column, for a diary's meal names; past this, none. */
export const IMPORT_DISTINCT = 30;

/** What a scan learns about one column. Values from the file, for its member's eyes alone. */
export type ColumnScan = {
  header: string;
  samples: string[];
  /** Each different value (trimmed) and how many rows hold it, or null past `IMPORT_DISTINCT`. */
  distinct: [string, number][] | null;
};

/**
 * What a scan learns about a file: its delimiter, header and columns, how
 * many rows it has, and what its dates and numbers say about the questions
 * a file cannot answer by itself.
 */
export type FileScan = {
  delimiter: string;
  columns: ColumnScan[];
  rows: number;
  /** A date that reads two ways (03/04/2026), when nothing in the file settles which. */
  dateExample: string | null;
  /** The order the file's dates settle by themselves (a day past 12), when they do. */
  dateOrder: DateOrder | null;
  /** A number with a decimal comma (72,5), when the file has one. */
  commaExample: string | null;
};

const SLASH_DATE = /^(\d{1,4})[/.-](\d{1,2})[/.-](\d{1,4})(?:$|[ T])/;
const COMMA_NUMBER = /^[+-]?\d+,\d+$/;

/** The delimiter a header line uses: a comma, unless it holds more semicolons or tabs. */
export function delimiterOf(firstLine: string): string {
  const count = (c: string) => firstLine.split(c).length - 1;
  const counts: [string, number][] = [
    [",", count(",")],
    [";", count(";")],
    ["\t", count("\t")],
  ];
  counts.sort((a, b) => b[1] - a[1]);
  return (counts[0] as [string, number])[1] > 0 ? (counts[0] as [string, number])[0] : ",";
}

/** Gathers a `FileScan` a record at a time, holding only what it keeps. */
export class ImportScanner {
  private columns: ColumnScan[] | null = null;
  private distinct: (Map<string, number> | null)[] = [];
  private rows = 0;
  private firstOver12 = false;
  private secondOver12 = false;
  private dateExample: string | null = null;
  private commaExample: string | null = null;

  constructor(private readonly delimiter: string) {}

  /** The number of rows so far, the header not counted. */
  get rowCount(): number {
    return this.rows;
  }

  add(record: readonly string[]): void {
    if (this.columns === null) {
      this.columns = record.map((header) => ({ header, samples: [], distinct: [] }));
      this.distinct = record.map(() => new Map());
      return;
    }
    this.rows++;
    this.columns.forEach((column, index) => {
      const value = record[index] ?? "";
      const cell = value.trim();
      if (column.samples.length < IMPORT_SAMPLES) column.samples.push(value);
      const seen = this.distinct[index];
      if (seen && cell !== "") {
        seen.set(cell, (seen.get(cell) ?? 0) + 1);
        if (seen.size > IMPORT_DISTINCT) this.distinct[index] = null;
      }
      const date = SLASH_DATE.exec(cell);
      if (date) {
        const [, a, b] = date as unknown as [string, string, string];
        if (a.length <= 2) {
          if (Number(a) > 12) this.firstOver12 = true;
          else if (Number(b) > 12) this.secondOver12 = true;
          else if (a !== b && this.dateExample === null) this.dateExample = cell;
        }
      }
      if (this.commaExample === null && COMMA_NUMBER.test(cell)) this.commaExample = cell;
    });
  }

  done(): FileScan {
    const settled: DateOrder | null =
      this.firstOver12 && !this.secondOver12
        ? "dmy"
        : this.secondOver12 && !this.firstOver12
          ? "mdy"
          : null;
    return {
      delimiter: this.delimiter,
      columns: (this.columns ?? []).map((column, index) => {
        const seen = this.distinct[index];
        return {
          ...column,
          distinct: seen ? [...seen.entries()] : null,
        };
      }),
      rows: this.rows,
      dateOrder: settled,
      dateExample: settled === null ? this.dateExample : null,
      commaExample: this.commaExample,
    };
  }
}

/** A whole small file's scan: for tests and fixtures; the job reads a large one as a stream. */
export function scanText(text: string): FileScan {
  const firstLine = text.replace(/^﻿/, "").split(/\r\n|\r|\n/, 1)[0] ?? "";
  const scanner = new ImportScanner(delimiterOf(firstLine));
  const reader = new CsvReader({ delimiter: delimiterOf(firstLine) });
  for (const record of [...reader.push(text), ...reader.end()]) scanner.add(record);
  return scanner.done();
}

// ---------------------------------------------------------------------------
// What the member is shown to map (§31.3).

export const MappingQuestionView = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("dateOrder"), example: z.string() }),
  z.object({ kind: z.literal("decimal"), example: z.string() }),
  z.object({
    kind: z.literal("unit"),
    field: z.string(),
    header: z.string(),
    choices: z.array(UnitSchema),
  }),
]);
export type MappingQuestionView = z.infer<typeof MappingQuestionView>;

export const MealNameView = z.object({
  name: z.string(),
  rows: z.number().int(),
  mealType: z.string().nullable(),
});
export type MealNameView = z.infer<typeof MealNameView>;

/** A workout file's word for a set's kind that this app does not know by itself (§74.2). */
export const SetKindNameView = z.object({ name: z.string(), rows: z.number().int() });
export type SetKindNameView = z.infer<typeof SetKindNameView>;

/** What the mapping screen is given, less what the phone words itself (§31.3). */
export const MappingView = z.object({
  columns: z.array(
    z.object({
      header: z.string(),
      samples: z.array(z.string()),
      field: z.string().nullable(),
      matched: z.boolean(),
    }),
  ),
  needs: z.array(z.string()),
  questions: z.array(MappingQuestionView),
  mealNames: z.array(MealNameView),
  /** A workout file's words for a set's kind that need an answer. */
  setKindNames: z.array(SetKindNameView),
  totalsOnly: z.boolean(),
  /** The file is wholly in this app's format: review follows without mapping. */
  ownFormat: z.boolean(),
});
export type MappingView = z.infer<typeof MappingView>;

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * The mapping a file starts with: each column matched by its header, the
 * questions its cells raise, and, for a diary, its meal names that are not
 * the member's meal types.
 */
export function mappingView(
  kind: TransferFile,
  scan: FileScan,
  mealTypes: readonly { id: string; name: string }[],
): MappingView {
  const used = new Set<string>();
  const columns = scan.columns.map((column) => {
    const field = autoField(kind, column.header);
    const free = field !== null && !used.has(field);
    if (free) used.add(field);
    return {
      header: column.header,
      samples: column.samples,
      field: free ? field : null,
      matched: free,
    };
  });
  const fields = columns.map((c) => c.field);
  const totalsOnly = kind === "diary" && !fields.includes("food") && fields.includes("meal");
  const questions: MappingQuestionView[] = [];
  if (scan.dateExample !== null) questions.push({ kind: "dateOrder", example: scan.dateExample });
  if (scan.commaExample !== null) questions.push({ kind: "decimal", example: scan.commaExample });
  for (const [field, choices] of Object.entries(UNIT_FIELDS[kind] ?? {})) {
    const index = fields.indexOf(field);
    // A column already named in this app's unit (`weight_kg`) says its unit itself.
    if (index >= 0 && normalHeader(scan.columns[index]?.header ?? "") !== normalHeader(field)) {
      questions.push({
        kind: "unit",
        field,
        header: scan.columns[index]?.header ?? field,
        choices: [...choices],
      });
    }
  }
  const mealIndex = fields.indexOf("meal");
  const mealNames: MealNameView[] =
    kind !== "diary" || mealIndex < 0
      ? []
      : (scan.columns[mealIndex]?.distinct ?? [])
          .map(([name, rows]) => ({
            name,
            rows,
            mealType: mealTypes.find((type) => sameName(type.name, name))?.id ?? null,
          }))
          .filter((meal) => meal.mealType === null);
  const kindIndex = fields.indexOf("set_kind");
  const setKindNames: SetKindNameView[] =
    kind !== "workouts" || kindIndex < 0
      ? []
      : (scan.columns[kindIndex]?.distinct ?? [])
          .filter(([name]) => setKindOfWord(name) === null)
          .map(([name, rows]) => ({ name, rows }));
  const header = scan.columns.map((c) => c.header);
  return {
    columns,
    needs: neededFields(kind, totalsOnly),
    questions,
    mealNames,
    setKindNames,
    totalsOnly,
    ownFormat: isOwnHeader(kind, header),
  };
}

/**
 * The answers for a file wholly in this app's format whose meal names are
 * all the member's meal types: it goes to review without mapping (§31.3).
 * Null when it needs mapping after all.
 */
export function ownFormatAnswers(
  kind: TransferFile,
  scan: FileScan,
  mealTypes: readonly { id: string; name: string }[],
): ImportAnswers | null {
  const view = mappingView(kind, scan, mealTypes);
  if (!view.ownFormat || view.mealNames.length > 0 || view.setKindNames.length > 0) return null;
  const mealAt = view.columns.findIndex((c) => c.field === "meal");
  const names = mealAt < 0 ? [] : (scan.columns[mealAt]?.distinct ?? null);
  // More meal names than a scan keeps: each row's is matched by name as it is read.
  const known = (names ?? []).flatMap(([name]) => {
    const type = mealTypes.find((t) => sameName(t.name, name));
    return type ? [[name, type.id] as const] : [];
  });
  return {
    columns: view.columns.map((c) => c.field),
    dateOrder: "ymd",
    decimal: "point",
    units: {},
    mealTypes: Object.fromEntries(known),
    setKinds: {},
  };
}

// ---------------------------------------------------------------------------
// A workout file's sets (feature spec §74.2).

/** Words for a set's kind this app knows by itself, as `normalHeader()` leaves them. */
const SET_KIND_WORDS: Record<string, SetKindType> = {
  work: "work",
  working: "work",
  "work set": "work",
  normal: "work",
  regular: "work",
  warmup: "warmup",
  "warm up": "warmup",
  "warm up set": "warmup",
  warming: "warmup",
  drop: "drop",
  dropset: "drop",
  "drop set": "drop",
};

/** The kind of set a word names by itself (this app's own names among them), or null. */
export function setKindOfWord(word: string): SetKindType | null {
  return SET_KIND_WORDS[normalHeader(word)] ?? null;
}

/**
 * The shape of a set's numbers, as a short key: which of weight, reps, time
 * and distance it holds, and where its weight lies (`n` below 0, `a` up to
 * the most a weight may add, `h` above). Each different name in a workout
 * file keeps how many rows of each shape it has, so whether its rows fit an
 * exercise can be told before they are read again.
 */
export function setShapeOf(set: {
  weightKg: number | null;
  reps: number | null;
  seconds: number | null;
  distanceM: number | null;
}): string {
  const w = set.weightKg;
  const weight = w === null ? "" : w < 0 ? "n" : w <= LIMITS.addedKg ? "a" : "h";
  return `${weight}${set.reps !== null ? "r" : ""}${set.seconds !== null ? "t" : ""}${set.distanceM !== null ? "d" : ""}`;
}

/** Whether a set of this shape fits what an exercise's sets record, as `setProblem()` holds a done set. */
export function shapeFits(shape: string, records: SetRecordsType): boolean {
  const weightKg = shape.includes("n")
    ? -1
    : shape.includes("a")
      ? 1
      : shape.includes("h")
        ? LIMITS.addedKg + 1
        : null;
  return (
    setProblem(
      {
        weightKg,
        reps: shape.includes("r") ? 1 : null,
        durationS: shape.includes("t") ? 1 : null,
        distanceM: shape.includes("d") ? 1 : null,
        done: true,
      },
      records,
    ) === null
  );
}

/** How many of a name's rows would not fit what an exercise's sets record. */
export function rowsNotFitting(shapes: Record<string, number>, records: SetRecordsType): number {
  let n = 0;
  for (const [shape, rows] of Object.entries(shapes)) if (!shapeFits(shape, records)) n += rows;
  return n;
}

/**
 * What an exercise made from a name records (§74.2, "Make my own"): the
 * kind that leaves the fewest of its rows out, the first in this app's
 * order where two leave out as few.
 */
export function recordsOfShapes(shapes: Record<string, number>): SetRecordsType {
  let best: SetRecordsType = SET_RECORDS[0];
  let fewest = Number.POSITIVE_INFINITY;
  for (const records of SET_RECORDS) {
    const left = rowsNotFitting(shapes, records);
    if (left < fewest) {
      best = records;
      fewest = left;
    }
  }
  return best;
}

/** An exercise's name as it is matched to the library: capitals, accents and runs of space ignored. */
export function exerciseNameKey(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

/** At most this many different exercise names in one workout file. */
export const IMPORT_EXERCISE_NAMES = 500;

/** An exercise a name is matched to: its reference, its name and what its sets record. */
export const ExerciseMatch = z.object({
  ref: ExerciseRef,
  name: z.string(),
  records: SetRecords,
});
export type ExerciseMatch = z.infer<typeof ExerciseMatch>;

/**
 * One different exercise name in a workout file (§74.2): how many rows name
 * it, the shapes of their sets, what an exercise made from it would record,
 * and the exercise the library holds by that name, if any.
 */
export const ExerciseNameView = z.object({
  name: z.string(),
  rows: z.number().int(),
  shapes: z.record(z.string(), z.number().int()),
  records: SetRecords,
  match: ExerciseMatch.nullable(),
});
export type ExerciseNameView = z.infer<typeof ExerciseNameView>;

/** What the member answers for a name: an exercise, "Make my own", or "Leave these rows out". */
export const ExerciseChoice = z.union([
  z.object({ ref: ExerciseRef }).strict(),
  z.literal("own"),
  z.literal("skip"),
]);
export type ExerciseChoice = z.infer<typeof ExerciseChoice>;

/** `POST /imports/:id/exercises`: an answer for every name of the file. */
export const ExerciseNamesRequest = z
  .object({ names: z.record(z.string(), ExerciseChoice) })
  .strict();
export type ExerciseNamesRequest = z.infer<typeof ExerciseNamesRequest>;

// ---------------------------------------------------------------------------
// Reading a mapped row.

/** Why a row cannot be imported (§31.4), with the column it concerns. */
export type BadReason =
  | { why: "date" }
  | { why: "range"; field: string }
  | { why: "missing"; field: string }
  | { why: "tooLong"; field: string }
  | { why: "notNumber"; field: string }
  | { why: "under18" }
  /** A body fat estimate, on a day the profile has no adult's birth date (feature spec §22.3). */
  | { why: "estimate" }
  /** A set that does not fit what its exercise's sets record (feature spec §74.2). */
  | { why: "records" }
  /** A set of a workout past a workout's 40 exercises or 400 sets, refused whole (§74.2). */
  | { why: "workout" }
  /** A row whose exercise name the member chose to leave out (§74.2). */
  | { why: "leftOut" };

export const BadReasonSchema: z.ZodType<BadReason> = z.union([
  z.object({ why: z.literal("date") }),
  z.object({ why: z.enum(["range", "missing", "tooLong", "notNumber"]), field: z.string() }),
  z.object({ why: z.literal("under18") }),
  z.object({ why: z.literal("estimate") }),
  z.object({ why: z.enum(["records", "workout", "leftOut"]) }),
]) as z.ZodType<BadReason>;

/** A reason in plain words, for the file of rows that could not be imported. */
export function badReasonText(reason: BadReason): string {
  switch (reason.why) {
    case "date":
      return "The date could not be read";
    case "under18":
      return "Fasting is not offered under 18";
    case "estimate":
      return "A body fat estimate needs an adult's birth date in the profile";
    case "records":
      return "The set does not fit what its exercise records";
    case "workout":
      return "The workout has more than 40 exercises or 400 sets";
    case "leftOut":
      return "Left out: its exercise was not matched";
    case "range":
      return `${reason.field}: check this number`;
    case "missing":
      return `${reason.field}: needed and missing`;
    case "tooLong":
      return `${reason.field}: too long`;
    case "notNumber":
      return `${reason.field}: not a number`;
  }
}

const DATE_COLUMNS = new Set(["date"]);

/** The first thing wrong with a row, as a reason. */
export function badReasonOf(issues: readonly TransferIssue[]): BadReason {
  const first = issues.find((i) => i.column !== null && DATE_COLUMNS.has(i.column)) ?? issues[0];
  const field = first?.column ?? "row";
  if (first === undefined) return { why: "range", field };
  if (DATE_COLUMNS.has(field) && first.code !== "missing") return { why: "date" };
  switch (first.code) {
    case "missing":
      return { why: "missing", field };
    case "tooLong":
      return { why: "tooLong", field };
    case "notNumber":
    case "notJson":
      return { why: "notNumber", field };
    default:
      return { why: "range", field };
  }
}

const twoDigitYear = (year: number) => (year < 70 ? 2000 + year : 1900 + year);
const pad = (n: number) => String(n).padStart(2, "0");

/** A date cell as a local date, read in `order` where it is not ISO; null when it is not one. */
export function readDateCell(text: string, order: DateOrder | null): string | null {
  const cell = text.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T ])/.exec(cell);
  let y: number;
  let m: number;
  let d: number;
  if (iso) {
    [y, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  } else {
    const parts = SLASH_DATE.exec(cell);
    if (!parts) return null;
    const [a, b, c] = [parts[1], parts[2], parts[3]] as [string, string, string];
    if (a.length === 4) {
      [y, m, d] = [Number(a), Number(b), Number(c)];
    } else {
      // A day past 12 settles the order by itself, whatever was answered.
      const read: DateOrder =
        Number(a) > 12 ? "dmy" : Number(b) > 12 ? "mdy" : order === "dmy" ? "dmy" : "mdy";
      if (order === null && Number(a) <= 12 && Number(b) <= 12 && a !== b) return null;
      [d, m] = read === "dmy" ? [Number(a), Number(b)] : [Number(b), Number(a)];
      if (c.length !== 2 && c.length !== 4) return null;
      y = c.length === 2 ? twoDigitYear(Number(c)) : Number(c);
    }
  }
  const date = `${String(y).padStart(4, "0")}-${pad(m)}-${pad(d)}`;
  return LocalDate.safeParse(date).success ? date : null;
}

/** A time cell as `HH:MM`, from `H:MM`, `HH:MM:SS`, `h:mm pm` or a date and time; null when it is not one. */
export function readTimeCell(text: string): string | null {
  const cell = text.trim().replace(/^\d{4}-\d{2}-\d{2}[T ]/, "");
  const parts = /^(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?\s*([AaPp]\.?[Mm]\.?)?$/.exec(cell);
  if (!parts) return null;
  let hours = Number(parts[1]);
  const minutes = Number(parts[2]);
  const half = parts[3]?.toLowerCase().replace(/\./g, "");
  if (half) {
    if (hours < 1 || hours > 12) return null;
    hours = (hours % 12) + (half === "pm" ? 12 : 0);
  }
  if (hours > 23 || minutes > 59) return null;
  return `${pad(hours)}:${pad(minutes)}`;
}

/** The offset of a time zone from UTC at an instant, in minutes. */
function zoneOffsetMinutes(timeZone: string, instant: number): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(instant));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const local = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour"),
    get("minute"),
    get("second"),
  );
  return Math.round((local - Math.floor(instant / 1000) * 1000) / 60_000);
}

/**
 * A moment cell as an ISO 8601 UTC timestamp. One with a zone (`Z` or an
 * offset) is taken as it says; a date and a time with none are the
 * member's clock in their time zone. Null when it is not one.
 */
export function readMomentCell(
  text: string,
  order: DateOrder | null,
  timeZone: string,
): string | null {
  const cell = text.trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/i.test(cell)) {
    const instant = Date.parse(cell);
    return Number.isNaN(instant) ? null : new Date(instant).toISOString();
  }
  const split = /^(.+?)[T ]+(\d{1,2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:\s*[AaPp]\.?[Mm]\.?)?)$/.exec(
    cell,
  );
  if (!split) return null;
  const date = readDateCell(split[1] as string, order);
  const time = readTimeCell(split[2] as string);
  if (date === null || time === null) return null;
  const seconds = /:(\d{2}):(\d{2})/.exec(split[2] as string)?.[2] ?? "00";
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const [h, min] = time.split(":").map(Number) as [number, number];
  const wall = Date.UTC(y, m - 1, d, h, min, Number(seconds));
  // The wall clock less the zone's offset there; once more where the offset changes between.
  let instant = wall - zoneOffsetMinutes(timeZone, wall) * 60_000;
  instant = wall - zoneOffsetMinutes(timeZone, instant) * 60_000;
  return new Date(instant).toISOString();
}

/** A number cell as plain digits a `readRow()` takes, by the decimal mark; the text as it is when it is not one. */
export function readNumberCell(text: string, decimal: DecimalMark | null): string {
  let cell = text.trim().replace(/[\s ']/g, "");
  if (decimal === "comma") {
    if (/^[+-]?\d{1,3}(\.\d{3})+(,\d+)?$/.test(cell)) cell = cell.replace(/\./g, "");
    cell = cell.replace(",", ".");
  } else if (/^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(cell)) {
    cell = cell.replace(/,/g, "");
  }
  return cell;
}

/** A measurement's kind as a file names it ("Upper arm"), or the text as it is. */
function measurementKindCell(text: string): string {
  const name = text
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, "");
  return BUILT_IN_MEASUREMENT_KINDS.find((key) => key.toLowerCase() === name) ?? text.trim();
}

/** A reading's unit as a file writes it, matched to one this app converts. */
const MEASUREMENT_UNITS: Record<string, string> = {
  cm: "cm",
  mm: "mm",
  m: "m",
  in: "in",
  inch: "in",
  inches: "in",
  '"': "in",
  kg: "kg",
  lb: "lb",
  lbs: "lb",
  st: "st",
  g: "g",
  "%": "percent",
  percent: "percent",
  kcal: "kcal",
  kj: "kj",
  c: "c",
  "°c": "c",
  f: "f",
  "°f": "f",
  "mg/dl": "mgdl",
  mgdl: "mgdl",
  "mmol/l": "mmoll",
  mmoll: "mmoll",
  bpm: "bpm",
  mmhg: "mmHg",
  count: "count",
  steps: "count",
};

/**
 * A built-in reading's numbers in its stored unit, from the unit its file
 * names. Null when the unit cannot be the kind's.
 */
function toStoredReading(
  kind: string,
  unit: string,
  values: (number | null)[],
): (number | null)[] | null {
  if (!(BUILT_IN_MEASUREMENT_KINDS as readonly string[]).includes(kind)) return null;
  const stored = measurementKind(kind as Parameters<typeof measurementKind>[0]).storedUnit;
  const from = MEASUREMENT_UNITS[unit.trim().toLowerCase()] ?? unit.trim();
  if (from === stored) return values;
  const each = (f: (value: number) => number) => values.map((v) => (v === null ? null : f(v)));
  if (stored === "cm" && ["mm", "m", "in"].includes(from)) {
    return each((v) => convert(v, from as Unit, "cm"));
  }
  if (stored === "kg" && ["lb", "st", "g"].includes(from)) {
    return each((v) => convert(v, from as Unit, "kg"));
  }
  if (stored === "kcal" && from === "kj") return each((v) => convert(v, "kj", "kcal"));
  if (stored === "c" && from === "f") {
    return each((v) => convertTemperature(v, "f" as TemperatureUnit, "c" as TemperatureUnit));
  }
  if (stored === "mgdl" && from === "mmoll") {
    return each((v) => convertGlucose(v, "mmoll" as GlucoseUnit, "mgdl" as GlucoseUnit));
  }
  return null;
}

/** A mapped file's rows, as `readImported()` reads each one. */
export type ImportPlan = {
  readonly kind: TransferFile;
  readonly answers: ImportAnswers;
  readonly timeZone: string;
  /** The header the mapped cells are read under: this app's names. */
  readonly match: HeaderMatch;
  /** For each of `match`'s columns, the file's column it is read from. */
  readonly from: readonly number[];
};

/**
 * The plan for reading a file's rows by the member's mapping. A diary with
 * no food takes each row's meal as its food, and one with no amount or unit
 * is a serving a row; a foods file with no ID numbers its rows, and one with
 * no basis is per serving.
 */
export function planImport(
  kind: TransferFile,
  answers: ImportAnswers,
  timeZone: string,
): ImportPlan {
  const header: string[] = [];
  const from: number[] = [];
  answers.columns.forEach((field, index) => {
    if (field === null) return;
    header.push(field);
    from.push(index);
  });
  const add = (name: string, source: number) => {
    if (!header.includes(name)) {
      header.push(name);
      from.push(source);
    }
  };
  if (kind === "diary") {
    const meal = answers.columns.indexOf("meal");
    if (!header.includes("food") && meal >= 0) add("food", meal);
    add("amount", AMOUNT_ONE);
    add("unit", UNIT_SERVING);
  }
  if (kind === "exercises") add("id", ROW_NUMBER);
  // An activity's energy with nothing to say where it came from was typed (§74.1).
  if (kind === "activities" && header.includes("energy_kcal")) {
    add("energy_source", SOURCE_TYPED);
  }
  if (kind === "foods") {
    add("id", ROW_NUMBER);
    add("basis_amount", AMOUNT_ONE);
    add("basis_unit", UNIT_COUNT);
    if (!header.includes("basis_label") && !answers.columns.includes("basis_unit")) {
      add("basis_label", UNIT_SERVING);
      add("basis_plural", UNIT_SERVINGS);
    }
  }
  return { kind, answers, timeZone, match: matchHeader(kind, header), from };
}

/** Sources that are not a column of the file: a value filled in for every row. */
const AMOUNT_ONE = -1;
const UNIT_SERVING = -2;
const UNIT_COUNT = -3;
const ROW_NUMBER = -4;
const UNIT_SERVINGS = -5;
const SOURCE_TYPED = -6;

/** Columns of a number of seconds, which a file may write as `1:02:03` or `12:30`. */
const SECONDS_COLUMNS = new Set([
  "seconds",
  "workout_seconds",
  "moving_seconds",
  "elapsed_seconds",
]);

/** A clock's length (`h:mm:ss` or `m:ss`) as seconds, or null when the text is not one. */
export function readClockSeconds(text: string): number | null {
  const parts = /^(?:(\d+):)?(\d{1,2}):(\d{2}(?:\.\d+)?)$/.exec(text.trim());
  if (!parts) return null;
  const [hours, minutes, seconds] = [Number(parts[1] ?? 0), Number(parts[2]), Number(parts[3])];
  if (minutes > 59 && parts[1] !== undefined) return null;
  if (seconds >= 60) return null;
  return hours * 3600 + minutes * 60 + seconds;
}

const STORED_FIELD_UNIT: Record<string, Unit> = {
  energy_kcal: "kcal",
  weight_kg: "kg",
  amount_ml: "ml",
  distance_m: "m",
};

export type ImportedRow<F extends TransferFile> =
  | { ok: true; row: TransferRow<F> }
  | { ok: false; reason: BadReason };

/**
 * One record of the file as this app's row, by the plan, or why it cannot
 * be one. `line` is its place in the file, for a foods file with no IDs.
 */
export function readImported<F extends TransferFile>(
  plan: ImportPlan & { kind: F },
  record: readonly string[],
  line: number,
): ImportedRow<F> {
  const { answers } = plan;
  const cells: string[] = [];
  for (let i = 0; i < plan.from.length; i++) {
    const source = plan.from[i] as number;
    const column = plan.match.columns[i];
    if (!column) {
      cells.push("");
      continue;
    }
    if (source === AMOUNT_ONE) cells.push("1");
    else if (source === UNIT_SERVING) cells.push("serving");
    else if (source === UNIT_SERVINGS) cells.push("servings");
    else if (source === UNIT_COUNT) cells.push("count");
    else if (source === ROW_NUMBER) cells.push(String(line));
    else if (source === SOURCE_TYPED) cells.push("typed");
    else {
      const raw = record[source] ?? "";
      if (raw.trim() === "") {
        cells.push("");
        continue;
      }
      switch (column.type) {
        case "date": {
          const date = readDateCell(raw, answers.dateOrder);
          if (date === null) return { ok: false, reason: { why: "date" } };
          cells.push(date);
          break;
        }
        case "time": {
          const time = readTimeCell(raw);
          if (time === null) return { ok: false, reason: { why: "range", field: column.name } };
          cells.push(time);
          break;
        }
        case "timestamp": {
          const moment = readMomentCell(raw, answers.dateOrder, plan.timeZone);
          if (moment === null) return { ok: false, reason: { why: "range", field: column.name } };
          cells.push(moment);
          break;
        }
        case "number": {
          const clock = SECONDS_COLUMNS.has(column.name) ? readClockSeconds(raw) : null;
          const text = clock !== null ? String(clock) : readNumberCell(raw, answers.decimal);
          const unit = answers.units[column.name] as Unit | undefined;
          const stored = STORED_FIELD_UNIT[column.name];
          if (unit && stored && unit !== stored && Number.isFinite(Number(text)) && text !== "") {
            cells.push(String(convert(Number(text), unit, stored)));
          } else cells.push(text);
          break;
        }
        default:
          if (column.name === "set_kind" && plan.kind === "workouts") {
            const kind = answers.setKinds[raw.trim()] ?? setKindOfWord(raw);
            if (kind === null) return { ok: false, reason: { why: "range", field: "set_kind" } };
            cells.push(kind);
          } else if (column.name === "sport" && plan.kind === "activities") {
            cells.push(sportFromWord(raw));
          } else {
            cells.push(
              column.name === "kind" && plan.kind === "measurements"
                ? measurementKindCell(raw)
                : raw,
            );
          }
      }
    }
  }
  if (plan.kind === "activities") {
    // A source filled in for a typed energy goes only with an energy.
    const source = plan.from.indexOf(SOURCE_TYPED);
    const energy = plan.match.columns.findIndex((c) => c?.name === "energy_kcal");
    if (source >= 0 && energy >= 0 && (cells[energy] ?? "") === "") cells[source] = "";
  }
  if (plan.kind === "measurements") {
    const fixed = storedReadingCells(plan.match, cells);
    if (fixed !== null && "reason" in fixed) return { ok: false, reason: fixed.reason };
  }
  const read = readRow(plan.match as HeaderMatch & { file: F }, cells);
  if (read.ok) return { ok: true, row: read.row };
  return { ok: false, reason: badReasonOf(read.issues) };
}

/**
 * A built-in reading named in another unit (`waist` in inches) brought to
 * its stored unit, in place, so the row reads as this app writes it.
 */
function storedReadingCells(
  match: HeaderMatch,
  cells: string[],
): null | { reason: BadReason } | { done: true } {
  const at = (name: string) => match.columns.findIndex((c) => c?.name === name);
  const [kindAt, unitAt, valueAt, value2At] = [at("kind"), at("unit"), at("value"), at("value2")];
  if (kindAt < 0 || unitAt < 0) return null;
  const kind = cells[kindAt] ?? "";
  const unit = (cells[unitAt] ?? "").trim();
  if (unit === "" || !(BUILT_IN_MEASUREMENT_KINDS as readonly string[]).includes(kind)) return null;
  const number = (i: number) => (i < 0 || (cells[i] ?? "") === "" ? null : Number(cells[i]));
  const values = [number(valueAt), number(value2At)];
  if (values.some((v) => v !== null && !Number.isFinite(v))) return null;
  const stored = toStoredReading(kind, unit, values);
  if (stored === null) return { reason: { why: "range", field: "unit" } };
  const definition = measurementKind(kind as Parameters<typeof measurementKind>[0]);
  cells[unitAt] = definition.storedUnit;
  if (valueAt >= 0 && stored[0] !== null) cells[valueAt] = String(stored[0]);
  if (value2At >= 0 && stored[1] !== null) cells[value2At] = String(stored[1]);
  return { done: true };
}

// ---------------------------------------------------------------------------
// The API (§31, T2.14). The screens (T2.21) word and format these.

/** Where an import stands, as the Import screen lists it (§31.1). */
export const ImportStatus = z.enum([
  "reading",
  "mapping",
  "review",
  "importing",
  "done",
  "failed",
  "cancelled",
  "undoing",
  "undone",
]);
export type ImportStatus = z.infer<typeof ImportStatus>;

/** The statuses of an import that is not finished: a member has one at a time (§18.7). */
export const OPEN_IMPORT_STATUSES: readonly ImportStatus[] = [
  "reading",
  "mapping",
  "review",
  "importing",
  "undoing",
];

export const ImportSummary = z.object({
  id: Id,
  fileName: z.string(),
  kind: TransferFileSchema,
  createdAt: Timestamp,
  status: ImportStatus,
  /** How far a job at work has got, for importing and undoing. */
  progress: z.object({ done: z.number().int(), total: z.number().int() }).nullable(),
  /** A review left for seven days and cancelled (§31.4). */
  expired: z.boolean(),
});
export type ImportSummary = z.infer<typeof ImportSummary>;

export const ImportsResponse = z.object({ imports: z.array(ImportSummary) });
export type ImportsResponse = z.infer<typeof ImportsResponse>;

/** `POST /imports`: a file already uploaded as an asset of kind `import`, and what it holds. */
export const CreateImportRequest = z
  .object({
    id: Id,
    assetId: Id,
    kind: TransferFileSchema,
    fileName: Name,
  })
  .strict();
export type CreateImportRequest = z.infer<typeof CreateImportRequest>;

/** `POST /imports/:id/start`: what the member chose at review (§31.4). */
export const StartImportRequest = z
  .object({
    addToExisting: z.boolean(),
    from: LocalDate.nullable(),
    to: LocalDate.nullable(),
    makeFoods: z.boolean(),
  })
  .strict()
  .refine((r) => r.from === null || r.to === null || r.from <= r.to, {
    message: "The range ends before it starts",
    path: ["to"],
  });
export type StartImportRequest = z.infer<typeof StartImportRequest>;

/** `POST /imports/:id/undo`: the undo job's ID, from the client. */
export const UndoImportRequest = z.object({ id: Id }).strict();
export type UndoImportRequest = z.infer<typeof UndoImportRequest>;

/** What review shows (§31.4), less what the phone words and formats itself. */
export const ReviewView = z.object({
  counts: z.array(z.object({ label: z.string(), rows: z.number().int() })),
  first: LocalDate.nullable(),
  last: LocalDate.nullable(),
  days: z.number().int(),
  /** The first ten rows as they will be stored, in stored units: this app's rows (`TransferRow`). */
  sample: z.array(z.unknown()),
  bad: z.object({
    count: z.number().int(),
    first: z.array(z.object({ line: z.number().int(), reason: BadReasonSchema })),
  }),
  existingDays: z.number().int(),
  distinctFoods: z.number().int().nullable(),
  rowsByDay: z.array(z.tuple([LocalDate, z.number().int()])),
  keptUntil: LocalDate,
});
export type ReviewView = z.infer<typeof ReviewView>;

/** An import past review: writing, its result, and undoing it (§31.5, §31.6). */
export const ImportJobView = z.discriminatedUnion("state", [
  z.object({
    state: z.literal("importing"),
    written: z.number().int(),
    total: z.number().int(),
    stopping: z.boolean(),
  }),
  z.object({
    state: z.literal("done"),
    stopped: z.boolean(),
    written: z.number().int(),
    skippedExisting: z.number().int(),
    skippedRange: z.number().int(),
    bad: z.number().int(),
    foodsMade: z.number().int(),
    /** Exercises a workout file made the member's own (§74.2). */
    exercisesMade: z.number().int(),
    first: LocalDate.nullable(),
    last: LocalDate.nullable(),
  }),
  z.object({
    state: z.literal("failed"),
    /** The code the job ended with (`file_gone`, `unreadable`, `too_many_rows`, `empty`, `stuck`, ...). */
    failure: z.string(),
    written: z.number().int(),
    fileKeptUntil: LocalDate.nullable(),
  }),
  z.object({
    state: z.literal("undoing"),
    removed: z.number().int(),
    total: z.number().int(),
  }),
  z.object({
    state: z.literal("undone"),
    removed: z.number().int(),
    kept: z.number().int(),
    fileKeptUntil: LocalDate.nullable(),
  }),
  z.object({ state: z.literal("cancelled") }),
]);
export type ImportJobView = z.infer<typeof ImportJobView>;

/** `GET /imports/:id`: an import at the step it is on. */
export const ImportDetail = z.object({
  import: ImportSummary,
  /** The file it reads, an asset of kind `import`: "Import it again" starts a new import of it (§31.6). */
  fileId: Id,
  /** While it waits for its mapping. */
  mapping: MappingView.extend({ mealTypeRoom: z.number().int() }).nullable(),
  /** While a workout file waits for its exercise names to be answered (§74.2). */
  exerciseNames: z.array(ExerciseNameView).nullable(),
  /** While it waits for review. */
  review: ReviewView.nullable(),
  /** Once review is past, or it ended. */
  job: ImportJobView.nullable(),
});
export type ImportDetail = z.infer<typeof ImportDetail>;

// ---------------------------------------------------------------------------
// Saved mappings (§8.2, feature spec §31.3): the install's, made by the owner or an admin.

/** At most this many saved mappings in the install. */
export const SAVED_MAPPINGS_MAX = 50;

/** A saved mapping: header pairs and the answers, and no value from any file. */
export const SavedMapping = z
  .object({
    id: Id,
    name: Name.max(60),
    kind: TransferFileSchema,
    /** A header as a file names it, and this app's column it is mapped to. */
    columns: z.array(z.tuple([z.string().max(200), z.string().max(60)])).max(200),
    dateOrder: DateOrder.nullable(),
    decimal: DecimalMark.nullable(),
    units: z.record(z.string(), z.string()),
  })
  .strict();
export type SavedMapping = z.infer<typeof SavedMapping>;

export const SavedMappingsResponse = z.object({ mappings: z.array(SavedMapping) });
export const SavedMappingResponse = z.object({ mapping: SavedMapping });
export type SavedMappingResponse = z.infer<typeof SavedMappingResponse>;
export type SavedMappingsResponse = z.infer<typeof SavedMappingsResponse>;

/** `PATCH /admin/import-mappings/:id`: a new name. */
export const RenameSavedMappingRequest = z.object({ name: Name.max(60) }).strict();
export type RenameSavedMappingRequest = z.infer<typeof RenameSavedMappingRequest>;
