import { z } from "zod";
import { Id } from "./id";
import { Timestamp } from "./primitives";
import { CatalogExercise, CatalogExerciseSummary, ExerciseSource } from "./training";

/*
 * The exercise catalog on the server (Phase 3 plan §4.1 and §4.4, feature
 * spec §41 and §55; T3.5): where each source is read from, what the read
 * routes answer, and the import an owner or admin runs, with what it shows
 * while it works and when it ends.
 *
 * The catalog itself is never in this repository: an install's owner brings
 * it in from the sources below. `docs/licenses/exercise-sources.md` records
 * each source's license as read, the date, and the commit or API version.
 */

/**
 * The commit of Free Exercise DB that is read, so that what an install
 * imports is what was reviewed (plan §4.4; T3.3 read it on 21 Dec 2026).
 * Moving it means reading the source again and updating the record above.
 */
export const FREE_EXERCISE_DB_COMMIT = "a304abf2afcf2d2e89db658431f2a1ae52b5ebf1";

/** Free Exercise DB's combined file at that commit. */
export const FREE_EXERCISE_DB_URL = `https://raw.githubusercontent.com/yuhonas/free-exercise-db/${FREE_EXERCISE_DB_COMMIT}/dist/exercises.json`;

/** An exercise of Free Exercise DB at that commit, for its credit's link. */
export function freeExerciseDbUrl(sourceId: string): string {
  return `https://github.com/yuhonas/free-exercise-db/blob/${FREE_EXERCISE_DB_COMMIT}/exercises/${encodeURIComponent(sourceId)}.json`;
}

/** wger's public API: read without a key (T3.3). */
export const WGER_API = "https://wger.de/api/v2/";

/** Where wger keeps its pictures. A picture is fetched only from under this address. */
export const WGER_MEDIA = "https://wger.de/media/";

/** An exercise's page at wger, for its credit's link. */
export function wgerExerciseUrl(sourceId: string): string {
  return `https://wger.de/en/exercise/${encodeURIComponent(sourceId)}/view-base`;
}

// ---------------------------------------------------------------------------
// The read routes: any member, through their own profile.

/** `GET /catalog/exercises`: the whole catalog's short form, retired ones marked. */
export const CatalogExercisesResponse = z.object({ exercises: z.array(CatalogExerciseSummary) });
export type CatalogExercisesResponse = z.infer<typeof CatalogExercisesResponse>;

/** `GET /catalog/exercises/:id`: one exercise whole, with its stored pictures. */
export const CatalogExerciseResponse = z.object({ exercise: CatalogExercise });
export type CatalogExerciseResponse = z.infer<typeof CatalogExerciseResponse>;

/**
 * What one source has given the install (feature spec §55): its exercises
 * still at the source, those it no longer has, its pictures stored, and when
 * an import last read it (null: never).
 */
export const CatalogSourceStatus = z.object({
  source: ExerciseSource,
  exercises: z.number().int().min(0),
  retired: z.number().int().min(0),
  pictures: z.number().int().min(0),
  lastImportedAt: Timestamp.nullable(),
});
export type CatalogSourceStatus = z.infer<typeof CatalogSourceStatus>;

/** `GET /catalog/sources`: every source, in the order of `EXERCISE_SOURCES`, for Credits. */
export const CatalogSourcesResponse = z.object({ sources: z.array(CatalogSourceStatus) });
export type CatalogSourcesResponse = z.infer<typeof CatalogSourcesResponse>;

// ---------------------------------------------------------------------------
// The import (`catalog_import`), for the owner and admins.

/**
 * Why an entry was left out (feature spec §55.1: counted, never an error):
 * a license this app does not take; a picture that is not an image, too
 * large, or gone from its address; an exercise with no instructions and no
 * twin to show beside; one whose instructions are longer than the catalog
 * holds; one with no picture and no muscles, which leaves nothing to draw
 * (the owner's decision of 25 Dec 2026, from the gate's library walk).
 */
export const CATALOG_LEFT_OUT = [
  "license",
  "not_image",
  "picture_too_large",
  "picture_missing",
  "no_instructions",
  "too_long",
  "nothing_to_draw",
] as const;
export const CatalogLeftOut = z.enum(CATALOG_LEFT_OUT);
export type CatalogLeftOut = z.infer<typeof CatalogLeftOut>;

/** What an import did, so far or in all. */
export const CatalogImportCounts = z.object({
  added: z.number().int().min(0),
  updated: z.number().int().min(0),
  unchanged: z.number().int().min(0),
  /** No longer at their source: retired, never deleted, since workouts name them. */
  retired: z.number().int().min(0),
  picturesAdded: z.number().int().min(0),
  picturesRemoved: z.number().int().min(0),
  /**
   * Partial: an import saved before a reason was added has no count for it
   * (`nothing_to_draw`, 25 Dec 2026), and is still read.
   */
  leftOut: z.partialRecord(CatalogLeftOut, z.number().int().min(0)),
});
export type CatalogImportCounts = z.infer<typeof CatalogImportCounts>;

export function emptyCatalogCounts(): CatalogImportCounts {
  return {
    added: 0,
    updated: 0,
    unchanged: 0,
    retired: 0,
    picturesAdded: 0,
    picturesRemoved: 0,
    leftOut: Object.fromEntries(CATALOG_LEFT_OUT.map((reason) => [reason, 0])) as Record<
      CatalogLeftOut,
      number
    >,
  };
}

/**
 * How far an import has got ("Reading exercises: 600 of 870", "Fetching
 * pictures: 120 of 410"). `total` is null where it is not known yet.
 */
export const CatalogImportProgress = z.object({
  phase: z.enum(["exercises", "pictures", "finishing"]),
  source: ExerciseSource.nullable(),
  done: z.number().int().min(0),
  total: z.number().int().min(0).nullable(),
});
export type CatalogImportProgress = z.infer<typeof CatalogImportProgress>;

/**
 * An import as its screen shows it. `failure` is the job's error code:
 * `not_admin` when its member stopped being the owner or an admin, or why a
 * source could not be read.
 */
export const CatalogImportView = z.object({
  id: Id,
  status: z.enum(["working", "done", "failed", "cancelled"]),
  progress: CatalogImportProgress.nullable(),
  counts: CatalogImportCounts,
  failure: z.string().nullable(),
  startedAt: Timestamp,
  finishedAt: Timestamp.nullable(),
});
export type CatalogImportView = z.infer<typeof CatalogImportView>;

/** `GET /catalog/imports`: the latest import the member ran, and where the sources stand. */
export const CatalogImportsResponse = z.object({
  import: CatalogImportView.nullable(),
  sources: z.array(CatalogSourceStatus),
});
export type CatalogImportsResponse = z.infer<typeof CatalogImportsResponse>;

/** `POST /catalog/imports`: starts one, with the client's ID. */
export const StartCatalogImportRequest = z.object({ id: Id }).strict();
export type StartCatalogImportRequest = z.infer<typeof StartCatalogImportRequest>;
