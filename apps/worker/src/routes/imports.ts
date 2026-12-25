import {
  addDays,
  answersProblem,
  badReasonText,
  CreateImportRequest,
  csvRecord,
  type ExerciseMatch,
  ExerciseNamesRequest,
  type ExerciseNameView,
  exerciseRef,
  type FileScan,
  guardText,
  Id,
  ImportAnswers,
  type ImportDetail,
  type ImportJobView,
  type ImportSummary,
  type ImportsResponse,
  type Job,
  LIMITS,
  localDateOf,
  mappingView,
  newId,
  OPEN_IMPORT_STATUSES,
  type ReviewView,
  type SavedMappingsResponse,
  StartImportRequest,
  UndoImportRequest,
} from "@fitnessflare/schema";
import { type Context, Hono } from "hono";
import type { AppEnv } from "../auth/types";
import {
  cancelJob,
  choosable,
  createJob,
  exerciseLibrary,
  importedCounts,
  importFileAsset,
  type JobRun,
  listJobRuns,
  listMealTypes,
  listSavedMappings,
  loadJobRun,
  type NewExercise,
  readWorkFile,
  removeImportFiles,
  resumeJob,
  type Scope,
  systemScope,
} from "../data";
import { errorBody, jsonBody, notFound } from "../http";
import type {
  BadRow,
  ImportData,
  ImportInput,
  ImportResult,
  PartFile,
  ReviewFile,
  ReviewResult,
  UndoData,
  UndoInput,
  UndoResult,
} from "../jobs/imports";
import { NEW_IMPORT_DATA, stageAfterMapping } from "../jobs/imports";
import { queueJob } from "../jobs/queue";
import { profileRoute } from "./profiles";

// Importing (T2.14, Phase 2 plan §8, feature spec §31). An import is an
// `import_csv` job of the member's own, and undoing it an `import_undo` job
// naming it. These routes make them, hand the member's answers to them, and
// show where each stands; the work is done by `src/jobs/imports.ts`.

/** A finished import's file is kept this long for "Try again" (§31.5), as the sweep keeps it. */
const KEPT_DAYS = 7;

const dataOf = (run: JobRun): ImportData => ({
  ...NEW_IMPORT_DATA,
  ...((run.work.data as Partial<ImportData> | null) ?? {}),
});

/** The day seven days after a moment, when a file or a review is let go. */
const keptUntil = (from: string) => addDays(localDateOf(new Date(from)), KEPT_DAYS);

/** Where an import stands, from its job and its undo's (§31.1). */
function statusOf(run: JobRun, undo: JobRun | undefined): ImportSummary["status"] {
  if (undo && undo.job.status !== "failed" && undo.job.status !== "cancelled") {
    return undo.job.status === "done" ? "undone" : "undoing";
  }
  const { job } = run;
  switch (job.status) {
    case "queued":
    case "running":
      return job.stage === "write" || job.stage === "finish" ? "importing" : "reading";
    case "review":
      // A workout file's exercise names are answered as part of its mapping (T3.26).
      return job.stage === "scan" || job.stage === "names" ? "mapping" : "review";
    case "done":
      return "done";
    case "failed":
      return "failed";
    case "cancelled":
      // Stopped while writing: what was written stays, and it reads as done (§31.5).
      return dataOf(run).choices !== null ? "done" : "cancelled";
  }
}

function summaryOf(run: JobRun, undo: JobRun | undefined): ImportSummary {
  const input = run.input as ImportInput;
  const status = statusOf(run, undo);
  const data = dataOf(run);
  const progress =
    status === "importing"
      ? { done: data.attempted + data.skippedExisting + data.skippedRange, total: data.total }
      : status === "undoing" && undo
        ? {
            done: (undo.work.data as UndoData | null)?.removed ?? 0,
            total: (undo.work.data as UndoData | null)?.total ?? 0,
          }
        : null;
  return {
    id: run.job.id,
    fileName: input.fileName,
    kind: input.kind,
    createdAt: run.job.createdAt,
    status,
    progress,
    expired: run.job.status === "cancelled" && run.job.error?.code === "review_expired",
  };
}

/** The member's imports and their undos, each import with its latest undo. */
async function importRuns(scope: Scope): Promise<{ run: JobRun; undo: JobRun | undefined }[]> {
  const runs = await listJobRuns(scope, ["import_csv", "import_undo"]);
  const undos = runs.filter((r) => r.job.kind === "import_undo");
  return runs
    .filter((r) => r.job.kind === "import_csv")
    .map((run) => ({
      run,
      undo: undos.find((u) => (u.input as UndoInput).importId === run.job.id),
    }));
}

async function importRun(
  scope: Scope,
  id: string,
): Promise<{ run: JobRun; undo: JobRun | undefined } | null> {
  if (!Id.safeParse(id).success) return null;
  const run = await loadJobRun(scope, id);
  if (run === null || run.job.kind !== "import_csv") return null;
  const undos = await listJobRuns(scope, ["import_undo"]);
  return { run, undo: undos.find((u) => (u.input as UndoInput).importId === id) };
}

/** The job's view past review (§31.5, §31.6), or null before it. */
async function jobView(
  scope: Scope,
  run: JobRun,
  undo: JobRun | undefined,
  status: ImportSummary["status"],
): Promise<ImportJobView | null> {
  const input = run.input as ImportInput;
  const data = dataOf(run);
  const file = await importFileAsset(scope, input.fileId);
  const fileKeptUntil = file === null ? null : keptUntil(run.job.createdAt);
  if (status === "undoing" && undo) {
    const u = (undo.work.data as UndoData | null) ?? { total: 0, removed: 0 };
    return { state: "undoing", removed: u.removed, total: u.total };
  }
  if (status === "undone" && undo) {
    const result = undo.job.result as UndoResult;
    return { state: "undone", removed: result.removed, kept: result.kept, fileKeptUntil };
  }
  switch (run.job.status) {
    case "done": {
      const result = run.job.result as ImportResult;
      return { state: "done", stopped: false, ...result, exercisesMade: result.exercisesMade ?? 0 };
    }
    case "failed": {
      const counts = await importedCounts(scope, input.kind, run.job.id);
      return {
        state: "failed",
        failure: run.job.error?.code ?? "server",
        written: counts.rows,
        fileKeptUntil,
      };
    }
    case "cancelled": {
      if (data.choices === null) return { state: "cancelled" };
      const counts = await importedCounts(scope, input.kind, run.job.id);
      return {
        state: "done",
        stopped: true,
        written: counts.rows,
        skippedExisting: data.skippedExisting,
        skippedRange: data.skippedRange,
        bad: data.bad,
        foodsMade: input.kind === "diary" ? counts.foods : 0,
        exercisesMade: input.kind === "workouts" ? counts.foods : 0,
        first: data.first,
        last: data.last,
      };
    }
    default:
      if (status === "importing") {
        return { state: "importing", written: data.attempted, total: data.total, stopping: false };
      }
      return null;
  }
}

/** Everything the screens show of an import, at the step it is on. */
async function detailOf(
  scope: Scope,
  run: JobRun,
  undo: JobRun | undefined,
): Promise<ImportDetail> {
  const summary = summaryOf(run, undo);
  const input = run.input as ImportInput;
  const data = dataOf(run);
  let mapping: ImportDetail["mapping"] = null;
  let exerciseNames: ExerciseNameView[] | null = null;
  let review: ReviewView | null = null;
  if (summary.status === "mapping" && run.job.stage === "names" && data.namesId !== null) {
    exerciseNames = (await readWorkFile(scope, data.namesId)) as ExerciseNameView[] | null;
  } else if (summary.status === "mapping" && data.scanId !== null) {
    const scan = (await readWorkFile(scope, data.scanId)) as FileScan | null;
    if (scan !== null) {
      const types = await listMealTypes(scope);
      mapping = {
        ...mappingView(input.kind, scan, types),
        mealTypeRoom: Math.max(0, LIMITS.mealTypes - types.length),
      };
    }
  }
  if (summary.status === "review" && data.reviewId !== null) {
    const file = (await readWorkFile(scope, data.reviewId)) as ReviewFile | null;
    const result = run.job.result as ReviewResult | null;
    if (file !== null && result !== null) {
      review = {
        counts: result.counts,
        first: result.first,
        last: result.last,
        days: result.days,
        sample: file.sample,
        bad: { count: result.bad, first: file.bad },
        existingDays: result.existingDays,
        distinctFoods: result.distinctFoods,
        rowsByDay: file.rowsByDay,
        keptUntil: keptUntil(run.job.updatedAt),
      };
    }
  }
  return {
    import: summary,
    fileId: input.fileId,
    mapping,
    exerciseNames,
    review,
    job: await jobView(scope, run, undo, summary.status),
  };
}

const conflict = (c: Context<AppEnv>, code: string, message: string, extra: object = {}) =>
  c.json({ ...errorBody(code, message), ...extra }, 409);

/** Sets an import going again at a stage, with its data changed, and sends the stage's message. */
async function carryOn(
  c: Context<AppEnv>,
  run: JobRun,
  next: { stage: string; cursor: string | null; data: ImportData },
): Promise<Job | null> {
  const scope = c.get("scope");
  const job = await resumeJob(scope, run.job.id, run.job.version, {
    stage: next.stage,
    work: { cursor: next.cursor, steps: run.work.steps, data: next.data },
  });
  if (job !== null) await queueJob(c.env, scope, job);
  return job;
}

/** The detail of an import after a change, read again. */
async function detailAfter(c: Context<AppEnv>, id: string) {
  const found = await importRun(c.get("scope"), id);
  if (found === null) return notFound(c);
  return c.json(await detailOf(c.get("scope"), found.run, found.undo));
}

/** `/api/v1/profiles/:profileId/imports`: the member's own imports. */
export const importRoutes = new Hono<AppEnv>()
  .get("/", profileRoute("jobs", "read"), async (c) => {
    const runs = await importRuns(c.get("scope"));
    const body: ImportsResponse = { imports: runs.map((r) => summaryOf(r.run, r.undo)) };
    return c.json(body);
  })
  // Starts an import of a file already uploaded as an asset of kind `import`.
  // One import at a time is not finished (feature spec §18.7).
  .post("/", profileRoute("jobs", "write"), jsonBody(CreateImportRequest), async (c) => {
    const scope = c.get("scope");
    const request = c.req.valid("json");
    const same = await importRun(scope, request.id);
    if (same !== null) return c.json(await detailOf(scope, same.run, same.undo));
    const file = await importFileAsset(scope, request.assetId);
    if (file === null) {
      return c.json(errorBody("file_not_sent", "The file has not been sent"), 422);
    }
    const open = (await importRuns(scope)).find((r) =>
      OPEN_IMPORT_STATUSES.includes(statusOf(r.run, r.undo)),
    );
    if (open) {
      return conflict(c, "import_open", "Another import is not finished", {
        importId: open.run.job.id,
      });
    }
    const input: ImportInput = {
      fileId: request.assetId,
      kind: request.kind,
      fileName: request.fileName,
      timeZone: c.get("actor").member.timeZone,
    };
    const made = await createJob(scope, {
      id: request.id,
      kind: "import_csv",
      stage: "scan",
      input,
    });
    if ("idTaken" in made) return conflict(c, "id_taken", "This ID is taken");
    if ("created" in made) await queueJob(c.env, scope, made.created);
    const found = await importRun(scope, request.id);
    if (found === null) return notFound(c);
    return c.json(await detailOf(scope, found.run, found.undo), "created" in made ? 201 : 200);
  })
  .get("/:id", profileRoute("jobs", "read"), async (c) => {
    const found = await importRun(c.get("scope"), c.req.param("id"));
    if (found === null) return notFound(c);
    return c.json(await detailOf(c.get("scope"), found.run, found.undo));
  })
  // The member's mapping (§31.3). New meal types are given their IDs here.
  .post("/:id/mapping", profileRoute("jobs", "write"), jsonBody(ImportAnswers), async (c) => {
    const scope = c.get("scope");
    const found = await importRun(scope, c.req.param("id"));
    if (found === null) return notFound(c);
    const { run } = found;
    if (run.job.status !== "review" || run.job.stage !== "scan") {
      return conflict(c, "not_mapping", "This import is not waiting for its mapping");
    }
    const answers = c.req.valid("json");
    const input = run.input as ImportInput;
    const data = dataOf(run);
    const problem = answersProblem(input.kind, data.columns, answers);
    if (problem !== null) return c.json(errorBody("invalid_mapping", problem), 422);
    const types = await listMealTypes(scope);
    const chosen = Object.entries(answers.mealTypes);
    if (chosen.some(([, type]) => type !== "new" && !types.some((t) => t.id === type))) {
      return c.json(errorBody("invalid_mapping", "A meal type is not yours"), 422);
    }
    const newMealTypes = chosen
      .filter(([, type]) => type === "new")
      .map(([name]) => ({ id: newId(), name: name.trim().slice(0, LIMITS.nameLength) }));
    if (types.length + newMealTypes.length > LIMITS.mealTypes) {
      return c.json(
        errorBody("too_many_meal_types", "That is more meal types than a member keeps"),
        422,
      );
    }
    const job = await carryOn(c, run, {
      stage: stageAfterMapping(input.kind),
      cursor: null,
      data: { ...data, answers, newMealTypes },
    });
    if (job === null) return conflict(c, "version_conflict", "This import changed; read it again");
    return detailAfter(c, run.job.id);
  })
  // A workout file's exercise names answered (feature spec §74.2): every
  // name has an exercise the member may name, "Make my own" or "Leave these
  // rows out". Exercises to be made are given their IDs here.
  .post(
    "/:id/exercises",
    profileRoute("jobs", "write"),
    jsonBody(ExerciseNamesRequest),
    async (c) => {
      const scope = c.get("scope");
      const found = await importRun(scope, c.req.param("id"));
      if (found === null) return notFound(c);
      const { run } = found;
      if (run.job.status !== "review" || run.job.stage !== "names") {
        return conflict(c, "not_naming", "This import is not waiting for its exercise names");
      }
      const data = dataOf(run);
      const views =
        data.namesId === null
          ? null
          : ((await readWorkFile(scope, data.namesId)) as ExerciseNameView[] | null);
      if (views === null) return conflict(c, "file_gone", "The file is no longer kept");
      const answers = c.req.valid("json").names;
      const unknown = Object.keys(answers).filter((name) => !views.some((v) => v.name === name));
      if (unknown.length > 0 || views.some((view) => answers[view.name] === undefined)) {
        return c.json(errorBody("invalid_names", "Each of the file's names needs an answer"), 422);
      }
      const library = await exerciseLibrary(scope);
      const choices: Record<string, ExerciseMatch | "skip"> = {};
      const newExercises: NewExercise[] = [];
      for (const view of views) {
        const answer = answers[view.name];
        if (answer === "skip") choices[view.name] = "skip";
        else if (answer === "own") {
          const made: NewExercise = {
            id: newId(),
            name: view.name.slice(0, LIMITS.nameLength),
            records: view.records,
          };
          newExercises.push(made);
          choices[view.name] = {
            ref: exerciseRef("own", made.id),
            name: made.name,
            records: made.records,
          };
        } else if (answer !== undefined) {
          const match = choosable(library, answer.ref);
          if (match === null) {
            return c.json(errorBody("invalid_names", "An exercise is not one you can choose"), 422);
          }
          choices[view.name] = match;
        }
      }
      if (library.ownCount + newExercises.length > LIMITS.ownExercises) {
        return c.json(
          errorBody("too_many_exercises", "That is more exercises than a member makes"),
          422,
        );
      }
      const job = await carryOn(c, run, {
        stage: "read",
        cursor: null,
        data: { ...data, exerciseChoices: choices, newExercises },
      });
      if (job === null) {
        return conflict(c, "version_conflict", "This import changed; read it again");
      }
      return detailAfter(c, run.job.id);
    },
  )
  // Review accepted (§31.4): writing starts.
  .post("/:id/start", profileRoute("jobs", "write"), jsonBody(StartImportRequest), async (c) => {
    const scope = c.get("scope");
    const found = await importRun(scope, c.req.param("id"));
    if (found === null) return notFound(c);
    const { run } = found;
    if (run.job.status !== "review" || run.job.stage !== "match") {
      return conflict(c, "not_review", "This import is not waiting for review");
    }
    const job = await carryOn(c, run, {
      stage: "write",
      cursor: null,
      data: { ...dataOf(run), choices: c.req.valid("json") },
    });
    if (job === null) return conflict(c, "version_conflict", "This import changed; read it again");
    return detailAfter(c, run.job.id);
  })
  // "Cancel import" before writing removes the file; "Stop" while writing
  // keeps what was written, which can be undone (§31.4, §31.5).
  .post("/:id/cancel", profileRoute("jobs", "write"), async (c) => {
    const scope = c.get("scope");
    const found = await importRun(scope, c.req.param("id"));
    if (found === null) return notFound(c);
    const job = await cancelJob(scope, found.run.job.id);
    if (job === null) return notFound(c);
    const after = await loadJobRun(scope, job.id);
    if (job.status === "cancelled" && after !== null && dataOf(after).choices === null) {
      const data = dataOf(after);
      await removeImportFiles(scope, [
        (after.input as ImportInput).fileId,
        ...(data.scanId ? [data.scanId] : []),
        ...(data.namesId ? [data.namesId] : []),
        ...data.parts.map((p) => p.id),
        ...(data.reviewId ? [data.reviewId] : []),
      ]);
    }
    return detailAfter(c, job.id);
  })
  // "Try again" (§31.5): a failed import carries on from the stage it failed
  // at, with the rows it read and the IDs they were given, so no row is
  // written twice. Its file must still be kept.
  .post("/:id/retry", profileRoute("jobs", "write"), async (c) => {
    const scope = c.get("scope");
    const found = await importRun(scope, c.req.param("id"));
    if (found === null) return notFound(c);
    const { run } = found;
    if (run.job.status !== "failed") return conflict(c, "not_failed", "This import has not failed");
    if ((await importFileAsset(scope, (run.input as ImportInput).fileId)) === null) {
      return conflict(c, "file_gone", "The file is no longer kept. Choose it again.");
    }
    const open = (await importRuns(scope)).find(
      (r) => r.run.job.id !== run.job.id && OPEN_IMPORT_STATUSES.includes(statusOf(r.run, r.undo)),
    );
    if (open) {
      return conflict(c, "import_open", "Another import is not finished", {
        importId: open.run.job.id,
      });
    }
    const job = await carryOn(c, run, {
      stage: run.job.stage ?? "scan",
      cursor: run.work.cursor,
      data: dataOf(run),
    });
    if (job === null) return conflict(c, "version_conflict", "This import changed; read it again");
    return detailAfter(c, run.job.id);
  })
  // "Undo this import" (§31.6): a job of its own, with the client's ID.
  .post("/:id/undo", profileRoute("jobs", "write"), jsonBody(UndoImportRequest), async (c) => {
    const scope = c.get("scope");
    const found = await importRun(scope, c.req.param("id"));
    if (found === null) return notFound(c);
    const { run, undo } = found;
    const request = c.req.valid("json");
    if (undo && undo.job.id === request.id) return detailAfter(c, run.job.id);
    const status = statusOf(run, undo);
    const input = run.input as ImportInput;
    const wrote =
      status === "done" ||
      (status === "failed" && (await importedCounts(scope, input.kind, run.job.id)).rows > 0);
    if (!wrote) return conflict(c, "nothing_to_undo", "This import has written nothing to undo");
    const open = (await importRuns(scope)).find((r) =>
      OPEN_IMPORT_STATUSES.includes(statusOf(r.run, r.undo)),
    );
    if (open) {
      return conflict(c, "import_open", "Another import is not finished", {
        importId: open.run.job.id,
      });
    }
    const undoInput: UndoInput = { importId: run.job.id, kind: input.kind };
    const made = await createJob(scope, {
      id: request.id,
      kind: "import_undo",
      stage: "count",
      input: undoInput,
    });
    if ("idTaken" in made) return conflict(c, "id_taken", "This ID is taken");
    if ("created" in made) await queueJob(c.env, scope, made.created);
    return detailAfter(c, run.job.id);
  })
  // "Download these rows" (§31.4): the rows that could not be imported, as
  // the file had them, with why. Each cell is guarded, so a spreadsheet runs
  // none of them.
  .get("/:id/bad-rows", profileRoute("jobs", "read"), async (c) => {
    const scope = c.get("scope");
    const found = await importRun(scope, c.req.param("id"));
    if (found === null) return notFound(c);
    const data = dataOf(found.run);
    const scan =
      data.scanId === null ? null : ((await readWorkFile(scope, data.scanId)) as FileScan | null);
    if (scan === null) return conflict(c, "file_gone", "The file is no longer kept");
    const parts = [...data.parts];
    const encoder = new TextEncoder();
    const line = (cells: string[]) => encoder.encode(csvRecord(cells.map(guardText)));
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(line(["line", ...scan.columns.map((col) => col.header), "problem"]));
      },
      async pull(controller) {
        const next = parts.shift();
        if (next === undefined) {
          controller.close();
          return;
        }
        const part = (await readWorkFile(scope, next.id)) as PartFile | null;
        for (const row of (part?.bad ?? []) as BadRow[]) {
          controller.enqueue(line([String(row.line), ...row.cells, badReasonText(row.reason)]));
        }
      },
    });
    return new Response(body, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="fitnessflare-rows-not-imported.csv"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  });

/**
 * `/api/v1/import-mappings`: the install's saved mappings, for any member to
 * fill a mapping screen with (§8.2). They hold no member's data.
 */
export const importMappingRoutes = new Hono<AppEnv>().get("/", async (c) => {
  const body: SavedMappingsResponse = {
    mappings: await listSavedMappings(systemScope(c.env.database, "the install's saved mappings")),
  };
  return c.json(body);
});
