import { z } from "zod";
import {
  FAST_MAX_HOURS,
  FAST_TARGET_HOURS,
  MindfulKind,
  MindfulMinutes,
  MoodLevel,
  MoodTags,
  minutesBetween,
  SLEEP_SESSION_MAX_HOURS,
  SleepStages,
} from "./checkin";
import { csvRecord, guardText, unguardText } from "./csv";
import { LocalDate, LocalTime } from "./dates";
import {
  BodyFatMethod,
  BuiltInMeasurementKind,
  checkCustomReading,
  checkReading,
  measurementKind,
} from "./measurements";
import { type BuiltInNutrientKey, NUTRIENTS, NutrientAmounts } from "./nutrients";
import { LIMITS, Name, Note, Timestamp } from "./primitives";

/*
 * This app's own CSV format (Phase 2 plan §7.4 and §8.1; built in T2.4): what
 * every download and the whole-profile export write, and what the importers
 * read. One file per kind of thing, a header row of this project's own names
 * in plain English, ISO dates, stored units named in the header where a
 * column has one, and full precision.
 *
 * A column is found by its name, never by its place, so a file may hold the
 * columns in any order and leave out any that is not required. A header name
 * is matched with case and surrounding space ignored. Mapping another
 * product's headers to these names is the importer's (T2.14), not this file's.
 *
 * A row here is a typed object whose fields are the columns' names in
 * camelCase (`amount_ml` is `amountMl`), with the nutrient columns gathered
 * into `nutrients`. A file's IDs are references within the files of one
 * export (a diary row's `food_id` names a row of `foods`), never the ID a
 * row is stored under: an importer makes its own.
 */

export const TRANSFER_FILES = [
  "diary",
  "water",
  "weight",
  "measurements",
  "sleep",
  "mood",
  "fasts",
  "mindfulness",
  "foods",
] as const;
export const TransferFile = z.enum(TRANSFER_FILES);
export type TransferFile = z.infer<typeof TransferFile>;

/**
 * What a cell holds. `json` is a list or an object written as JSON, for the
 * few columns whose value has parts (a night's stages, a food's portions).
 */
export type ColumnType = "date" | "time" | "timestamp" | "number" | "text" | "json";

export type TransferColumn = {
  readonly name: string;
  readonly type: ColumnType;
  readonly required: boolean;
  /** For a nutrient column, the nutrient. */
  readonly nutrient?: BuiltInNutrientKey;
};

function column(name: string, type: ColumnType, required = false): TransferColumn {
  return { name, type, required };
}

/** `saturatedFat` as `saturated_fat`, `vitaminB12` as `vitamin_b12`. */
function snake(key: string): string {
  return key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
}

/** `amount_ml` as `amountMl`. */
function camel(name: string): string {
  return name.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}

/** A nutrient's column: its key and its unit, `energy_kcal`, `sodium_mg`, `vitamin_b12_ug`. */
export function nutrientColumnName(key: BuiltInNutrientKey): string {
  const definition = NUTRIENTS.find((n) => n.key === key);
  if (!definition) throw new RangeError(`Not a nutrient: ${key}`);
  return `${snake(key)}_${definition.unit}`;
}

/** A column for each built-in nutrient, energy required. */
const NUTRIENT_COLUMNS: TransferColumn[] = NUTRIENTS.map((n) => ({
  name: nutrientColumnName(n.key),
  type: "number",
  required: n.key === "energy",
  nutrient: n.key,
}));

/** Every file's columns, in the order they are written. */
export const TRANSFER_COLUMNS: Record<TransferFile, readonly TransferColumn[]> = {
  diary: [
    column("date", "date", true),
    column("meal", "text", true),
    column("food", "text", true),
    column("brand", "text"),
    column("amount", "number", true),
    column("unit", "text", true),
    column("food_id", "text"),
    column("from_meal", "text"),
    column("meal_servings", "number"),
    column("logged_at", "timestamp"),
    column("note", "text"),
    ...NUTRIENT_COLUMNS,
  ],
  water: [
    column("date", "date", true),
    column("amount_ml", "number", true),
    column("logged_at", "timestamp"),
  ],
  weight: [column("date", "date", true), column("weight_kg", "number", true)],
  measurements: [
    column("date", "date", true),
    column("time", "time"),
    column("kind", "text"),
    column("category", "text"),
    column("unit", "text"),
    column("value", "number"),
    column("value2", "number"),
    column("text", "text"),
    column("method", "text"),
    column("note", "text"),
  ],
  sleep: [
    column("date", "date", true),
    column("started_at", "timestamp", true),
    column("ended_at", "timestamp", true),
    column("asleep_minutes", "number"),
    column("awake_minutes", "number"),
    column("light_minutes", "number"),
    column("deep_minutes", "number"),
    column("rem_minutes", "number"),
    column("stages", "json"),
    column("note", "text"),
  ],
  mood: [
    column("date", "date", true),
    column("time", "time", true),
    column("mood", "number"),
    column("energy", "number"),
    column("tags", "json"),
    column("note", "text"),
  ],
  fasts: [
    column("date", "date", true),
    column("started_at", "timestamp", true),
    column("ended_at", "timestamp"),
    column("target_hours", "number"),
    column("note", "text"),
  ],
  mindfulness: [
    column("date", "date", true),
    column("time", "time", true),
    column("minutes", "number", true),
    column("kind", "text", true),
    column("note", "text"),
  ],
  foods: [
    column("id", "text", true),
    column("name", "text", true),
    column("brand", "text"),
    column("barcode", "text"),
    column("basis_amount", "number", true),
    column("basis_unit", "text", true),
    column("basis_label", "text"),
    column("basis_plural", "text"),
    column("portions", "json"),
    column("note", "text"),
    ...NUTRIENT_COLUMNS,
  ],
};

/** A file's header row. */
export function transferHeader(file: TransferFile): string[] {
  return TRANSFER_COLUMNS[file].map((c) => c.name);
}

/** Every column name of every file, each once, sorted: this app's own names. */
export function transferColumnNames(): string[] {
  return [...new Set(TRANSFER_FILES.flatMap(transferHeader))].sort();
}

// ---------------------------------------------------------------------------
// Rows.

/** A reference to a row of another file of the same export. */
const Reference = z.string().trim().min(1).max(100);

/** The nutrients of a row: energy required, each within a food's limit. */
const RowNutrients = NutrientAmounts.refine(
  (amounts) => typeof amounts.energy === "number",
  "Energy is needed",
).refine(
  (amounts) => Object.values(amounts).every((value) => value <= LIMITS.nutrientAmount),
  "That is more than any food has",
);

const Positive = (max: number) => z.number().positive("Must be more than 0").max(max);
const Minutes = z
  .number()
  .nonnegative()
  .max(SLEEP_SESSION_MAX_HOURS * 60);

export const DiaryRow = z
  .object({
    date: LocalDate,
    meal: Name,
    food: Name,
    brand: Name.nullable(),
    amount: Positive(LIMITS.loggedAmount),
    /** A unit (`g`, `cup`), a portion's name or a counted food's label, as the entry was logged. */
    unit: Name,
    foodId: Reference.nullable(),
    /** The meal it was logged from, and how many servings, for a meal's rows to show together. */
    fromMeal: Name.nullable(),
    mealServings: Positive(LIMITS.mealServings).nullable(),
    loggedAt: Timestamp.nullable(),
    note: Note.nullable(),
    /** What the entry comes to, not per basis. */
    nutrients: RowNutrients,
  })
  .strict()
  .refine((row) => (row.fromMeal === null) === (row.mealServings === null), {
    message: "A meal's name and its servings go together",
    path: ["mealServings"],
  });
export type DiaryRow = z.infer<typeof DiaryRow>;

export const WaterRow = z
  .object({
    date: LocalDate,
    amountMl: Positive(LIMITS.waterEntryMl),
    loggedAt: Timestamp.nullable(),
  })
  .strict();
export type WaterRow = z.infer<typeof WaterRow>;

export const WeightRow = z
  .object({
    date: LocalDate,
    weightKg: z.number().min(LIMITS.weightKg.min).max(LIMITS.weightKg.max),
  })
  .strict();
export type WeightRow = z.infer<typeof WeightRow>;

/** The field a reading's problem concerns. */
function readingField(problem: string): "value" | "value2" | "text" | "method" {
  if (problem.startsWith("value2") || problem === "pairOrder") return "value2";
  if (problem.startsWith("text")) return "text";
  if (problem.startsWith("method")) return "method";
  return "value";
}

/**
 * A reading. A built-in one names its `kind`, its value in the kind's stored
 * unit (`unit`, when given, must be that unit's name); a reading in a member's
 * own category names the `category` and its `unit` label instead, and holds
 * a number or a text.
 */
export const MeasurementRow = z
  .object({
    date: LocalDate,
    time: LocalTime.nullable(),
    kind: BuiltInMeasurementKind.nullable(),
    category: Name.nullable(),
    unit: z.string().trim().max(LIMITS.customUnitLength).nullable(),
    value: z.number().nullable(),
    value2: z.number().nullable(),
    text: Note.nullable(),
    method: BodyFatMethod.nullable(),
    note: Note.nullable(),
  })
  .strict()
  .superRefine((row, ctx) => {
    if ((row.kind === null) === (row.category === null)) {
      ctx.addIssue({
        code: "custom",
        message: "A reading names a kind or a category, not both",
        path: ["kind"],
      });
      return;
    }
    const values = { value: row.value, value2: row.value2, text: row.text, method: row.method };
    if (row.kind !== null) {
      for (const problem of checkReading(row.kind, values)) {
        ctx.addIssue({ code: "custom", message: problem, path: [readingField(problem)] });
      }
      const stored = measurementKind(row.kind).storedUnit;
      if (row.unit !== null && row.unit !== stored) {
        ctx.addIssue({ code: "custom", message: `Stored in ${stored}`, path: ["unit"] });
      }
    } else {
      const valueType = row.text !== null ? "text" : "number";
      for (const problem of checkCustomReading(valueType, values)) {
        ctx.addIssue({ code: "custom", message: problem, path: [readingField(problem)] });
      }
    }
  });
export type MeasurementRow = z.infer<typeof MeasurementRow>;

export const SleepRow = z
  .object({
    /** The day the member woke. */
    date: LocalDate,
    startedAt: Timestamp,
    endedAt: Timestamp,
    asleepMinutes: Minutes.nullable(),
    awakeMinutes: Minutes.nullable(),
    lightMinutes: Minutes.nullable(),
    deepMinutes: Minutes.nullable(),
    remMinutes: Minutes.nullable(),
    stages: SleepStages.nullable(),
    note: Note.nullable(),
  })
  .strict()
  .superRefine((row, ctx) => {
    const length = minutesBetween(row.startedAt, row.endedAt);
    if (!(length > 0) || length > SLEEP_SESSION_MAX_HOURS * 60) {
      ctx.addIssue({
        code: "custom",
        message: "Must end after it starts, within a day",
        path: ["endedAt"],
      });
      return;
    }
    for (const field of [
      "asleepMinutes",
      "awakeMinutes",
      "lightMinutes",
      "deepMinutes",
      "remMinutes",
    ] as const) {
      const minutes = row[field];
      if (minutes !== null && minutes > length) {
        ctx.addIssue({ code: "custom", message: "More than the session", path: [field] });
      }
    }
  });
export type SleepRow = z.infer<typeof SleepRow>;

export const MoodRow = z
  .object({
    date: LocalDate,
    time: LocalTime,
    mood: MoodLevel.nullable(),
    energy: MoodLevel.nullable(),
    tags: MoodTags.nullable(),
    note: Note.nullable(),
  })
  .strict()
  .refine(
    (row) =>
      row.mood !== null ||
      row.energy !== null ||
      (row.tags?.length ?? 0) > 0 ||
      (row.note ?? "") !== "",
    { message: "A mood entry needs a mood, an energy level, a tag or a note", path: ["mood"] },
  );
export type MoodRow = z.infer<typeof MoodRow>;

export const FastRow = z
  .object({
    /** The day it started. */
    date: LocalDate,
    startedAt: Timestamp,
    endedAt: Timestamp.nullable(),
    targetHours: z.number().min(FAST_TARGET_HOURS[0]).max(FAST_TARGET_HOURS[1]).nullable(),
    note: Note.nullable(),
  })
  .strict()
  .refine(
    (row) => {
      if (row.endedAt === null) return true;
      const minutes = minutesBetween(row.startedAt, row.endedAt);
      return minutes > 0 && minutes <= FAST_MAX_HOURS * 60;
    },
    {
      message: "Must end after it starts, within 30 days",
      path: ["endedAt"],
    },
  );
export type FastRow = z.infer<typeof FastRow>;

export const MindfulnessRow = z
  .object({
    date: LocalDate,
    time: LocalTime,
    minutes: MindfulMinutes,
    kind: MindfulKind,
    note: Note.nullable(),
  })
  .strict();
export type MindfulnessRow = z.infer<typeof MindfulnessRow>;

const TransferPortion = z
  .object({
    name: Name,
    plural: Name,
    size: Positive(LIMITS.basisAmount),
    isDefault: z.boolean(),
  })
  .strict();

export const FoodRow = z
  .object({
    id: Reference,
    name: Name,
    brand: Name.nullable(),
    barcode: z.string().regex(/^\d+$/, "Digits only").max(LIMITS.barcodeDigits).nullable(),
    basisAmount: Positive(LIMITS.basisAmount),
    basisUnit: z.enum(["g", "ml", "count"]),
    /** A counted food's name for one and for more than one ("egg", "eggs"). */
    basisLabel: Name.nullable(),
    basisPlural: Name.nullable(),
    portions: z
      .array(TransferPortion)
      .max(LIMITS.portionsPerFood)
      .refine(
        (portions) => portions.filter((p) => p.isDefault).length <= 1,
        "At most one default portion",
      )
      .nullable(),
    note: Note.nullable(),
    /** Per basis. */
    nutrients: RowNutrients,
  })
  .strict()
  .refine(
    (row) => (row.basisUnit === "count") === (row.basisLabel !== null && row.basisPlural !== null),
    {
      message: "A counted food has a label and its plural, and only a counted food",
      path: ["basisLabel"],
    },
  );
export type FoodRow = z.infer<typeof FoodRow>;

/** Each file's row schema. */
export const TRANSFER_ROWS = {
  diary: DiaryRow,
  water: WaterRow,
  weight: WeightRow,
  measurements: MeasurementRow,
  sleep: SleepRow,
  mood: MoodRow,
  fasts: FastRow,
  mindfulness: MindfulnessRow,
  foods: FoodRow,
} as const satisfies Record<TransferFile, z.ZodType>;

/** A row of a file. */
export type TransferRow<F extends TransferFile> = z.infer<(typeof TRANSFER_ROWS)[F]>;

// ---------------------------------------------------------------------------
// Reading.

/**
 * What is wrong with a row, as a word an importer can explain (T2.14):
 * a cell that is not a number or not JSON, a required value missing, text
 * too long, or a value the row's rules refuse.
 */
export type TransferIssueCode = "notNumber" | "notJson" | "missing" | "tooLong" | "invalid";

/** What one thing wrong with a row is, by the column it concerns (null for the row as a whole). */
export type TransferIssue = { column: string | null; message: string; code: TransferIssueCode };

/** How a file's header row matched its columns. */
export type HeaderMatch = {
  file: TransferFile;
  /** The column each header cell is, or null for one this file does not have. */
  columns: (TransferColumn | null)[];
  /** Required columns the header lacks. */
  missing: string[];
  /** Header cells that are not this file's columns. They are not read. */
  unknown: string[];
  /** Columns named twice. */
  duplicate: string[];
  /** Whether rows can be read: nothing required is missing and nothing is named twice. */
  ok: boolean;
};

const normal = (name: string) => name.trim().toLowerCase();

/** Matches a header row to a file's columns, by name alone. */
export function matchHeader(file: TransferFile, header: readonly string[]): HeaderMatch {
  const byName = new Map(TRANSFER_COLUMNS[file].map((c) => [c.name, c]));
  const seen = new Set<string>();
  const duplicate: string[] = [];
  const unknown: string[] = [];
  const columns = header.map((cell) => {
    const name = normal(cell);
    const found = byName.get(name) ?? null;
    if (found === null) unknown.push(cell);
    else if (seen.has(name)) duplicate.push(name);
    else seen.add(name);
    return found;
  });
  const missing = TRANSFER_COLUMNS[file]
    .filter((c) => c.required && !seen.has(c.name))
    .map((c) => c.name);
  return {
    file,
    columns,
    missing,
    unknown,
    duplicate,
    ok: missing.length === 0 && duplicate.length === 0,
  };
}

const NUMBER = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;

type Cell =
  | { ok: true; value: unknown }
  | { ok: false; message: string; code: "notNumber" | "notJson" };

function decodeCell(type: ColumnType, raw: string): Cell {
  if (type === "text") {
    return { ok: true, value: raw === "" ? null : unguardText(raw) };
  }
  const cell = raw.trim();
  if (cell === "") return { ok: true, value: null };
  switch (type) {
    case "number": {
      if (!NUMBER.test(cell)) return { ok: false, message: "Not a number", code: "notNumber" };
      const value = Number(cell);
      return Number.isFinite(value)
        ? { ok: true, value }
        : { ok: false, message: "Not a number", code: "notNumber" };
    }
    case "json":
      try {
        return { ok: true, value: JSON.parse(cell) };
      } catch {
        return { ok: false, message: "Not JSON", code: "notJson" };
      }
    default:
      return { ok: true, value: cell };
  }
}

export type RowResult<F extends TransferFile> =
  | { ok: true; row: TransferRow<F> }
  | { ok: false; issues: TransferIssue[] };

/**
 * One record of a file as its typed row, or every reason it cannot be one,
 * by column. Cells past the header's end are ignored; a record shorter than
 * the header has its missing cells empty.
 */
export function readRow<F extends TransferFile>(
  match: HeaderMatch & { file: F },
  cells: readonly string[],
): RowResult<F> {
  if (!match.ok) throw new Error("The header does not match its file");
  const issues: TransferIssue[] = [];
  const row: Record<string, unknown> = {};
  const nutrients: Record<string, number> = {};
  const columns = TRANSFER_COLUMNS[match.file];
  for (const c of columns) if (!c.nutrient) row[camel(c.name)] = null;
  if (columns.some((c) => c.nutrient)) row.nutrients = nutrients;
  match.columns.forEach((c, index) => {
    if (c === null) return;
    const cell = decodeCell(c.type, cells[index] ?? "");
    if (!cell.ok) issues.push({ column: c.name, message: cell.message, code: cell.code });
    else if (c.nutrient) {
      if (cell.value !== null) nutrients[c.nutrient] = cell.value as number;
    } else row[camel(c.name)] = cell.value;
  });
  if (issues.length > 0) return { ok: false, issues };
  const parsed = TRANSFER_ROWS[match.file].safeParse(row);
  if (parsed.success) return { ok: true, row: parsed.data as TransferRow<F> };
  return {
    ok: false,
    issues: parsed.error.issues.map((issue) => ({
      column: columnOf(match.file, issue.path),
      message: issue.message,
      code: issueCode(issue, row),
    })),
  };
}

/** What kind of problem a schema issue is, for an importer to explain. */
function issueCode(
  issue: { code: string; path: readonly PropertyKey[]; origin?: unknown; message: string },
  row: Record<string, unknown>,
): TransferIssueCode {
  const [field] = issue.path;
  if (issue.code === "too_big" && issue.origin === "string") return "tooLong";
  if (issue.code === "invalid_type" && typeof field === "string" && row[field] === null) {
    return "missing";
  }
  if (field === "nutrients" && issue.path.length === 1 && issue.message === "Energy is needed") {
    return "missing";
  }
  // A reading's own rules name a value it lacks this way (`valueNeeded`, `value2Needed`).
  if (issue.code === "custom" && /Needed$/.test(issue.message)) return "missing";
  return "invalid";
}

/** The column a schema issue concerns, from its path. */
function columnOf(file: TransferFile, path: readonly PropertyKey[]): string | null {
  const [field, key] = path;
  if (field === undefined) return null;
  if (field === "nutrients") {
    // A refinement over all the nutrients (energy missing) has no key: it concerns energy.
    const found =
      typeof key === "string" ? TRANSFER_COLUMNS[file].find((c) => c.nutrient === key) : undefined;
    return found ? found.name : nutrientColumnName("energy");
  }
  const found = TRANSFER_COLUMNS[file].find((c) => camel(c.name) === field);
  return found ? found.name : null;
}

// ---------------------------------------------------------------------------
// Writing.

function encodeCell(type: ColumnType, value: unknown): string {
  if (value === null || value === undefined) return "";
  switch (type) {
    case "number":
      // The shortest text that reads back as the same number: full precision, nothing rounded.
      return String(value);
    case "text":
      return guardText(String(value));
    case "json":
      return JSON.stringify(value);
    default:
      return String(value);
  }
}

/** A row as its file's cells, in the header's order. */
export function writeRow<F extends TransferFile>(file: F, row: TransferRow<F>): string[] {
  const fields = row as Record<string, unknown>;
  const nutrients = (fields.nutrients ?? {}) as Record<string, number | undefined>;
  return TRANSFER_COLUMNS[file].map((c) =>
    encodeCell(c.type, c.nutrient ? nutrients[c.nutrient] : fields[camel(c.name)]),
  );
}

/** A file's lines, the header first, each ending in CRLF: for writing as a stream. */
export function* transferLines<F extends TransferFile>(
  file: F,
  rows: Iterable<TransferRow<F>>,
): Generator<string> {
  yield csvRecord(transferHeader(file));
  for (const row of rows) yield csvRecord(writeRow(file, row));
}
