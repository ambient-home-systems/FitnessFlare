import {
  type CatalogImportCounts,
  type CatalogImportProgress,
  type CatalogLeftOut,
  type ExerciseSource,
  emptyCatalogCounts,
  type Job,
  WGER_MEDIA,
} from "@fitnessflare/schema";
import type { CatalogImageInput, CatalogWriter } from "../data";
import {
  CATALOG_USER_AGENT,
  fitsCatalog,
  getPicture,
  nameKey,
  type SourceContext,
  type SourceExercise,
  SourceUnavailable,
} from "../providers/exercises";
import { readFreeExerciseDb } from "../providers/freeExerciseDb";
import { readWgerPage } from "../providers/wger";
import {
  PermanentJobError,
  RetryableJobError,
  type StageAnswer,
  type StageContext,
  stage,
} from "./runner";

// The catalog import (T3.5, Phase 3 plan §4.4, feature spec §55.1): a job of
// the owner's or an admin's that brings the exercise catalog into the
// install and brings it up to date. It reads nothing of any member's and
// writes only the catalog, through the writer the runner hands it.
//
// Stages:
// - `free_exercise_db`: the one file at its reviewed commit, `EXERCISES_A_STAGE` at a time.
// - `wger`: its API a page at a time. An exercise named as one of Free
//   Exercise DB's is not made again: its pictures are shown beside that one,
//   each with its own credit, and its words are not used (plan §4.3).
// - `pictures`: `PICTURES_A_STAGE` pictures fetched and stored a stage,
//   each checked by its first bytes.
// - `finish`: what neither source has any more is retired (an exercise) or
//   removed (a picture), and the counts are the result.
//
// Every write matches rows by their source and the source's ID, so a stage
// delivered twice, or the whole import run again, leaves each exercise once.

/** Exercises of Free Exercise DB saved a stage. */
export const EXERCISES_A_STAGE = 200;

/** Pictures fetched a stage: few, so that the source is read at a gentle pace. */
export const PICTURES_A_STAGE = 8;

/** What the job is made with. Both sources are always read. */
export type CatalogInput = { readonly sources: readonly ExerciseSource[] };

/** What the stages carry from one to the next: small, as a job's row must be. */
export type CatalogData = {
  /** When the import started: what it finds is marked seen at this time. */
  readonly startedAt: string;
  readonly counts: CatalogImportCounts;
  readonly progress: CatalogImportProgress;
  /** Pictures waiting to be fetched when the pictures stage began. */
  readonly pictureTotal: number | null;
};

function dataOf(context: StageContext): CatalogData {
  const data = context.data as CatalogData | null;
  if (data !== null && typeof data === "object" && "startedAt" in data) return data;
  return {
    startedAt: new Date().toISOString(),
    counts: emptyCatalogCounts(),
    progress: { phase: "exercises", source: "free_exercise_db", done: 0, total: null },
    pictureTotal: null,
  };
}

function writerOf(context: StageContext): CatalogWriter {
  if (context.tools.catalog === null) {
    throw new PermanentJobError(
      "not_admin",
      "Only the owner and admins bring in the exercise library.",
    );
  }
  return context.tools.catalog;
}

function sourceOf(context: StageContext): SourceContext {
  return { fetch: context.tools.fetch, userAgent: CATALOG_USER_AGENT };
}

/** Counts with more added. */
function plus(
  counts: CatalogImportCounts,
  more: Partial<Omit<CatalogImportCounts, "leftOut">> & {
    leftOut?: Partial<Record<CatalogLeftOut, number>>;
  },
): CatalogImportCounts {
  const leftOut = { ...counts.leftOut };
  for (const [reason, count] of Object.entries(more.leftOut ?? {}) as [CatalogLeftOut, number][]) {
    leftOut[reason] = (leftOut[reason] ?? 0) + count;
  }
  return {
    added: counts.added + (more.added ?? 0),
    updated: counts.updated + (more.updated ?? 0),
    unchanged: counts.unchanged + (more.unchanged ?? 0),
    retired: counts.retired + (more.retired ?? 0),
    picturesAdded: counts.picturesAdded + (more.picturesAdded ?? 0),
    picturesRemoved: counts.picturesRemoved + (more.picturesRemoved ?? 0),
    leftOut,
  };
}

/** A source that failed: tried again when it may answer later, otherwise the job fails saying so. */
async function reading<R>(source: ExerciseSource, read: () => Promise<R>): Promise<R> {
  try {
    return await read();
  } catch (error) {
    if (!(error instanceof SourceUnavailable)) throw error;
    if (error.busy) throw new RetryableJobError(`catalog: ${source} is busy (${error.message})`);
    throw new PermanentJobError(
      `source_unreadable`,
      `The exercise source could not be read (${source}: ${error.message}).`,
    );
  }
}

/** The pictures of exercises just saved, with the IDs the catalog gave them. */
function picturesOf(
  entries: readonly { exerciseId: string; exercise: SourceExercise }[],
): CatalogImageInput[] {
  return entries.flatMap(({ exerciseId, exercise }) =>
    exercise.pictures.map((picture) => ({
      exerciseId,
      source: exercise.source,
      sourceId: picture.sourceId,
      sort: picture.sort,
      license: picture.license,
      author: picture.author,
      sourceUrl: picture.sourceUrl,
    })),
  );
}

async function freeExerciseDb(context: StageContext): Promise<StageAnswer> {
  const catalog = writerOf(context);
  const data = dataOf(context);
  const read = await reading("free_exercise_db", () => readFreeExerciseDb(sourceOf(context)));
  const offset = Number(context.cursor ?? 0);
  const batch = read.exercises.slice(offset, offset + EXERCISES_A_STAGE);
  const saved = await catalog.saveExercises(batch, data.startedAt);
  const done = offset + batch.length;
  const counts = plus(data.counts, {
    added: saved.added,
    updated: saved.updated,
    unchanged: saved.unchanged,
    // What the file leaves out is counted once, with its first batch.
    ...(offset === 0 ? { leftOut: read.leftOut } : {}),
  });
  if (done < read.exercises.length) {
    return stage.next("free_exercise_db", {
      cursor: String(done),
      data: {
        ...data,
        counts,
        progress: {
          phase: "exercises",
          source: "free_exercise_db",
          done,
          total: read.exercises.length,
        },
      } satisfies CatalogData,
    });
  }
  return stage.next("wger", {
    cursor: "0",
    data: {
      ...data,
      counts,
      progress: { phase: "exercises", source: "wger", done: 0, total: null },
    } satisfies CatalogData,
  });
}

async function wger(context: StageContext): Promise<StageAnswer> {
  const catalog = writerOf(context);
  const data = dataOf(context);
  const offset = Number(context.cursor ?? 0);
  const page = await reading("wger", () => readWgerPage(sourceOf(context), offset));

  // Free Exercise DB's exercises by name: one of wger's with the same name
  // shows its pictures beside that one, and is not made again (plan §4.3).
  const twins = new Map(
    (await catalog.names("free_exercise_db")).map((row) => [nameKey(row.name), row.id] as const),
  );
  let counts = data.counts;
  const own: SourceExercise[] = [];
  const beside: { exerciseId: string; exercise: SourceExercise }[] = [];
  for (const entry of page.exercises) {
    counts = plus(counts, { leftOut: entry.leftOut });
    const exercise = entry.exercise;
    if (exercise === null) continue;
    const twin = twins.get(nameKey(exercise.name));
    if (twin !== undefined) {
      beside.push({ exerciseId: twin, exercise });
    } else if (exercise.instructions.length === 0) {
      // Nothing to show but a name: left out, its pictures with it.
      counts = plus(counts, { leftOut: { no_instructions: 1 } });
    } else if (!fitsCatalog(exercise.instructions)) {
      counts = plus(counts, { leftOut: { too_long: 1 } });
    } else if (
      exercise.pictures.length === 0 &&
      exercise.primaryMuscles.length + exercise.secondaryMuscles.length === 0
    ) {
      // No picture and no muscles for the diagram: nothing to draw (the
      // owner's decision of 25 Dec 2026, from the gate's library walk).
      counts = plus(counts, { leftOut: { nothing_to_draw: 1 } });
    } else {
      own.push(exercise);
    }
  }

  const saved = await catalog.saveExercises(own, data.startedAt);
  const made = own.flatMap((exercise) => {
    const exerciseId = saved.ids.get(exercise.sourceId);
    return exerciseId === undefined ? [] : [{ exerciseId, exercise }];
  });
  await catalog.saveImages(picturesOf([...made, ...beside]), data.startedAt);
  counts = plus(counts, { added: saved.added, updated: saved.updated, unchanged: saved.unchanged });

  const done = Math.min(page.total, page.next ?? page.total);
  if (page.next !== null) {
    return stage.next("wger", {
      cursor: String(page.next),
      data: {
        ...data,
        counts,
        progress: { phase: "exercises", source: "wger", done, total: page.total },
      } satisfies CatalogData,
    });
  }
  const pictureTotal = await catalog.pendingImageCount();
  return stage.next("pictures", {
    cursor: "0",
    data: {
      ...data,
      counts,
      progress: { phase: "pictures", source: null, done: 0, total: pictureTotal },
      pictureTotal,
    } satisfies CatalogData,
  });
}

async function pictures(context: StageContext): Promise<StageAnswer> {
  const catalog = writerOf(context);
  const data = dataOf(context);
  const before = Number(context.cursor ?? 0);
  const pending = await catalog.pendingImages(PICTURES_A_STAGE);
  if (pending.length === 0) {
    return stage.next("finish", {
      data: {
        ...data,
        progress: { phase: "finishing", source: null, done: 0, total: null },
      } satisfies CatalogData,
    });
  }

  let counts = data.counts;
  for (const picture of pending) {
    // Only wger has pictures, and they are fetched only from its own media.
    if (!picture.sourceUrl.startsWith(WGER_MEDIA)) {
      await catalog.dropImage(picture.id);
      counts = plus(counts, { leftOut: { picture_missing: 1 } });
      continue;
    }
    const fetched = await reading("wger", () => getPicture(sourceOf(context), picture.sourceUrl));
    if ("missing" in fetched) {
      await catalog.dropImage(picture.id);
      counts = plus(counts, { leftOut: { [fetched.missing]: 1 } });
      continue;
    }
    const stored = await catalog.storeImage(picture.id, fetched.bytes);
    if (stored === "stored") {
      counts = plus(counts, { picturesAdded: 1 });
    } else {
      await catalog.dropImage(picture.id);
      counts = plus(counts, { leftOut: { [stored]: 1 } });
    }
  }
  const done = before + pending.length;
  return stage.next("pictures", {
    cursor: String(done),
    data: {
      ...data,
      counts,
      progress: {
        phase: "pictures",
        source: null,
        done,
        total: Math.max(done, data.pictureTotal ?? done),
      },
    } satisfies CatalogData,
  });
}

async function finish(context: StageContext): Promise<StageAnswer> {
  const catalog = writerOf(context);
  const data = dataOf(context);
  let retired = 0;
  let removed = 0;
  for (const source of ["free_exercise_db", "wger"] as const) {
    retired += await catalog.retireUnseen(source, data.startedAt);
    removed += await catalog.removeUnseenImages(source, data.startedAt);
  }
  const counts = plus(data.counts, { retired, picturesRemoved: removed });
  return stage.done(counts);
}

/** The `catalog_import` job's handler, a stage at a time. */
export async function importCatalog(job: Job, context: StageContext): Promise<StageAnswer> {
  switch (job.stage) {
    case "free_exercise_db":
      return await freeExerciseDb(context);
    case "wger":
      return await wger(context);
    case "pictures":
      return await pictures(context);
    case "finish":
      return await finish(context);
    default:
      throw new PermanentJobError("unknown_stage", "The import reached a stage it does not know.");
  }
}

/** The stage a new import starts at. */
export const FIRST_CATALOG_STAGE = "free_exercise_db";
