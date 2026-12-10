// Surveys a folder of CSV files, such as another app's whole-account export,
// before an importer is designed for it (T2.1 of docs/phase-2-plan.md).
//
//   node scripts/survey-export.mjs <folder or .csv file>
//   node scripts/survey-export.mjs <folder> --hide-headers
//
// For each CSV file it reports, by count only, its columns and rows, the span of
// the dates it holds, which headers match this app's own names or the generic
// words of the plan's §8.2, and whether it has what Phase 2's gate needs: each
// entry's energy and macros by day. Headers it does not match are listed on the
// screen; `--hide-headers` counts them instead, for output that may be pasted
// somewhere.
//
// It prints no cell other than the first and last dates, writes no file and
// sends nothing anywhere: it imports only `node:fs`, `node:path` and `node:url`.
// Its output is for the person who runs it. Nothing it prints about another
// product's export is committed to this repository (the plan's §8.4).

import { createReadStream, readdirSync, statSync } from "node:fs";
import { basename, extname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * The shared nutrient list's keys and their stored units, as in
 * packages/schema/src/nutrients.ts. Its test fails if the two drift.
 */
export const NUTRIENT_COLUMNS = [
  ["energy", "kcal"],
  ["protein", "g"],
  ["carbs", "g"],
  ["fat", "g"],
  ["saturatedFat", "g"],
  ["transFat", "g"],
  ["monounsaturatedFat", "g"],
  ["polyunsaturatedFat", "g"],
  ["cholesterol", "mg"],
  ["fiber", "g"],
  ["sugars", "g"],
  ["addedSugars", "g"],
  ["sodium", "mg"],
  ["potassium", "mg"],
  ["calcium", "mg"],
  ["iron", "mg"],
  ["magnesium", "mg"],
  ["zinc", "mg"],
  ["vitaminA", "ug"],
  ["vitaminC", "mg"],
  ["vitaminD", "ug"],
  ["vitaminE", "mg"],
  ["vitaminK", "ug"],
  ["vitaminB6", "mg"],
  ["vitaminB12", "ug"],
  ["folate", "ug"],
  ["caffeine", "mg"],
  ["alcohol", "g"],
];

/**
 * This app's own column names (§8.1), as the shared package's transfer format
 * (T2.4) names them, besides the nutrient columns. "energy" (a mood's) is left
 * out, so that a header of that word is read as the nutrient. A name fills the
 * field of the same name, except the two below.
 */
export const OWN_COLUMNS = [
  "date",
  "time",
  "logged_at",
  "meal",
  "food",
  "brand",
  "amount",
  "unit",
  "food_id",
  "from_meal",
  "meal_servings",
  "note",
  "amount_ml",
  "weight_kg",
  "kind",
  "category",
  "value",
  "value2",
  "text",
  "method",
  "started_at",
  "ended_at",
  "asleep_minutes",
  "awake_minutes",
  "light_minutes",
  "deep_minutes",
  "rem_minutes",
  "stages",
  "mood",
  "tags",
  "target_hours",
  "minutes",
  "id",
  "name",
  "barcode",
  "basis_amount",
  "basis_unit",
  "basis_label",
  "basis_plural",
  "portions",
];

const FIELD_OF = { amount_ml: "water", weight_kg: "weight" };

/** What the gate needs from a file: each entry's energy and macros by day. */
export const GATE_FIELDS = ["date", "energy", "protein", "carbs", "fat"];

function snake(key) {
  return key.replace(/([a-z])([A-Z0-9])/g, "$1_$2").toLowerCase();
}

/** A header reduced to lower-case letters and digits, without a unit in brackets. */
export function normalise(header) {
  return header
    .replace(/^\uFEFF/, "")
    .replace(/[([{][^)\]}]*[)\]}]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

/** This app's own column names (§8.1), normalised, to the field each fills. */
export const APP_NAMES = new Map(
  [
    ...OWN_COLUMNS.map((name) => [name, FIELD_OF[name] ?? name]),
    ...NUTRIENT_COLUMNS.map(([key, unit]) => [`${snake(key)}_${unit}`, key]),
  ].map(([name, field]) => [normalise(name), field]),
);

/**
 * The generic words of §8.2, written for this project: plain English names of
 * the same fields. Each nutrient's key spelled as words is one of them.
 */
export const GENERIC_WORDS = new Map(
  [
    ...[
      ["Day", "date"],
      ["Name", "food"],
      ["Food name", "food"],
      ["Quantity", "amount"],
      ["Units", "unit"],
      ["Notes", "note"],
      ["Calories", "energy"],
      ["Kcal", "energy"],
      ["Carbohydrates", "carbs"],
      ["Carbohydrate", "carbs"],
      ["Total fat", "fat"],
      ["Fibre", "fiber"],
      ["Sugar", "sugars"],
    ],
    ...NUTRIENT_COLUMNS.map(([key]) => [snake(key).replace(/_/g, " "), key]),
  ]
    .map(([word, field]) => [normalise(word), field])
    .filter(([word]) => !APP_NAMES.has(word)),
);

/** Which field a header fills, and how it was matched, or nothing. */
export function match(header) {
  const word = normalise(header);
  if (APP_NAMES.has(word)) return { field: APP_NAMES.get(word), by: "name" };
  if (GENERIC_WORDS.has(word)) return { field: GENERIC_WORDS.get(word), by: "word" };
  return undefined;
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T ])/;
const SLASH_DATE = /^\d{1,2}[/.]\d{1,2}[/.]\d{4}(?:$| )/;

/** A cell as an ISO date (YYYY-MM-DD), "slash" for a date whose order is unknown, or nothing. */
export function dateOf(cell) {
  const text = cell.trim();
  const iso = ISO_DATE.exec(text);
  if (iso) {
    const month = Number(iso[2]);
    const day = Number(iso[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) return `${iso[1]}-${iso[2]}-${iso[3]}`;
    return undefined;
  }
  return SLASH_DATE.test(text) ? "slash" : undefined;
}

/** The delimiter of a file, from its first line: the commonest of comma, semicolon and tab outside quotes. */
function delimiterOf(firstLine) {
  const counts = { ",": 0, ";": 0, "\t": 0 };
  let quoted = false;
  for (const ch of firstLine) {
    if (ch === '"') quoted = !quoted;
    else if (!quoted && ch in counts) counts[ch] += 1;
  }
  const [best, seen] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  return seen > 0 ? best : ",";
}

/**
 * Reads one CSV file as a stream (RFC 4180: quoted fields, doubled quotes, line
 * breaks inside quotes) and keeps only counts, the header row and the first and
 * last date of each column. No other cell is kept.
 */
export async function surveyFile(path) {
  let delimiter;
  let header;
  let rows = 0;
  let ragged = 0;
  const dates = [];

  let field = "";
  let record = [];
  let fieldIndex = 0;
  let quoted = false;
  let afterQuote = false;
  let pendingCR = false;
  let first = true;

  const endField = () => {
    if (header === undefined) {
      record.push(field);
    } else {
      const date = dateOf(field);
      if (date) {
        dates[fieldIndex] ??= { iso: 0, slash: 0, first: undefined, last: undefined };
        const column = dates[fieldIndex];
        if (date === "slash") column.slash += 1;
        else {
          column.iso += 1;
          if (column.first === undefined || date < column.first) column.first = date;
          if (column.last === undefined || date > column.last) column.last = date;
        }
      }
    }
    field = "";
    fieldIndex += 1;
    afterQuote = false;
  };

  const endRecord = () => {
    const empty = fieldIndex === 0 && field === "";
    endField();
    if (header === undefined) {
      header = record;
      record = [];
    } else if (!(empty && fieldIndex === 1)) {
      rows += 1;
      if (fieldIndex !== header.length) ragged += 1;
    }
    fieldIndex = 0;
  };

  const stream = createReadStream(path, { encoding: "utf8" });
  for await (let chunk of stream) {
    if (first) {
      chunk = chunk.replace(/^\uFEFF/, "");
      delimiter = delimiterOf(chunk.split(/\r?\n/, 1)[0] ?? "");
      first = false;
    }
    for (const ch of chunk) {
      if (pendingCR) {
        pendingCR = false;
        if (ch === "\n") continue;
      }
      if (quoted) {
        if (ch === '"') {
          quoted = false;
          afterQuote = true;
        } else field += ch;
      } else if (ch === '"') {
        if (afterQuote) field += '"';
        quoted = true;
        afterQuote = false;
      } else if (ch === delimiter) {
        endField();
      } else if (ch === "\n" || ch === "\r") {
        endRecord();
        if (ch === "\r") pendingCR = true;
      } else {
        field += ch;
        afterQuote = false;
      }
    }
  }
  if (field !== "" || fieldIndex > 0) endRecord();

  header ??= [];
  const delimiterName = { ",": "comma", ";": "semicolon", "\t": "tab" }[delimiter ?? ","];
  return {
    delimiter: delimiterName,
    columns: header.map((name, index) => ({
      header: name.trim(),
      match: match(name),
      dates: dates[index],
    })),
    rows,
    ragged,
    unclosedQuote: quoted,
  };
}

/** Every .csv file under a folder, or the one file given, sorted by path. */
export function csvFiles(target) {
  const found = [];
  const walk = (path) => {
    const stat = statSync(path);
    if (stat.isDirectory()) {
      for (const name of readdirSync(path).sort()) {
        if (!name.startsWith(".")) walk(join(path, name));
      }
    } else if (extname(path).toLowerCase() === ".csv") {
      found.push(path);
    }
  };
  walk(target);
  return found;
}

const count = (n) => n.toLocaleString("en-US");
const plural = (n, one, many) => `${count(n)} ${n === 1 ? one : many}`;

/** The report for one surveyed file, as lines of text. */
export function reportFile(name, survey, { hideHeaders = false } = {}) {
  const lines = [name];
  const { columns } = survey;
  let shape = `  ${plural(columns.length, "column", "columns")}, ${plural(survey.rows, "row", "rows")}`;
  if (survey.delimiter !== "comma") shape += `, ${survey.delimiter}-separated`;
  if (survey.ragged > 0)
    shape += ` (${plural(survey.ragged, "row has", "rows have")} a different number of fields)`;
  lines.push(shape);
  if (survey.unclosedQuote)
    lines.push("  The file ends inside a quoted field: it may be cut short");

  const dated = columns.filter((c) => c.dates);
  const iso = dated.filter((c) => c.dates.iso > 0);
  if (iso.length > 0) {
    const firstDate = iso.map((c) => c.dates.first).sort()[0];
    const lastDate = iso
      .map((c) => c.dates.last)
      .sort()
      .at(-1);
    lines.push(
      `  Dates from ${firstDate} to ${lastDate}, in ${plural(iso.length, "column", "columns")}`,
    );
  }
  const slash = dated.filter((c) => c.dates.slash > 0);
  if (slash.length > 0) {
    lines.push(
      `  Dates written with slashes or dots, day and month order unknown, in ${plural(slash.length, "column", "columns")}`,
    );
  }
  if (dated.length === 0) lines.push("  No dates");

  const matched = columns.filter((c) => c.match);
  const byName = matched.filter((c) => c.match.by === "name");
  const byWord = matched.filter((c) => c.match.by === "word");
  const show = (c) => `${c.header} → ${c.match.field}${c.dates ? " (dates)" : ""}`;
  if (byName.length > 0) lines.push(`  This app's names: ${byName.map(show).join(", ")}`);
  if (byWord.length > 0) lines.push(`  Generic words: ${byWord.map(show).join(", ")}`);
  if (matched.length === 0) lines.push("  No header matches this app's names or the generic words");

  const others = columns.filter((c) => !c.match);
  if (others.length > 0) {
    if (hideHeaders) {
      lines.push(`  Other headers: ${count(others.length)}, hidden`);
    } else {
      const label = (c) => `${c.header === "" ? "(blank)" : c.header}${c.dates ? " (dates)" : ""}`;
      lines.push(`  Other headers: ${others.map(label).join(", ")}`);
    }
  }

  const fields = new Set(matched.map((c) => c.match.field));
  if (iso.length > 0 || slash.length > 0) fields.add("date");
  const missing = GATE_FIELDS.filter((f) => !fields.has(f));
  lines.push(
    missing.length === 0
      ? "  Energy and macros by day: yes"
      : missing.length < GATE_FIELDS.length
        ? `  Energy and macros by day: not by matching alone; no ${missing.join(", ")}`
        : "  Energy and macros by day: no",
  );
  return lines;
}

/** Surveys every CSV file under a folder and returns the whole report. */
export async function survey(target, options = {}) {
  const root = resolve(target);
  const files = csvFiles(root);
  const out = [];
  if (files.length === 0) {
    out.push(`No .csv files in ${basename(root)}. If the export is a .zip, unzip it first.`);
    return out.join("\n");
  }
  out.push(`${plural(files.length, "CSV file", "CSV files")} in ${basename(root)}`, "");
  let gate = 0;
  for (const file of files) {
    const name = statSync(root).isDirectory() ? relative(root, file) : basename(file);
    const lines = reportFile(name, await surveyFile(file), options);
    if (lines.at(-1) === "  Energy and macros by day: yes") gate += 1;
    out.push(...lines, "");
  }
  out.push(
    gate > 0
      ? `${plural(gate, "file has", "files have")} each entry's date, energy and macros by matching alone.`
      : "No file has each entry's date, energy and macros by matching alone. The other headers may still hold them: look at them before deciding.",
  );
  return out.join("\n");
}

async function main(argv) {
  const hideHeaders = argv.includes("--hide-headers");
  const targets = argv.filter((a) => a !== "--hide-headers");
  if (targets.length !== 1 || targets[0].startsWith("--")) {
    console.error("Usage: node scripts/survey-export.mjs <folder or .csv file> [--hide-headers]");
    process.exit(2);
  }
  try {
    console.log(await survey(targets[0], { hideHeaders }));
  } catch (error) {
    console.error(`survey-export: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main(process.argv.slice(2));
}
