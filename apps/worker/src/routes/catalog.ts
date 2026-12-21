import {
  type CatalogExerciseResponse,
  type CatalogExercisesResponse,
  CatalogImportCounts,
  CatalogImportProgress,
  type CatalogImportsResponse,
  type CatalogImportView,
  type CatalogSourcesResponse,
  EXERCISE_SOURCES,
  emptyCatalogCounts,
  Id,
  StartCatalogImportRequest,
} from "@fitnessflare/schema";
import { type Context, Hono } from "hono";
import { adminOnly } from "../auth/middleware";
import type { AppEnv } from "../auth/types";
import { cacheHeaders, contentHeaders, matchesETag } from "../blobs";
import {
  catalogSources,
  createJob,
  getCatalogExercise,
  getCatalogImage,
  getCatalogImageContent,
  type JobRun,
  listCatalogExercises,
  listJobRuns,
  loadJobRun,
  resumeJob,
  type Scope,
} from "../data";
import { errorBody, jsonBody, notFound } from "../http";
import { type CatalogData, type CatalogInput, FIRST_CATALOG_STAGE } from "../jobs/catalog";
import { queueJob } from "../jobs/queue";
import { profileRoute } from "./profiles";

// The exercise catalog (T3.5, Phase 3 plan §4.4, feature spec §41 and §55).
//
// - Reading, for every member, through their own profile: the whole
//   catalog's short form, one exercise whole, a picture, and what each
//   source has given (for Credits). Declared on `catalog_exercises`, read:
//   the catalog is nobody's, so no member's scope can write it, and there is
//   no route that does.
// - The import, for the owner and admins (More > Exercise library): a
//   `catalog_import` job of their own, made, shown and tried again here, and
//   cancelled through `/jobs/:id/cancel` like any job. The job writes the
//   catalog through the writer the runner hands it, never through a route.

/** The member's catalog imports, newest first. */
async function importRuns(scope: Scope): Promise<JobRun[]> {
  return await listJobRuns(scope, ["catalog_import"]);
}

/** One of the member's catalog imports, by ID, or null. */
async function importRun(scope: Scope, id: string): Promise<JobRun | null> {
  if (!Id.safeParse(id).success) return null;
  const run = await loadJobRun(scope, id);
  return run?.job.kind === "catalog_import" ? run : null;
}

/** Where an import stands, as its screen shows it (§55.1). */
function viewOf(run: JobRun): CatalogImportView {
  const { job } = run;
  const data = run.work.data as Partial<CatalogData> | null;
  const result = CatalogImportCounts.safeParse(job.result);
  const status =
    job.status === "done" || job.status === "failed" || job.status === "cancelled"
      ? job.status
      : "working";
  const progress = CatalogImportProgress.safeParse(data?.progress);
  return {
    id: job.id,
    status,
    progress: status === "working" && progress.success ? progress.data : null,
    counts: result.success ? result.data : (data?.counts ?? emptyCatalogCounts()),
    failure: job.status === "failed" ? (job.error?.code ?? null) : null,
    startedAt: job.createdAt,
    finishedAt: job.finishedAt,
  };
}

const conflict = (c: Context<AppEnv>, code: string, message: string) =>
  c.json(errorBody(code, message), 409);

const WORKING = ["queued", "running", "review"];

/** `/api/v1/profiles/:profileId/catalog`. */
export const catalogRoutes = new Hono<AppEnv>()
  .get("/exercises", profileRoute("catalog_exercises", "read"), async (c) => {
    const body: CatalogExercisesResponse = {
      exercises: await listCatalogExercises(c.get("scope")),
    };
    return c.json(body);
  })
  .get("/exercises/:id", profileRoute("catalog_exercises", "read"), async (c) => {
    const id = c.req.param("id");
    if (!Id.safeParse(id).success) return notFound(c);
    const exercise = await getCatalogExercise(c.get("scope"), id);
    if (exercise === null) return notFound(c);
    const body: CatalogExerciseResponse = { exercise };
    return c.json(body);
  })
  // A picture, with the stored-file headers: shown inline only as the image
  // type its first bytes said, asked about again before each use.
  .get("/images/:imageId", profileRoute("catalog_exercises", "read"), async (c) => {
    const id = c.req.param("imageId");
    if (!Id.safeParse(id).success) return notFound(c);
    const scope = c.get("scope");
    const image = await getCatalogImage(scope, id);
    if (image === null) return notFound(c);
    if (matchesETag(c.req.header("If-None-Match"), image)) {
      return new Response(null, { status: 304, headers: cacheHeaders(image) });
    }
    const object = await getCatalogImageContent(scope, id);
    if (object === null) return notFound(c);
    return new Response(object.body, { headers: contentHeaders(image) });
  })
  .get("/sources", profileRoute("catalog_exercises", "read"), async (c) => {
    const body: CatalogSourcesResponse = { sources: await catalogSources(c.get("scope")) };
    return c.json(body);
  })
  .get("/imports", profileRoute("jobs", "read"), adminOnly, async (c) => {
    const scope = c.get("scope");
    const [latest] = await importRuns(scope);
    const body: CatalogImportsResponse = {
      import: latest === undefined ? null : viewOf(latest),
      sources: await catalogSources(scope),
    };
    return c.json(body);
  })
  // Starts an import, with the client's ID: sent again, it answers the one
  // made. One at a time: while one of the member's is working, another is
  // refused (§55.1).
  .post(
    "/imports",
    profileRoute("jobs", "write"),
    adminOnly,
    jsonBody(StartCatalogImportRequest),
    async (c) => {
      const scope = c.get("scope");
      const { id } = c.req.valid("json");
      const same = await importRun(scope, id);
      if (same !== null) return c.json(viewOf(same), 200);
      if ((await importRuns(scope)).some((run) => WORKING.includes(run.job.status))) {
        return conflict(c, "import_running", "The exercise library is already being brought in");
      }
      const input: CatalogInput = { sources: EXERCISE_SOURCES };
      const made = await createJob(scope, {
        id,
        kind: "catalog_import",
        stage: FIRST_CATALOG_STAGE,
        input,
      });
      if ("idTaken" in made) return c.json(errorBody("id_taken", "That ID is already in use"), 409);
      if ("existing" in made) {
        const run = await importRun(scope, id);
        return run === null ? notFound(c) : c.json(viewOf(run), 200);
      }
      await queueJob(c.env, scope, made.created);
      const run = await importRun(scope, id);
      return run === null ? notFound(c) : c.json(viewOf(run), 201);
    },
  )
  .get("/imports/:id", profileRoute("jobs", "read"), adminOnly, async (c) => {
    const run = await importRun(c.get("scope"), c.req.param("id"));
    if (run === null) return notFound(c);
    return c.json(viewOf(run));
  })
  // "Try again" (§55.1): a failed import carries on from the stage it
  // failed at, with what it had counted. What it wrote stays: every write
  // matches rows by their source, so nothing is written twice.
  .post("/imports/:id/retry", profileRoute("jobs", "write"), adminOnly, async (c) => {
    const scope = c.get("scope");
    const run = await importRun(scope, c.req.param("id"));
    if (run === null) return notFound(c);
    if (run.job.status !== "failed") return conflict(c, "not_failed", "This import has not failed");
    const others = await importRuns(scope);
    if (others.some((other) => other.job.id !== run.job.id && WORKING.includes(other.job.status))) {
      return conflict(c, "import_running", "The exercise library is already being brought in");
    }
    const job = await resumeJob(scope, run.job.id, run.job.version, {
      stage: run.job.stage ?? FIRST_CATALOG_STAGE,
      work: run.work,
    });
    if (job === null) return conflict(c, "version_conflict", "This import changed; read it again");
    await queueJob(c.env, scope, job, run.work.cursor);
    const again = await importRun(scope, job.id);
    return again === null ? notFound(c) : c.json(viewOf(again));
  });
