import type { LocalDate, Timestamp, TransferFile } from "@fitnessflare/schema";

/*
 * What Your data's screens are given (T2.12, feature spec §31 and §32).
 * Importing and the export are jobs (the Phase 2 plan's §4); T2.14 and
 * T2.17 map a job's `result` to these shapes. Counts are rows; a day is the
 * phone's local date.
 */

/** Where an import stands, as the Import screen lists it (§31.1). */
export type ImportStatus =
  | "reading"
  | "mapping"
  | "review"
  | "importing"
  | "done"
  | "failed"
  | "cancelled"
  | "undoing"
  | "undone";

/** An import, as the Import screen lists it. */
export type ImportSummary = {
  id: string;
  fileName: string;
  kind: TransferFile;
  createdAt: Timestamp;
  status: ImportStatus;
  /** How far a job at work has got, for "Importing" and "Undoing". */
  progress: { done: number; total: number } | null;
  /** A cancelled review that was left for seven days (§31.4). */
  expired: boolean;
};

/** Why a file was refused on the phone or by the server, before the job started (§31.2). */
export type FileRefusal = { why: "notCsv" } | { why: "empty" } | { why: "tooLarge"; bytes: number };

/** Choosing a file (§31.2). */
export type ChooseState =
  | { step: "choosing" }
  | { step: "refused"; refusal: FileRefusal }
  | { step: "sending"; share: number }
  | { step: "reading" }
  /** Sending the file or starting its import failed; the file is still chosen (T2.21). */
  | { step: "failed" };

/** A file the member has chosen, before it is sent. */
export type ChosenFile = { name: string; bytes: number };

/** One of the file's columns, with its first values and what it is matched to (§31.3). */
export type MappingColumn = {
  header: string;
  /** The first three values, for the member's eyes alone. */
  samples: string[];
  /** This app's column it is matched to, or null for "Leave out". */
  field: string | null;
  /** Matched by its header without asking. */
  matched: boolean;
};

/** One of this app's fields for the kind of file, for the pickers. */
export type MappingField = { name: string; label: string };

/** Something the file cannot say, asked only when it arises (§31.3). */
export type MappingQuestion =
  | {
      kind: "dateOrder";
      /** A date from the file that reads two ways. */
      example: string;
      /** The example as each order reads it, "3 April 2026". */
      reads: Partial<Record<"dmy" | "mdy" | "ymd", string>>;
      answer: "dmy" | "mdy" | "ymd" | null;
    }
  | { kind: "decimal"; example: string; answer: "point" | "comma" | null }
  | {
      kind: "unit";
      /** This app's column the unit is for. */
      field: string;
      label: string;
      header: string;
      choices: { value: string; label: string }[];
      answer: string | null;
    };

/** A meal name in a diary file that is not one of the member's meal types. */
export type MealName = {
  name: string;
  rows: number;
  /** One of the member's meal types by ID, "new", or null before it is answered. */
  mealType: string | "new" | null;
};

/** A mapping saved in the install, by the owner or an admin (§31.3). It holds no value from a file. */
export type SavedMapping = { id: string; name: string; kind: TransferFile };

/** Mapping (§31.3), as the page gives it. */
export type Mapping = {
  fileName: string;
  kind: TransferFile;
  columns: MappingColumn[];
  fields: MappingField[];
  /** What the kind needs, in order: this app's column names. */
  needs: MappingField[];
  questions: MappingQuestion[];
  /** A diary only: meal names that are not the member's. */
  mealNames: MealName[];
  mealTypes: { id: string; name: string }[];
  /** How many more meal types the member can have. */
  mealTypeRoom: number;
  /** A diary with a total for each meal and no foods. */
  totalsOnly: boolean;
  saved: SavedMapping[];
  /** The saved mapping in use, and the headers it names that this file lacks. */
  applied: { id: string; name: string; missing: string[] } | null;
};

/** Why a row cannot be imported (§31.4), with the field it concerns. */
export type BadReason =
  | { why: "date" }
  | { why: "range"; field: string }
  | { why: "missing"; field: string }
  | { why: "tooLong"; field: string }
  | { why: "notNumber"; field: string }
  | { why: "under18" }
  /** A body fat estimate on a day the profile has no adult's birth date (§22.3). */
  | { why: "estimate" };

/** Review (§31.4), as the page gives it. */
export type Review = {
  fileName: string;
  kind: TransferFile;
  /** Rows of each kind that will be written. A measurements file can hold several. */
  counts: { label: string; rows: number }[];
  /** The days the rows span, before any range. */
  first: LocalDate | null;
  last: LocalDate | null;
  days: number;
  /** The first ten rows as they will be stored, in the member's units, as display text. */
  sample: { columns: string[]; rows: string[][] };
  bad: { count: number; first: { line: number; reason: BadReason }[] };
  /** Days in the file that already have something of this kind here. */
  existingDays: number;
  /** A diary: how many different foods it names. Null for other kinds. */
  distinctFoods: number | null;
  /** Rows in each day, so a range's count can be worked out on the phone. */
  rowsByDay: [LocalDate, number][];
  /** The day the review is cancelled if left. */
  keptUntil: LocalDate;
};

/** What the member chose at review. */
export type ReviewChoices = {
  addToExisting: boolean;
  from: LocalDate | null;
  to: LocalDate | null;
  makeFoods: boolean;
};

/** Why an import job failed, a code the job can end with (§31.5). */
export type ImportFailure =
  | "fileGone"
  | "unreadable"
  | "tooManyRows"
  | "empty"
  | "stuck"
  | "server";

/** An import past review: writing, its result, and undoing it (§31.5, §31.6). */
export type ImportJob =
  | { state: "importing"; written: number; total: number; stopping: boolean }
  | {
      state: "done";
      /** Ended by "Stop". */
      stopped: boolean;
      written: number;
      skippedExisting: number;
      skippedRange: number;
      bad: number;
      foodsMade: number;
      first: LocalDate | null;
      last: LocalDate | null;
    }
  | {
      state: "failed";
      failure: ImportFailure;
      written: number;
      /** The day the file is removed; null once it has been. */
      fileKeptUntil: LocalDate | null;
    }
  | { state: "undoing"; removed: number; total: number }
  | { state: "undone"; removed: number; kept: number; fileKeptUntil: LocalDate | null }
  | { state: "cancelled" };

/** Why an export failed (§32). */
export type ExportFailure = "tooLarge" | "stuck" | "server";

/** The member's export (§32): one at a time. */
export type ExportState =
  | { state: "none"; removedOn: LocalDate | null }
  | { state: "making"; withPhotos: boolean }
  | {
      state: "ready";
      bytes: number;
      madeAt: Timestamp;
      removesOn: LocalDate;
      withPhotos: boolean;
    }
  | { state: "failed"; failure: ExportFailure; withPhotos: boolean };
