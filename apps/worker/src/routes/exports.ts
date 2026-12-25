import {
  CreateExportRequest,
  EXPORT_KEPT_DAYS,
  type ExportResponse,
  type ExportView,
  exportZipName,
  localDateIn,
} from "@fitnessflare/schema";
import { type Context, Hono } from "hono";
import type { AppEnv } from "../auth/types";
import {
  cancelJob,
  createJob,
  deleteJob,
  exportFile,
  exportObject,
  type JobRun,
  listJobRuns,
  loadJobRun,
  photoCount,
  removeExportAssets,
  type Scope,
  trackCount,
} from "../data";
import { errorBody, jsonBody, notFound } from "../http";
import type { ExportData, ExportInput, ExportResult } from "../jobs/export";
import { queueJob } from "../jobs/queue";
import { profileRoute } from "./profiles";

// The whole-profile export (T2.17, Phase 2 plan §7.5, feature spec §32). An
// export is an `export` job of the member's own; these routes make it, show
// where it stands, hand over its zip and delete it. One at a time: making
// another removes the one there. The work is `src/jobs/export.ts`.

const DAY_MS = 24 * 60 * 60 * 1000;

const removesAt = (madeAt: string) =>
  new Date(new Date(madeAt).getTime() + EXPORT_KEPT_DAYS * DAY_MS).toISOString();

/** Every export the member has, newest first; a cancelled one is no export. */
async function exportRuns(scope: Scope): Promise<JobRun[]> {
  return (await listJobRuns(scope, ["export"])).filter((run) => run.job.status !== "cancelled");
}

/** The IDs of an export's own files: those it was making, and its zip. */
function assetIdsOf(run: JobRun): string[] {
  const data = (run.work.data as Partial<ExportData> | null) ?? {};
  return [...(data.parts ?? []).map((part) => part.assetId), ...(data.zipId ? [data.zipId] : [])];
}

/** Where an export stands (§32). */
async function viewOf(scope: Scope, run: JobRun): Promise<ExportView> {
  const { job } = run;
  const withPhotos = (run.input as ExportInput | null)?.photos === true;
  const withTracks = (run.input as ExportInput | null)?.tracks === true;
  const base = {
    id: job.id,
    withPhotos,
    withTracks,
    bytes: null,
    madeAt: null,
    removesAt: null,
    failure: null,
  };
  if (job.status === "failed")
    return { ...base, status: "failed", failure: job.error?.code ?? null };
  if (job.status !== "done") return { ...base, status: "making" };
  const result = job.result as ExportResult;
  const file = await exportFile(scope, result.zipId);
  // Removed by the sweep seven days after it was made, or a part of it lost:
  // the day it went is worked out from when the job ended, near enough.
  if (file === null) {
    return {
      ...base,
      status: "removed",
      removesAt: job.finishedAt === null ? null : removesAt(job.finishedAt),
    };
  }
  return {
    ...base,
    status: "ready",
    bytes: file.bytes,
    madeAt: file.createdAt,
    removesAt: removesAt(file.createdAt),
  };
}

const conflict = (c: Context<AppEnv>, code: string, message: string) =>
  c.json(errorBody(code, message), 409);

/** An export of the member's, by ID, or null. */
async function exportRun(scope: Scope, id: string): Promise<JobRun | null> {
  const run = await loadJobRun(scope, id);
  return run?.job.kind === "export" ? run : null;
}

/** `/api/v1/profiles/:profileId/exports`: the member's own export. */
export const exportRoutes = new Hono<AppEnv>()
  .get("/", profileRoute("jobs", "read"), async (c) => {
    const scope = c.get("scope");
    const [latest] = await exportRuns(scope);
    const body: ExportResponse = {
      export: latest === undefined ? null : await viewOf(scope, latest),
      photos: await photoCount(scope),
      tracks: await trackCount(scope),
    };
    return c.json(body);
  })
  // Makes an export. One at a time: while one is being made another is
  // refused; one that is ready, failed or removed is replaced, its file
  // removed first (the screen asks before, §32).
  .post("/", profileRoute("jobs", "write"), jsonBody(CreateExportRequest), async (c) => {
    const scope = c.get("scope");
    const request = c.req.valid("json");
    const same = await exportRun(scope, request.id);
    if (same !== null) return c.json(await viewOf(scope, same));
    const earlier = await exportRuns(scope);
    if (earlier.some((run) => run.job.status === "queued" || run.job.status === "running")) {
      return conflict(c, "export_running", "An export is being made");
    }
    for (const run of earlier) {
      await removeExportAssets(scope, assetIdsOf(run));
      await deleteJob(scope, run.job.id);
    }
    const input: ExportInput = {
      photos: request.photos,
      tracks: request.tracks,
      timeZone: c.get("actor").member.timeZone,
    };
    const made = await createJob(scope, { id: request.id, kind: "export", stage: "write", input });
    if ("idTaken" in made) return conflict(c, "id_taken", "This ID is taken");
    if ("created" in made) await queueJob(c.env, scope, made.created);
    const run = await exportRun(scope, request.id);
    if (run === null) return notFound(c);
    return c.json(await viewOf(scope, run), "created" in made ? 201 : 200);
  })
  .get("/:exportId", profileRoute("jobs", "read"), async (c) => {
    const scope = c.get("scope");
    const run = await exportRun(scope, c.req.param("exportId"));
    if (run === null) return notFound(c);
    return c.json(await viewOf(scope, run));
  })
  // The zip itself, while it is kept. Never shown inline.
  .get("/:exportId/file", profileRoute("jobs", "read"), async (c) => {
    const scope = c.get("scope");
    const run = await exportRun(scope, c.req.param("exportId"));
    if (run === null || run.job.status !== "done") return notFound(c);
    const result = run.job.result as ExportResult;
    const zip = await exportObject(scope, result.zipId, "export");
    if (zip === null) return notFound(c);
    const made = localDateIn(c.get("actor").member.timeZone, new Date(zip.createdAt));
    return new Response(zip.body, {
      headers: {
        "Content-Type": "application/zip",
        "Content-Length": String(zip.bytes),
        "Content-Disposition": `attachment; filename="${exportZipName(made)}"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  })
  // "Delete now" (§32): the zip goes, and so does the export. One being made
  // is cancelled first, and what it had made goes with it.
  .delete("/:exportId", profileRoute("jobs", "write"), async (c) => {
    const scope = c.get("scope");
    const id = c.req.param("exportId");
    const run = await exportRun(scope, id);
    if (run === null) return notFound(c);
    if (run.job.status !== "done" && run.job.status !== "failed") await cancelJob(scope, id);
    // Read again after cancelling: a stage that finished meanwhile may have made more.
    const now = (await exportRun(scope, id)) ?? run;
    await removeExportAssets(scope, assetIdsOf(now));
    await deleteJob(scope, id);
    return c.body(null, 204);
  });
