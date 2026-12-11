import {
  type BadReason,
  CsvError,
  CsvReader,
  delimiterOf,
  type FileScan,
  type ImportAnswers,
  ImportScanner,
  type Job,
  LIMITS,
  newId,
  ownFormatAnswers,
  planImport,
  readImported,
  type StartImportRequest,
  type TransferFile,
  type TransferRow,
} from "@fitnessflare/schema";
import {
  existingKeys,
  importContext,
  importedCounts,
  importFileAsset,
  importFileStream,
  importRowWrites,
  importSetupWrites,
  mealTypeByName,
  type NewCategory,
  type NewMealType,
  type PreparedRow,
  prepareRow,
  putWorkFile,
  readImportBytes,
  readWorkFile,
  type Scope,
  undoImportWrites,
  type Write,
} from "../data";
import { type JobHandler, PermanentJobError, type StageAnswer, stage } from "./runner";

// The importers (T2.14, Phase 2 plan §4.4 and §8): `import_csv` and
// `import_undo`. Each stage is a bounded piece of work in the member's own
// scope, and its writes go in one batch with its job's row, so a stage that
// is delivered twice writes once.
//
// `import_csv`: `scan` reads the whole file once as a stream, holding only
// what it keeps of each column, and waits for the member's mapping (unless
// the file is in this app's format); `read` reads the file a piece at a time
// by its bytes, checks each row and keeps them as working files, with IDs
// made there; `match` counts what will be written and finds the days that
// already have something, and waits for review; `write` writes a few
// hundred rows a stage; `finish` counts what was written. Nothing is
// written to the member's data before review is accepted.
//
// A file's rows are kept in working files (assets of kind `import_work`),
// never in the job's own record (feature spec §31.7). The job holds counts,
// the IDs of its files, and the member's mapping, as the plan has it (§8.2).

/** What an import job is made with. */
export type ImportInput = {
  fileId: string;
  kind: TransferFile;
  fileName: string;
  /** The member's time zone when it was made: a moment with no zone is on their clock. */
  timeZone: string;
};

/** Bytes of the file one `read` stage takes. */
export const READ_BYTES = 512 * 1024;

/** Rows one `write` stage writes. */
export const WRITE_ROWS = 250;

/** Rows review shows as they will be stored, and bad rows it names (feature spec §31.4). */
const SAMPLE_ROWS = 10;
const BAD_SHOWN = 5;

/** A bad row as its working file keeps it: its line, why, and its cells as the file had them. */
export type BadRow = { line: number; reason: BadReason; cells: string[] };

/** A working file of rows: the rows a `read` stage made, and those it could not. */
export type PartFile = {
  rows: (PreparedRow & { id: string })[];
  bad: BadRow[];
  /** The first rows of the file as they will be stored, for review. */
  sample: unknown[];
};

/** What review is shown, kept in a working file: it holds values from the file. */
export type ReviewFile = {
  sample: unknown[];
  rowsByDay: [string, number][];
  bad: { line: number; reason: BadReason }[];
};

/** What the import's stages gather, in its job's `work`. */
export type ImportData = {
  scanId: string | null;
  /** The file's header, how many columns it has. */
  columns: number;
  answers: ImportAnswers | null;
  newMealTypes: NewMealType[];
  newCategories: NewCategory[];
  parts: { id: string; rows: number; bad: number }[];
  /** Records read so far, the header included. */
  records: number;
  sampled: number;
  bad: number;
  badShown: { line: number; reason: BadReason }[];
  reviewId: string | null;
  /** Rows that will be written, as review counted them. */
  total: number;
  choices: StartImportRequest | null;
  attempted: number;
  skippedExisting: number;
  skippedRange: number;
  first: string | null;
  last: string | null;
};

export const NEW_IMPORT_DATA: ImportData = {
  scanId: null,
  columns: 0,
  answers: null,
  newMealTypes: [],
  newCategories: [],
  parts: [],
  records: 0,
  sampled: 0,
  bad: 0,
  badShown: [],
  reviewId: null,
  total: 0,
  choices: null,
  attempted: 0,
  skippedExisting: 0,
  skippedRange: 0,
  first: null,
  last: null,
};

/** What review counts (§31.4), in the job's `result` while it waits: counts only. */
export type ReviewResult = {
  counts: { label: string; rows: number }[];
  first: string | null;
  last: string | null;
  days: number;
  bad: number;
  existingDays: number;
  distinctFoods: number | null;
};

/** What a finished import wrote (§31.5), in its job's `result`. */
export type ImportResult = {
  written: number;
  skippedExisting: number;
  skippedRange: number;
  bad: number;
  foodsMade: number;
  first: string | null;
  last: string | null;
};

/** Why an import failed, as a code the app explains (feature spec §31.5). */
export const IMPORT_FAILURES = {
  fileGone: "file_gone",
  unreadable: "unreadable",
  tooManyRows: "too_many_rows",
  empty: "empty",
} as const;

const gone = () =>
  new PermanentJobError(IMPORT_FAILURES.fileGone, "The file is no longer kept. Choose it again.");
const unreadable = (why: string) => new PermanentJobError(IMPORT_FAILURES.unreadable, why);

/** UTF-8's byte order mark. */
const BOM = [0xef, 0xbb, 0xbf];

function hasBom(bytes: Uint8Array): boolean {
  return BOM.every((b, i) => bytes[i] === b);
}

/** Bytes a string takes as UTF-8. */
function utf8Length(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) {
      bytes += 4;
      i++;
    } else bytes += 3;
  }
  return bytes;
}

// ---------------------------------------------------------------------------
// scan

/**
 * Reads the whole file once, as a stream, and keeps what the member needs
 * to map it: the header, each column's first values and its different
 * values up to a few, and what its dates and numbers say. Text that is not
 * UTF-8 is refused, never guessed at.
 */
async function scan(scope: Scope, input: ImportInput, data: ImportData) {
  const file = await importFileStream(scope, input.fileId);
  if (file === null) throw gone();
  const decoder = new TextDecoderStream("utf-8", { fatal: true, ignoreBOM: false });
  const chunks = file.body.pipeThrough(decoder).getReader();
  let scanner: ImportScanner | null = null;
  let reader: CsvReader | null = null;
  let pending = "";
  const feed = (records: string[][]) => {
    for (const record of records) {
      (scanner as ImportScanner).add(record);
      if ((scanner as ImportScanner).rowCount > LIMITS.importRows) {
        throw new PermanentJobError(
          IMPORT_FAILURES.tooManyRows,
          `A file can have at most ${LIMITS.importRows} rows.`,
        );
      }
    }
  };
  try {
    for (;;) {
      const { done, value } = await chunks.read();
      if (done) break;
      if (reader === null) {
        // The delimiter is read from the first line, once it has arrived.
        pending += value;
        const text = pending.replace(/^﻿/, "");
        if (!/[\r\n]/.test(text) && pending.length < 64 * 1024) continue;
        const delimiter = delimiterOf(text.split(/\r\n|\r|\n/, 1)[0] ?? "");
        scanner = new ImportScanner(delimiter);
        reader = new CsvReader({ delimiter });
        feed(reader.push(pending));
        pending = "";
      } else {
        feed(reader.push(value));
      }
    }
    if (reader === null) {
      const delimiter = delimiterOf(pending.replace(/^﻿/, "").split(/\r\n|\r|\n/, 1)[0] ?? "");
      scanner = new ImportScanner(delimiter);
      reader = new CsvReader({ delimiter });
      feed(reader.push(pending));
    }
    feed(reader.end());
  } catch (error) {
    if (error instanceof PermanentJobError) throw error;
    if (error instanceof CsvError) {
      throw unreadable(`The file could not be read as CSV (line ${error.line}).`);
    }
    if (error instanceof TypeError) throw unreadable("The file is not text in UTF-8.");
    throw error;
  }
  const found = (scanner as ImportScanner).done();
  if (found.columns.length === 0 || found.rows === 0) {
    throw new PermanentJobError(IMPORT_FAILURES.empty, "The file has no rows.");
  }
  const scanId = newId();
  const saved = await putWorkFile(scope, scanId, found);
  const context = await importContext(scope);
  const next: ImportData = { ...data, scanId, columns: found.columns.length };
  const answers = ownFormatAnswers(input.kind, found, context.mealTypes);
  if (answers !== null) {
    // A file in this app's format goes to review without mapping (feature spec §31.3).
    return stage.next("read", { data: { ...next, answers }, writes: [saved] });
  }
  // Waits for the member's mapping. The scan's file is written with the job's row.
  return stage.review({ step: "mapping" }, next, [saved]);
}

// ---------------------------------------------------------------------------
// read

/** The scan's working file. */
async function scanOf(scope: Scope, data: ImportData): Promise<FileScan> {
  const found = data.scanId === null ? null : await readWorkFile(scope, data.scanId);
  if (found === null) throw gone();
  return found as FileScan;
}

/**
 * Reads the next piece of the file, from the byte the last piece ended on,
 * and keeps its rows as a working file. A piece ends on the last whole
 * record in it; the next starts there. Each row gets its ID here, so the
 * rows a `write` stage writes are the same however often it runs.
 */
async function read(
  job: Job,
  scope: Scope,
  input: ImportInput,
  data: ImportData,
  cursor: string | null,
  fileBytes: number,
) {
  const answers = data.answers;
  if (answers === null) throw new Error("An import read before it was mapped");
  const found = await scanOf(scope, data);
  const offset = cursor === null ? 0 : Number(cursor);
  const bytes = await readImportBytes(scope, input.fileId, offset, READ_BYTES);
  if (bytes === null) throw gone();
  const atEnd = offset + bytes.byteLength >= fileBytes;
  const start = offset === 0 && hasBom(bytes) ? BOM.length : 0;
  let text: string;
  try {
    // The mark is skipped by hand above, so every byte counted is one decoded.
    text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
      bytes.subarray(start),
      {
        stream: !atEnd,
      },
    );
  } catch {
    throw unreadable("The file is not text in UTF-8.");
  }
  const reader = new CsvReader({ delimiter: found.delimiter });
  let records: string[][];
  try {
    records = reader.push(text);
    if (atEnd) records.push(...reader.end());
  } catch (error) {
    if (error instanceof CsvError) {
      throw unreadable(`The file could not be read as CSV (line ${error.line}).`);
    }
    throw error;
  }
  if (!atEnd && records.length === 0) {
    throw unreadable("A row of the file is too long to read.");
  }
  const used = atEnd ? text.length : reader.recordEnd;
  const nextOffset = offset + start + utf8Length(text.slice(0, used));

  const context = await importContext(scope);
  const plan = planImport(input.kind, answers, input.timeZone);
  const now = new Date();
  const newCategories = [...data.newCategories];
  const categoryCount = () => context.categories.length + newCategories.length;
  const tools = {
    jobId: job.id,
    jobTime: Date.parse(job.createdAt),
    now,
    context,
    mealTypeOf: (name: string) => {
      const answer = answers.mealTypes[name.trim()];
      if (answer === "new") {
        return data.newMealTypes.find((type) => type.name === name.trim())?.id ?? null;
      }
      if (answer !== undefined) {
        return context.mealTypes.some((type) => type.id === answer) ? answer : null;
      }
      return mealTypeByName(context, name);
    },
    categoryOf: (name: string, unit: string, valueType: "number" | "text") => {
      const lower = name.trim().toLowerCase();
      const own = context.categories.find((c) => c.name.trim().toLowerCase() === lower);
      if (own) return own.archived ? null : { id: own.id, perDay: own.perDay };
      const made = newCategories.find((c) => c.name.trim().toLowerCase() === lower);
      if (made) return { id: made.id, perDay: "many" };
      if (lower === "" || categoryCount() >= LIMITS.measurementCategories) return null;
      const category: NewCategory = {
        id: newId(),
        name: name.trim(),
        unit: unit.trim(),
        valueType,
      };
      newCategories.push(category);
      return { id: category.id, perDay: "many" };
    },
  };

  const part: PartFile = { rows: [], bad: [], sample: [] };
  const badShown = [...data.badShown];
  let records_ = data.records;
  for (const record of records) {
    records_++;
    // The first record of the file is its header.
    if (records_ === 1) continue;
    const line = records_;
    const imported = readImported(plan, record, line);
    const prepared = imported.ok
      ? await prepareRow(input.kind, imported.row as TransferRow<TransferFile>, line, tools)
      : imported;
    if (prepared.ok) {
      part.rows.push({ ...prepared.row, id: newId() });
      if (data.sampled + part.sample.length < SAMPLE_ROWS && imported.ok) {
        part.sample.push(imported.row);
      }
    } else {
      part.bad.push({ line, reason: prepared.reason, cells: [...record] });
      if (badShown.length < BAD_SHOWN) badShown.push({ line, reason: prepared.reason });
    }
  }
  const partId = newId();
  const saved = await putWorkFile(scope, partId, part);
  const next: ImportData = {
    ...data,
    newCategories,
    parts: [...data.parts, { id: partId, rows: part.rows.length, bad: part.bad.length }],
    records: records_,
    sampled: data.sampled + part.sample.length,
    bad: data.bad + part.bad.length,
    badShown,
  };
  return atEnd
    ? stage.next("match", { data: next, writes: [saved] })
    : stage.next("read", { cursor: String(nextOffset), data: next, writes: [saved] });
}

/** A working file of rows. */
async function partOf(scope: Scope, id: string): Promise<PartFile> {
  const part = await readWorkFile(scope, id);
  if (part === null) throw gone();
  return part as PartFile;
}

/** Days asked of the database at once. */
const DAYS_AT_ONCE = 500;

/** Of these keys, those whose day already has a row of the kind, not this import's. */
async function existingOf(
  scope: Scope,
  kind: TransferFile,
  keys: Iterable<string>,
  jobId: string,
): Promise<Set<string>> {
  const days = [...new Set([...keys].map((key) => key.split("\n")[0] as string))].sort();
  const out = new Set<string>();
  for (let i = 0; i < days.length; i += DAYS_AT_ONCE) {
    for (const key of await existingKeys(scope, kind, days.slice(i, i + DAYS_AT_ONCE), jobId)) {
      out.add(key);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// match

/** A measurement's label for review's counts: its kind, or "custom" for a category's. */
function labelOf(kind: TransferFile, row: PreparedRow): string {
  if (kind !== "measurements") return kind;
  const key = String(row.values.kind);
  return key.startsWith("custom:") ? "custom" : key;
}

/**
 * Counts what will be written and finds the days that already have
 * something here, from the working files, and waits for review. The
 * counts go in the job; the sample and each day's rows in a working file.
 */
async function match(job: Job, scope: Scope, input: ImportInput, data: ImportData) {
  const counts = new Map<string, number>();
  const byDay = new Map<string, number>();
  const keys = new Set<string>();
  const foods = new Set<string>();
  const sample: unknown[] = [];
  const bad: ReviewFile["bad"] = [];
  for (const { id } of data.parts) {
    const part = await partOf(scope, id);
    for (const row of part.rows) {
      const label = labelOf(input.kind, row);
      counts.set(label, (counts.get(label) ?? 0) + 1);
      if (row.day !== "") byDay.set(row.day, (byDay.get(row.day) ?? 0) + 1);
      if (row.key !== "") keys.add(row.key);
      if (row.food) foods.add(row.food.id);
    }
    for (const row of part.sample) if (sample.length < SAMPLE_ROWS) sample.push(row);
    for (const row of part.bad)
      if (bad.length < BAD_SHOWN) bad.push({ line: row.line, reason: row.reason });
  }
  const existing = await existingOf(scope, input.kind, keys, job.id);
  const existingDays = new Set([...existing].map((key) => key.split("\n")[0])).size;
  const days = [...byDay.keys()].sort();
  const total = [...counts.values()].reduce((sum, n) => sum + n, 0);
  const review: ReviewFile = { sample, rowsByDay: days.map((d) => [d, byDay.get(d) ?? 0]), bad };
  const reviewId = newId();
  const saved = await putWorkFile(scope, reviewId, review);
  const result: ReviewResult = {
    counts: [...counts.entries()].map(([label, rows]) => ({ label, rows })),
    first: days[0] ?? null,
    last: days.at(-1) ?? null,
    days: days.length,
    bad: data.bad,
    existingDays,
    distinctFoods: input.kind === "diary" ? foods.size : null,
  };
  return stage.review(result, { ...data, reviewId, total }, [saved]);
}

// ---------------------------------------------------------------------------
// write

/** Where writing has got to: a working file and a row in it. */
function writeCursor(cursor: string | null): { part: number; row: number } {
  if (cursor === null) return { part: 0, row: 0 };
  const [part, row] = cursor.split(":").map(Number);
  return { part: part ?? 0, row: row ?? 0 };
}

/**
 * Writes the next few hundred rows, each with the ID it was given when the
 * file was read and its job's ID: a stage delivered twice finds its rows
 * there and writes nothing more. Rows outside the member's range, and rows
 * on a day that already has something of the kind here, unless the member
 * asked to add to those days, are skipped and counted.
 */
async function write(
  job: Job,
  scope: Scope,
  input: ImportInput,
  data: ImportData,
  cursor: string | null,
) {
  const choices = data.choices;
  if (choices === null) throw new Error("An import written before review");
  const at = writeCursor(cursor);
  const writes: Write[] = [];
  if (at.part === 0 && at.row === 0) {
    writes.push(...(await importSetupWrites(scope, data.newMealTypes, data.newCategories)));
  }
  const entry = data.parts[at.part];
  if (entry === undefined) return stage.next("finish", { data, writes });
  const part = await partOf(scope, entry.id);
  const slice = part.rows.slice(at.row, at.row + WRITE_ROWS);
  const inRange = slice.filter(
    (row) =>
      row.day === "" ||
      ((choices.from === null || row.day >= choices.from) &&
        (choices.to === null || row.day <= choices.to)),
  );
  const existing = choices.addToExisting
    ? new Set<string>()
    : await existingOf(
        scope,
        input.kind,
        inRange.map((row) => row.key).filter((key) => key !== ""),
        job.id,
      );
  const writing = inRange.filter((row) => row.key === "" || !existing.has(row.key));
  const { rowWrites, foodWrites } = importRowWrites(scope, input.kind, job.id, writing, {
    makeFoods: choices.makeFoods,
  });
  // Foods first: an entry names the food made for it.
  writes.push(...foodWrites, ...rowWrites);
  const days = writing
    .map((row) => row.day)
    .filter((day) => day !== "")
    .sort();
  const next: ImportData = {
    ...data,
    attempted: data.attempted + writing.length,
    skippedRange: data.skippedRange + (slice.length - inRange.length),
    skippedExisting: data.skippedExisting + (inRange.length - writing.length),
    first:
      days[0] !== undefined && (data.first === null || days[0] < data.first) ? days[0] : data.first,
    last: (() => {
      const last = days.at(-1);
      return last !== undefined && (data.last === null || last > data.last) ? last : data.last;
    })(),
  };
  const nextRow = at.row + WRITE_ROWS;
  const nextCursor = nextRow < part.rows.length ? `${at.part}:${nextRow}` : `${at.part + 1}:0`;
  const lastPart = at.part + 1 >= data.parts.length && nextRow >= part.rows.length;
  return lastPart
    ? stage.next("finish", { data: next, writes })
    : stage.next("write", { cursor: nextCursor, data: next, writes });
}

/**
 * Counts what the import wrote, now that every write stage's batch has
 * landed: rows left by a once-a-day value already here are counted as
 * skipped for their day.
 */
async function finish(job: Job, scope: Scope, input: ImportInput, data: ImportData) {
  const counts = await importedCounts(scope, input.kind, job.id);
  const result: ImportResult = {
    written: counts.rows,
    skippedExisting: data.skippedExisting + Math.max(0, data.attempted - counts.rows),
    skippedRange: data.skippedRange,
    bad: data.bad,
    foodsMade: counts.foods,
    first: data.first,
    last: data.last,
  };
  return stage.done(result);
}

/** The `import_csv` handler. */
export const importCsv: JobHandler = async (job, context): Promise<StageAnswer> => {
  const input = context.input as ImportInput;
  const data = { ...NEW_IMPORT_DATA, ...((context.data as Partial<ImportData> | null) ?? {}) };
  const { scope } = context;
  switch (job.stage) {
    case "scan":
      return await scan(scope, input, data);
    case "read": {
      const file = await importFileAsset(scope, input.fileId);
      if (file === null) throw gone();
      return await read(job, scope, input, data, context.cursor, file.bytes);
    }
    case "match":
      return await match(job, scope, input, data);
    case "write":
      return await write(job, scope, input, data, context.cursor);
    case "finish":
      return await finish(job, scope, input, data);
    default:
      throw new PermanentJobError("unsupported", "This step of an import is not known.");
  }
};

// ---------------------------------------------------------------------------
// import_undo

/** What an undo job is made with: the import it removes. */
export type UndoInput = { importId: string; kind: TransferFile };

/** What an undo gathers: how many rows the import had when it began. */
export type UndoData = {
  total: number;
  removed: number;
  /** The last of the import's foods looked at: one the member has used since is passed over. */
  afterFood?: string | null;
};

/** What a finished undo did (§31.6). */
export type UndoResult = { removed: number; kept: number };

/**
 * The `import_undo` handler: `count` notes how many rows the import has
 * left, `remove` removes a few hundred of those not changed since a stage,
 * and `finish` counts those kept because the member changed them.
 */
export const importUndo: JobHandler = async (job, context): Promise<StageAnswer> => {
  const input = context.input as UndoInput;
  const data = (context.data as UndoData | null) ?? { total: 0, removed: 0 };
  const { scope } = context;
  switch (job.stage) {
    case "count": {
      const counts = await importedCounts(scope, input.kind, input.importId);
      return stage.next("remove", { data: { total: counts.rows + counts.foods, removed: 0 } });
    }
    case "remove": {
      const after = data.afterFood ?? null;
      const page = await undoImportWrites(scope, input.kind, input.importId, after);
      if (page.rows === 0 && page.afterFood === after) return stage.next("finish", { data });
      const removed = data.removed + page.rows;
      return stage.next("remove", {
        cursor: `${removed}:${page.afterFood ?? ""}`,
        data: { ...data, removed, afterFood: page.afterFood },
        writes: page.writes,
      });
    }
    case "finish": {
      const left = await importedCounts(scope, input.kind, input.importId);
      const kept = left.rows + left.foods;
      const result: UndoResult = { removed: Math.max(0, data.total - kept), kept };
      return stage.done(result);
    }
    default:
      throw new PermanentJobError("unsupported", "This step of an undo is not known.");
  }
};
