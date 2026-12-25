import {
  type BuiltInMeasurementKind,
  type CatalogExerciseSummary,
  type DateOrder,
  type ExerciseNameView,
  type ImportAnswers,
  type ImportDetail,
  type ImportJobView,
  LIMITS,
  type LocalDate,
  type MappingView,
  normalHeader,
  type OwnExercise,
  readDateCell,
  rowsNotFitting,
  type SavedMapping,
  SET_RECORDS,
  type SetKind,
  type Settings,
  TRANSFER_COLUMNS,
  type TransferFile,
  type TransferRow,
  UNIT_FIELDS,
} from "@fitnessflare/schema";
import { strings } from "../../strings";
import { duration, measurementValue, minutesBetween, timeIn, vitalValue } from "../check-in/format";
import { VITALS, type Vital } from "../check-in/types";
import { weightText } from "../today/BreakdownSheet";
import { energyAmount, waterNumber } from "../today/format";
import { distanceText } from "../training/activities/format";
import { clock, distanceAmount, liftAmount } from "../training/format";
import { fieldLabel, type MappingChoice } from "./ImportScreens";
import type {
  ExerciseAnswer,
  ExerciseNames,
  ExerciseOption,
  ImportFailure,
  ImportJob,
  Mapping,
  MappingField,
  MappingQuestion,
  Review,
} from "./types";

/*
 * Importing's answers from the server mapped to what its screens are given,
 * and the member's choices back to requests (T2.21). The server gives stored
 * units, this app's column names and codes; the phone words them.
 */

const t = strings.imports;

/** This app's fields for a kind, named in plain words, for the mapping's pickers. */
export function fieldsOf(kind: TransferFile): MappingField[] {
  return TRANSFER_COLUMNS[kind].map((column) => ({
    name: column.name,
    label: fieldLabel(column.name),
  }));
}

/** A date from the file as each order reads it, "3 April 2026", for the orders it can be. */
export function dateReads(example: string): Partial<Record<DateOrder, string>> {
  const reads: Partial<Record<DateOrder, string>> = {};
  // A year first is never unclear, so only the day and the month are asked about.
  for (const order of ["dmy", "mdy"] as const) {
    const date = readDateCell(example, order);
    if (date !== null) reads[order] = t.dateRead(date);
  }
  return reads;
}

/** A saved mapping applied to a file: its fields by header, its answers, and the headers the file lacks. */
export type Applied = {
  id: string;
  name: string;
  fields: (string | null)[];
  answers: Record<string, string | null>;
  missing: string[];
};

/** Fills the columns and answers from a saved mapping, matching headers as the server does (§31.3). */
export function applySaved(
  view: Pick<MappingView, "columns">,
  saved: SavedMapping,
  kind: TransferFile,
): Applied {
  const names = new Set(TRANSFER_COLUMNS[kind].map((c) => c.name));
  const used = new Set<string>();
  const fields = view.columns.map((column) => {
    const pair = saved.columns.find(
      ([header]) => normalHeader(header) === normalHeader(column.header),
    );
    const field = pair?.[1] ?? null;
    if (field === null || !names.has(field) || used.has(field)) return null;
    used.add(field);
    return field;
  });
  const headers = new Set(view.columns.map((c) => normalHeader(c.header)));
  const answers: Record<string, string | null> = {
    ...(saved.dateOrder ? { dateOrder: saved.dateOrder } : {}),
    ...(saved.decimal ? { decimal: saved.decimal } : {}),
  };
  for (const [field, unit] of Object.entries(saved.units)) answers[`unit:${field}`] = unit;
  return {
    id: saved.id,
    name: saved.name,
    fields,
    answers,
    missing: saved.columns
      .map(([header]) => header)
      .filter((header) => !headers.has(normalHeader(header))),
  };
}

/**
 * What the mapping screen is given. Every unit question of the kind is
 * listed, and the screen asks one only while a column is matched to its
 * field, so a column the member matches by hand is asked about too.
 */
export function toMapping(input: {
  detail: ImportDetail;
  view: NonNullable<ImportDetail["mapping"]>;
  mealTypes: { id: string; name: string }[];
  saved: SavedMapping[];
  applied: Applied | null;
}): Mapping {
  const { detail, view, applied } = input;
  const kind = detail.import.kind;
  const columns = view.columns.map((column, index) => {
    const field = applied ? (applied.fields[index] ?? null) : column.field;
    return {
      header: column.header,
      samples: column.samples,
      field,
      matched: applied ? false : column.matched,
    };
  });
  const questions: MappingQuestion[] = [];
  for (const q of view.questions) {
    if (q.kind === "dateOrder") {
      questions.push({
        kind: "dateOrder",
        example: q.example,
        reads: dateReads(q.example),
        answer: (applied?.answers.dateOrder as DateOrder | undefined) ?? null,
      });
    } else if (q.kind === "decimal") {
      questions.push({
        kind: "decimal",
        example: q.example,
        answer: (applied?.answers.decimal as "point" | "comma" | undefined) ?? null,
      });
    }
  }
  for (const [field, choices] of Object.entries(UNIT_CHOICES[kind] ?? {})) {
    const fromServer = view.questions.find((q) => q.kind === "unit" && q.field === field);
    questions.push({
      kind: "unit",
      field,
      label: fieldLabel(field),
      header: fromServer && fromServer.kind === "unit" ? fromServer.header : field,
      choices: choices.map((unit) => ({ value: unit, label: t.unitNames[unit] ?? unit })),
      answer: applied?.answers[`unit:${field}`] ?? null,
    });
  }
  const needs = view.needs.map((name) => ({ name, label: fieldLabel(name) }));
  return {
    fileName: detail.import.fileName,
    kind,
    columns,
    fields: fieldsOf(kind),
    needs,
    questions,
    mealNames: view.mealNames.map((meal) => ({ ...meal, mealType: meal.mealType })),
    mealTypes: input.mealTypes,
    mealTypeRoom: view.mealTypeRoom,
    totalsOnly: view.totalsOnly,
    setKindNames: view.setKindNames.map((word) => ({ ...word, setKind: null })),
    saved: input.saved
      .filter((s) => s.kind === kind)
      .map((s) => ({ id: s.id, name: s.name, kind: s.kind })),
    applied: applied ? { id: applied.id, name: applied.name, missing: applied.missing } : null,
  };
}

/** The units a column's numbers may be in, as the shared package lists them. */
const UNIT_CHOICES: Partial<Record<TransferFile, Record<string, readonly string[]>>> = UNIT_FIELDS;

/**
 * The member's choices as the request: a unit only for a question that is
 * asked, and each meal name to the meal type chosen.
 */
export function toAnswers(choice: MappingChoice, asked: readonly MappingQuestion[]): ImportAnswers {
  const answer = (key: string) => choice.answers[key] ?? null;
  const units: Record<string, string> = {};
  for (const q of asked) {
    if (q.kind !== "unit") continue;
    const unit = answer(`unit:${q.field}`);
    if (unit) units[q.field] = unit;
  }
  const dateOrder = asked.some((q) => q.kind === "dateOrder") ? answer("dateOrder") : null;
  const decimal = asked.some((q) => q.kind === "decimal") ? answer("decimal") : null;
  return {
    columns: choice.columns,
    dateOrder: dateOrder as ImportAnswers["dateOrder"],
    decimal: decimal as ImportAnswers["decimal"],
    units,
    mealTypes: Object.fromEntries(
      choice.mealNames.flatMap((meal) =>
        meal.mealType === null ? [] : [[meal.name.trim(), meal.mealType]],
      ),
    ),
    setKinds: Object.fromEntries(
      choice.setKindNames.flatMap((word): [string, SetKind][] =>
        word.setKind === null ? [] : [[word.name.trim(), word.setKind]],
      ),
    ),
  };
}

/** A mapping saved for the household: the header pairs and the answers, never a value from the file. */
export function toSavedMapping(input: {
  id: string;
  name: string;
  kind: TransferFile;
  headers: readonly string[];
  choice: MappingChoice;
  asked: readonly MappingQuestion[];
}): SavedMapping {
  const answers = toAnswers(input.choice, input.asked);
  return {
    id: input.id,
    name: input.name,
    kind: input.kind,
    columns: input.headers.flatMap((header, i) => {
      const field = input.choice.columns[i];
      return field ? [[header.slice(0, 200), field] as [string, string]] : [];
    }),
    dateOrder: answers.dateOrder,
    decimal: answers.decimal,
    units: answers.units,
  };
}

// ---------------------------------------------------------------------------
// Review.

type Units = Settings["units"];

const amount = strings.today.amount;

/** A count's label: what the file holds, or for measurements the kind. */
function countLabel(kind: TransferFile, label: string): string {
  if (kind === "workouts" && label === "sets") return t.review.sets;
  if (kind !== "measurements") return t.kinds[kind];
  if (label === "custom") return t.review.customKinds;
  if ((VITALS as readonly string[]).includes(label)) return strings.checkIn.vitals[label as Vital];
  return (strings.checkIn.measurements as Record<string, string>)[label] ?? label;
}

const cell = (date: LocalDate) => strings.today.shortDay(date);

/** A stored row as the sample shows it, in the member's units. */
function sampleRow(
  kind: TransferFile,
  row: Record<string, unknown>,
  units: Units,
  timeZone: string,
): string[] {
  switch (kind) {
    case "diary": {
      const r = row as TransferRow<"diary">;
      return [
        cell(r.date),
        r.meal,
        r.food,
        amount(String(r.amount), r.unit),
        energyAmount(r.nutrients.energy ?? 0, units.energy),
      ];
    }
    case "water": {
      const r = row as TransferRow<"water">;
      return [
        cell(r.date),
        amount(waterNumber(r.amountMl, units.water), strings.units[units.water]),
      ];
    }
    case "weight": {
      const r = row as TransferRow<"weight">;
      return [cell(r.date), weightText(r.weightKg, units.weight)];
    }
    case "measurements": {
      const r = row as TransferRow<"measurements">;
      const checkInUnits = { ...units };
      let value: string;
      let name: string;
      if (r.kind !== null && (VITALS as readonly string[]).includes(r.kind)) {
        name = strings.checkIn.vitals[r.kind as Vital];
        value = vitalValue(
          {
            id: "",
            version: 0,
            vital: r.kind as Vital,
            date: r.date,
            time: r.time ?? "00:00",
            value: r.value ?? 0,
            second: r.value2,
            note: null,
          } as Parameters<typeof vitalValue>[0],
          checkInUnits,
        );
      } else if (r.kind !== null) {
        const key = r.kind as BuiltInMeasurementKind;
        name = (strings.checkIn.measurements as Record<string, string>)[key] ?? key;
        value = measurementValue(
          { kind: "builtIn", key } as Parameters<typeof measurementValue>[0],
          r.value ?? 0,
          checkInUnits,
        );
      } else {
        name = r.category ?? "";
        value =
          r.text ??
          (r.value === null ? "" : r.unit ? amount(String(r.value), r.unit) : String(r.value));
      }
      return [cell(r.date), name, value];
    }
    case "sleep": {
      const r = row as TransferRow<"sleep">;
      return [
        cell(r.date),
        timeIn(r.startedAt, timeZone),
        duration(r.asleepMinutes ?? minutesBetween(r.startedAt, r.endedAt)),
      ];
    }
    case "mood": {
      const r = row as TransferRow<"mood">;
      return [
        cell(r.date),
        r.time,
        r.mood === null ? "" : (strings.checkIn.moods[r.mood] ?? String(r.mood)),
        r.energy === null ? "" : (strings.checkIn.energies[r.energy] ?? String(r.energy)),
      ];
    }
    case "fasts": {
      const r = row as TransferRow<"fasts">;
      return [
        cell(r.date),
        timeIn(r.startedAt, timeZone),
        r.endedAt === null ? t.review.notEnded : duration(minutesBetween(r.startedAt, r.endedAt)),
      ];
    }
    case "mindfulness": {
      const r = row as TransferRow<"mindfulness">;
      return [cell(r.date), r.time, duration(r.minutes), strings.checkIn.mindful.kinds[r.kind]];
    }
    case "foods": {
      const r = row as TransferRow<"foods">;
      const basis =
        r.basisUnit === "count"
          ? amount(
              String(r.basisAmount),
              r.basisAmount === 1 ? (r.basisLabel ?? "") : (r.basisPlural ?? ""),
            )
          : amount(String(r.basisAmount), r.basisUnit);
      return [r.name, r.brand ?? "", basis, energyAmount(r.nutrients.energy ?? 0, units.energy)];
    }
    case "workouts": {
      const r = row as TransferRow<"workouts">;
      const numbers = [
        r.weightKg === null ? null : liftAmount(r.weightKg, units.weight === "kg" ? "kg" : "lb"),
        r.reps === null ? null : String(r.reps),
        r.seconds === null ? null : clock(r.seconds),
        r.distanceM === null ? null : distanceAmount(r.distanceM, units.distance),
      ].filter((x): x is string => x !== null);
      return [
        cell(r.date),
        r.exercise ?? "",
        r.set === null ? "" : String(r.set),
        numbers.join(" × "),
      ];
    }
    case "activities": {
      const r = row as TransferRow<"activities">;
      return [
        cell(r.date),
        strings.activities.sports[r.sport],
        clock(r.movingSeconds),
        r.distanceM === null ? "" : distanceText(r.distanceM, units.distance),
      ];
    }
    case "exercises": {
      const r = row as TransferRow<"exercises">;
      return [r.name, strings.training.categories[r.category], strings.training.records[r.records]];
    }
  }
}

/** The sample's column headings, for each kind. */
function sampleColumns(kind: TransferFile): string[] {
  const f = fieldLabel;
  switch (kind) {
    case "diary":
      return [f("date"), f("meal"), f("food"), f("amount"), strings.nutrients.energy];
    case "water":
      return [f("date"), f("amount_ml")];
    case "weight":
      return [f("date"), f("weight_kg")];
    case "measurements":
      return [f("date"), f("kind"), f("value")];
    case "sleep":
      return [f("date"), t.review.wentToSleep, f("asleep_minutes")];
    case "mood":
      return [f("date"), f("time"), f("mood"), f("energy")];
    case "fasts":
      return [f("date"), f("started_at"), t.review.length];
    case "mindfulness":
      return [f("date"), f("time"), f("minutes"), f("kind")];
    case "foods":
      return [f("name"), f("brand"), t.review.per, strings.nutrients.energy];
    case "workouts":
      return [f("date"), f("exercise"), t.review.workoutSample.set, f("records")];
    case "activities":
      return [f("date"), f("sport"), f("moving_seconds"), f("distance_m")];
    case "exercises":
      return [f("name"), f("category"), f("records")];
  }
}

/** Review as its screen is given it, the sample worded in the member's units. */
export function toReview(
  detail: ImportDetail,
  review: NonNullable<ImportDetail["review"]>,
  units: Units,
  timeZone: string,
): Review {
  const kind = detail.import.kind;
  const rows = review.sample.flatMap((row) => {
    try {
      return [sampleRow(kind, row as Record<string, unknown>, units, timeZone)];
    } catch {
      // A row the phone cannot word is left out of the sample; it is still imported.
      return [];
    }
  });
  const workouts =
    kind === "workouts" ? (review.counts.find((c) => c.label === "workouts")?.rows ?? 0) : null;
  const counts = review.counts.filter((c) => kind !== "workouts" || c.label !== "workouts");
  return {
    fileName: detail.import.fileName,
    kind,
    counts: counts.map((c) => ({ label: countLabel(kind, c.label), rows: c.rows })),
    workouts,
    first: review.first,
    last: review.last,
    days: review.days,
    sample: { columns: rows.length > 0 ? sampleColumns(kind) : [], rows },
    bad: review.bad,
    existingDays: review.existingDays,
    distinctFoods: review.distinctFoods,
    rowsByDay: review.rowsByDay,
    keptUntil: review.keptUntil,
  };
}

// ---------------------------------------------------------------------------
// The job.

/** A failed job's code as the screen words it (§31.5). */
export function failureOf(code: string): ImportFailure {
  switch (code) {
    case "file_gone":
      return "fileGone";
    case "unreadable":
      return "unreadable";
    case "too_many_rows":
      return "tooManyRows";
    case "empty":
      return "empty";
    case "stuck":
    case "looping":
    case "retries_exhausted":
      return "stuck";
    default:
      return "server";
  }
}

export function toJob(view: ImportJobView): ImportJob {
  return view.state === "failed" ? { ...view, failure: failureOf(view.failure) } : view;
}

// ---------------------------------------------------------------------------
// Exercise names (T3.26, feature spec §74.2).

/**
 * A workout file's names as their screen is given them: each found by name
 * answered with what it was found as, the rest not answered, and the library
 * to choose from, the member's own first, then the household's, then the
 * catalog's not retired, as the server matches them.
 */
export function toExerciseNames(input: {
  fileName: string;
  views: readonly ExerciseNameView[];
  exercises: readonly OwnExercise[];
  catalog: readonly CatalogExerciseSummary[];
}): ExerciseNames {
  const live = input.exercises.filter((e) => !e.archived);
  const library: ExerciseOption[] = [
    ...live
      .filter((e) => e.mine)
      .map((e) => ({ ref: e.ref, name: e.name, records: e.records, source: "own" as const })),
    ...live
      .filter((e) => !e.mine)
      .map((e) => ({ ref: e.ref, name: e.name, records: e.records, source: "household" as const })),
    ...input.catalog
      .filter((e) => !e.retired)
      .map((e) => ({ ref: e.ref, name: e.name, records: e.records, source: "catalog" as const })),
  ];
  const made = input.exercises.filter((e) => e.mine).length;
  return {
    fileName: input.fileName,
    names: input.views.map((view) => ({
      name: view.name,
      rows: view.rows,
      records: view.records,
      match: view.match ? { ref: view.match.ref, name: view.match.name } : null,
      notFitting: Object.fromEntries(
        SET_RECORDS.map((records) => [records, rowsNotFitting(view.shapes, records)]),
      ),
      answer: view.match ? { ref: view.match.ref } : null,
    })),
    library,
    ownRoom: Math.max(0, LIMITS.ownExercises - made),
  };
}

/** The answers as the request sends them. */
export function toExerciseNamesRequest(answers: Record<string, NonNullable<ExerciseAnswer>>): {
  names: Record<string, { ref: string } | "own" | "skip">;
} {
  return { names: { ...answers } };
}
