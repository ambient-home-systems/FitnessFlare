import {
  ActivitiesQuery,
  type ActivitiesResponse,
  type ActivityFile,
  type ActivityFileFailure,
  type ActivityFileResponse,
  type ActivityFilesResponse,
  type ActivityResponse,
  ActivityReview,
  CreateActivityFileRequest,
  CreateShoeRequest,
  CreateTypedActivityRequest,
  Id,
  isActivityFileProblem,
  type JobResponse,
  LIMITS,
  localDateIn,
  type SameFileBody,
  SaveActivityFileRequest,
  ShoeActivitiesQuery,
  type ShoeActivitiesResponse,
  type ShoeResponse,
  type ShoesResponse,
  TrackCopyQuery,
  UpdateActivityRequest,
  UpdateShoeRequest,
  ZonesAgainRequest,
} from "@fitnessflare/schema";
import { type Context, Hono } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { AppEnv } from "../auth/types";
import { cacheHeaders, matchesETag } from "../blobs";
import {
  type ActivityRefusal,
  activityOfFile,
  cancelJob,
  createJob,
  createShoe,
  createTypedActivity,
  deleteActivity,
  deleteShoe,
  getActivity,
  getActivityTrack,
  getAsset,
  getAssetContent,
  getShoe,
  type JobRun,
  listActivities,
  listJobRuns,
  listShoes,
  loadJobRun,
  RowMoved,
  removeActivityFiles,
  resumeJob,
  type Scope,
  saveFileActivity,
  shoeActivities,
  updateActivity,
  updateShoe,
} from "../data";
import { errorBody, jsonBody, notFound, queryParams } from "../http";
import type { ActivityFileData, ActivityFileInput, ActivityZonesInput } from "../jobs/activities";
import { queueJob } from "../jobs/queue";
import { profileRoute } from "./profiles";
import { weatherAskFor } from "./weather";

// Activities and shoes (T3.17, Phase 3 plan §9, feature spec sections 62 to
// 68), the member's alone. A file becomes an activity in two steps: its
// `import_activity` job reads it and waits for review, and "Save" writes the
// activity. A typed activity is one request. A track is served compressed,
// to its member only, and never kept by the phone (plan §9.3).

const REFUSALS: Record<
  ActivityRefusal["refused"],
  { status: ContentfulStatusCode; message: string }
> = {
  day_ahead: { status: 422, message: "That day has not come yet" },
  in_future: { status: 422, message: "That start is in the future" },
  no_shoe: { status: 422, message: "That pair is not one you have in use" },
  from_file: { status: 422, message: "An activity from a file keeps the file's numbers" },
};

const refused = (c: Context<AppEnv>, refusal: ActivityRefusal) => {
  const { status, message } = REFUSALS[refusal.refused];
  return c.json(errorBody(refusal.refused, message), status);
};

const idTaken = (c: Context<AppEnv>) =>
  c.json(errorBody("id_taken", "That ID is already in use"), 409);

/** `/api/v1/profiles/:profileId/activities` */
export const activityRoutes = new Hono<AppEnv>()
  .get("/", profileRoute("activities", "read"), queryParams(ActivitiesQuery), async (c) => {
    const { from, to } = c.req.valid("query");
    const body: ActivitiesResponse = { activities: await listActivities(c.get("scope"), from, to) };
    return c.json(body);
  })
  .post(
    "/",
    profileRoute("activities", "write"),
    jsonBody(CreateTypedActivityRequest),
    async (c) => {
      const result = await createTypedActivity(c.get("scope"), c.req.valid("json"));
      if ("refused" in result) return refused(c, result);
      if ("idTaken" in result) return idTaken(c);
      const body: ActivityResponse = {
        activity: "created" in result ? result.created : result.existing,
      };
      return c.json(body, "created" in result ? 201 : 200);
    },
  )
  .get("/:id", profileRoute("activities", "read"), async (c) => {
    const id = c.req.param("id");
    const activity = Id.safeParse(id).success ? await getActivity(c.get("scope"), id) : null;
    if (activity === null) return notFound(c);
    const body: ActivityResponse = { activity };
    return c.json(body);
  })
  .put("/:id", profileRoute("activities", "write"), jsonBody(UpdateActivityRequest), async (c) => {
    const id = c.req.param("id");
    if (!Id.safeParse(id).success) return notFound(c);
    const result = await updateActivity(c.get("scope"), id, c.req.valid("json"));
    if (result === null) return notFound(c);
    if ("refused" in result) return refused(c, result);
    if ("stale" in result) {
      const body: ActivityResponse = { activity: result.stale };
      return c.json(
        { ...errorBody("version_conflict", "This activity was changed"), ...body },
        409,
      );
    }
    const body: ActivityResponse = { activity: result.updated };
    return c.json(body);
  })
  // The rows go first, in one batch; the track's and the file's objects after the answer.
  .delete("/:id", profileRoute("activities", "write"), async (c) => {
    const id = c.req.param("id");
    if (Id.safeParse(id).success) {
      const removeObjects = await deleteActivity(c.get("scope"), id);
      c.executionCtx.waitUntil(removeObjects());
    }
    return c.body(null, 204);
  })
  // The track, compressed as stored: the display copy unless the whole is asked for.
  .get("/:id/track", profileRoute("activities", "read"), queryParams(TrackCopyQuery), async (c) => {
    const id = c.req.param("id");
    if (!Id.safeParse(id).success) return notFound(c);
    const ifNoneMatch = c.req.header("If-None-Match");
    const found = await getActivityTrack(c.get("scope"), id, c.req.valid("query").copy, (asset) =>
      matchesETag(ifNoneMatch, asset),
    );
    return trackAnswer(c, found);
  })
  // "Work out again with today's zones" (feature spec §67.3): a job with the client's ID.
  .post(
    "/:id/zones",
    profileRoute("activities", "write"),
    jsonBody(ZonesAgainRequest),
    async (c) => {
      const id = c.req.param("id");
      if (!Id.safeParse(id).success) return notFound(c);
      const scope = c.get("scope");
      const activity = await getActivity(scope, id);
      if (activity === null) return notFound(c);
      if (!activity.hasTrack) {
        return c.json(
          errorBody("no_track", "This activity has no track to work zones out from"),
          422,
        );
      }
      const input: ActivityZonesInput = {
        activityId: id,
        today: localDateIn(c.get("actor").member.timeZone, new Date()),
      };
      const made = await createJob(scope, {
        id: c.req.valid("json").id,
        kind: "activity_zones",
        stage: "zones",
        input,
      });
      if ("idTaken" in made) return idTaken(c);
      if ("created" in made) await queueJob(c.env, scope, made.created);
      const body: JobResponse = { job: "created" in made ? made.created : made.existing };
      return c.json(body, "created" in made ? 202 : 200);
    },
  );

/** A stored track's answer: its compressed bytes as they are, for the browser to open. */
function trackAnswer(
  c: Context<AppEnv>,
  found: Awaited<ReturnType<typeof getActivityTrack>>,
): Response {
  if (found === null || (found.body === null && !found.held)) return notFound(c);
  if (found.held) return new Response(null, { status: 304, headers: cacheHeaders(found.asset) });
  return new Response(found.body, {
    // The bytes are gzip already: the runtime sends them as they are.
    encodeBody: "manual",
    headers: {
      "Content-Type": "application/json",
      "Content-Encoding": "gzip",
      "Content-Length": String(found.asset.bytes),
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      ...cacheHeaders(found.asset),
    },
  });
}

// ---------------------------------------------------------------------------
// Files, read and reviewed (feature spec §63).

const OPEN = ["queued", "running", "review"];

const inputOf = (run: JobRun) => run.input as ActivityFileInput;
const dataOf = (run: JobRun) => run.work.data as ActivityFileData;

/** A file as the member sees it, from its job. */
function fileOf(run: JobRun): ActivityFile {
  const { job } = run;
  const status: ActivityFile["status"] =
    job.status === "review"
      ? "review"
      : job.status === "done"
        ? "saved"
        : job.status === "failed"
          ? "failed"
          : job.status === "cancelled"
            ? "cancelled"
            : "reading";
  const code = job.error?.code;
  const failure: ActivityFileFailure | null =
    status !== "failed"
      ? null
      : code !== undefined && isActivityFileProblem(code)
        ? code
        : "server";
  const review =
    status === "review" ? ActivityReview.safeParse(job.result) : { success: false as const };
  const saved = status === "saved" ? (job.result as { activityId?: string } | null) : null;
  return {
    id: job.id,
    fileName: inputOf(run).fileName,
    createdAt: job.createdAt,
    status,
    failure,
    expired: status === "cancelled" && code === "review_expired",
    activityId: saved?.activityId ?? null,
    review: review.success ? review.data : null,
  };
}

async function fileRuns(scope: Scope): Promise<JobRun[]> {
  return await listJobRuns(scope, ["import_activity"]);
}

async function fileRun(scope: Scope, id: string): Promise<JobRun | null> {
  if (!Id.safeParse(id).success) return null;
  const run = await loadJobRun(scope, id);
  return run !== null && run.job.kind === "import_activity" ? run : null;
}

const conflict = (c: Context<AppEnv>, code: string, message: string, extra: object = {}) =>
  c.json({ ...errorBody(code, message), ...extra }, 409);

/** Every file a job made or was given, for removing them: the file, the track and its copy. */
function filesOf(run: JobRun): string[] {
  const worked = dataOf(run)?.worked;
  return [inputOf(run).assetId, worked?.trackAssetId, worked?.displayAssetId].filter(
    (id): id is string => typeof id === "string",
  );
}

async function fileAnswer(c: Context<AppEnv>, id: string, status: ContentfulStatusCode = 200) {
  const run = await fileRun(c.get("scope"), id);
  if (run === null) return notFound(c);
  const body: ActivityFileResponse = { file: fileOf(run) };
  return c.json(body, status);
}

/** `/api/v1/profiles/:profileId/activity-files` */
export const activityFileRoutes = new Hono<AppEnv>()
  // Files being read, waiting for review, or failed and not removed; and a
  // review that ran out, so History can say so once (feature spec §63.3).
  .get("/", profileRoute("jobs", "read"), async (c) => {
    const runs = await fileRuns(c.get("scope"));
    const files = runs
      .map(fileOf)
      .filter(
        (f) =>
          f.status === "reading" || f.status === "review" || f.status === "failed" || f.expired,
      );
    const body: ActivityFilesResponse = { files };
    return c.json(body);
  })
  // Reads a file already uploaded as an asset of kind `activity_file`.
  .post("/", profileRoute("jobs", "write"), jsonBody(CreateActivityFileRequest), async (c) => {
    const scope = c.get("scope");
    const request = c.req.valid("json");
    if ((await fileRun(scope, request.id)) !== null) return fileAnswer(c, request.id);
    const asset = await getAsset(scope, request.assetId);
    if (asset === null || asset.status !== "stored" || asset.kind !== "activity_file") {
      return c.json(errorBody("file_not_sent", "The file has not been sent"), 422);
    }
    // The same file twice (feature spec §63.2): the activity it already is,
    // or the review it already waits for. The copy just sent is let go.
    const runs = await fileRuns(scope);
    const activityId = await activityOfFile(scope, asset.sha256);
    const waiting = runs.find(
      (r) => OPEN.includes(r.job.status) && inputOf(r).sha256 === asset.sha256,
    );
    if (activityId !== null || waiting !== undefined) {
      if (waiting === undefined || inputOf(waiting).assetId !== asset.id) {
        await removeActivityFiles(scope, [asset.id]);
      }
      const same: SameFileBody = { activityId, fileId: waiting?.job.id ?? null };
      return conflict(c, "same_file", "You already have this activity", same);
    }
    if (runs.filter((r) => OPEN.includes(r.job.status)).length >= LIMITS.activitiesToReview) {
      return conflict(c, "too_many_files", "Ten files are already waiting");
    }
    const input: ActivityFileInput = {
      assetId: asset.id,
      fileName: request.fileName,
      sha256: asset.sha256,
      timeZone: c.get("actor").member.timeZone,
    };
    const made = await createJob(scope, {
      id: request.id,
      kind: "import_activity",
      stage: "read",
      input,
    });
    if ("idTaken" in made) return idTaken(c);
    if ("created" in made) await queueJob(c.env, scope, made.created);
    return fileAnswer(c, request.id, "created" in made ? 201 : 200);
  })
  .get("/:fileId", profileRoute("jobs", "read"), async (c) => fileAnswer(c, c.req.param("fileId")))
  // The display copy of a file's track, for its review: the line before it is saved.
  .get("/:fileId/track", profileRoute("jobs", "read"), async (c) => {
    const scope = c.get("scope");
    const run = await fileRun(scope, c.req.param("fileId"));
    const assetId = run?.job.status === "review" ? dataOf(run)?.worked.displayAssetId : undefined;
    if (assetId === undefined) return notFound(c);
    const ifNoneMatch = c.req.header("If-None-Match");
    const found = await getAssetContent(scope, assetId, (asset) => matchesETag(ifNoneMatch, asset));
    return trackAnswer(c, found);
  })
  // "Save" (feature spec §63.3): writes the activity and ends the job, in one batch.
  .post(
    "/:fileId/save",
    profileRoute("activities", "write"),
    jsonBody(SaveActivityFileRequest),
    async (c) => {
      const scope = c.get("scope");
      const run = await fileRun(scope, c.req.param("fileId"));
      if (run === null) return notFound(c);
      if (run.job.status === "done") return fileAnswer(c, run.job.id);
      const worked = dataOf(run)?.worked;
      if (run.job.status !== "review" || worked === undefined) {
        return conflict(c, "not_review", "This file is not waiting for review");
      }
      let result: Awaited<ReturnType<typeof saveFileActivity>>;
      try {
        result = await saveFileActivity(
          scope,
          run.job,
          { assetId: inputOf(run).assetId, sha256: inputOf(run).sha256, worked },
          c.req.valid("json"),
          // The weather at its start, when the install and the member have it on (T3.27).
          await weatherAskFor(c, scope),
        );
      } catch (error) {
        // Saved, or removed, by another request meanwhile: answer it as it now is.
        if (error instanceof RowMoved) return fileAnswer(c, run.job.id);
        throw error;
      }
      if ("refused" in result) return refused(c, result);
      if ("sameFile" in result) {
        const same: SameFileBody = { activityId: result.sameFile, fileId: null };
        return conflict(c, "same_file", "You already have this activity", same);
      }
      const body: ActivityResponse = { activity: result.saved };
      return c.json(body, 201);
    },
  )
  // "Remove" (feature spec §63.3, §60.1): a file being read, waiting or
  // failed is let go with its track; nothing was written. A saved one is the
  // activity's, and is left.
  .post("/:fileId/remove", profileRoute("jobs", "write"), async (c) => {
    const scope = c.get("scope");
    const run = await fileRun(scope, c.req.param("fileId"));
    if (run === null) return notFound(c);
    if (run.job.status === "done") return conflict(c, "saved", "This file is saved as an activity");
    const job = await cancelJob(scope, run.job.id);
    if (job === null) return notFound(c);
    if (job.status === "done") return conflict(c, "saved", "This file is saved as an activity");
    const after = (await loadJobRun(scope, job.id)) ?? run;
    await removeActivityFiles(scope, filesOf(after));
    return fileAnswer(c, job.id);
  })
  // "Try again" after the server failed: the same file read again. A file
  // that could not be read fails the same way, so it is not offered.
  .post("/:fileId/retry", profileRoute("jobs", "write"), async (c) => {
    const scope = c.get("scope");
    const run = await fileRun(scope, c.req.param("fileId"));
    if (run === null) return notFound(c);
    if (fileOf(run).failure !== "server") {
      return conflict(c, "not_failed", "This file has not failed in a way trying again could mend");
    }
    const asset = await getAsset(scope, inputOf(run).assetId);
    if (asset === null || asset.status !== "stored") {
      return conflict(c, "file_gone", "The file is no longer kept. Choose it again.");
    }
    const job = await resumeJob(scope, run.job.id, run.job.version, {
      stage: "read",
      work: { cursor: null, steps: run.work.steps, data: null },
    });
    if (job === null) return conflict(c, "version_conflict", "This file changed; read it again");
    await queueJob(c.env, scope, job);
    return fileAnswer(c, job.id);
  });

// ---------------------------------------------------------------------------
// Shoes (feature spec §68).

/** `/api/v1/profiles/:profileId/shoes` */
export const shoeRoutes = new Hono<AppEnv>()
  .get("/", profileRoute("shoes", "read"), async (c) => {
    const body: ShoesResponse = { shoes: await listShoes(c.get("scope")) };
    return c.json(body);
  })
  .post("/", profileRoute("shoes", "write"), jsonBody(CreateShoeRequest), async (c) => {
    const result = await createShoe(c.get("scope"), c.req.valid("json"));
    if ("tooMany" in result) {
      return c.json(errorBody("too_many", "You have the most pairs there can be"), 422);
    }
    if ("usualMoved" in result) {
      return conflict(c, "usual_taken", "Another pair became the usual one; read them again");
    }
    if ("idTaken" in result) return idTaken(c);
    const body: ShoeResponse = {
      shoe: "created" in result ? result.created : result.existing,
      movedFrom: result.movedFrom,
    };
    return c.json(body, "created" in result ? 201 : 200);
  })
  .get("/:id", profileRoute("shoes", "read"), async (c) => {
    const id = c.req.param("id");
    const shoe = Id.safeParse(id).success ? await getShoe(c.get("scope"), id) : null;
    if (shoe === null) return notFound(c);
    const body: ShoeResponse = { shoe, movedFrom: null };
    return c.json(body);
  })
  .put("/:id", profileRoute("shoes", "write"), jsonBody(UpdateShoeRequest), async (c) => {
    const id = c.req.param("id");
    if (!Id.safeParse(id).success) return notFound(c);
    const result = await updateShoe(c.get("scope"), id, c.req.valid("json"));
    if (result === null) return notFound(c);
    if ("usualMoved" in result) {
      return conflict(c, "usual_taken", "Another pair became the usual one; read them again");
    }
    if ("stale" in result) {
      const body: ShoeResponse = { shoe: result.stale, movedFrom: null };
      return c.json({ ...errorBody("version_conflict", "This pair was changed"), ...body }, 409);
    }
    const body: ShoeResponse = { shoe: result.updated, movedFrom: result.movedFrom };
    return c.json(body);
  })
  // Its activities stay, with no shoes named.
  .delete("/:id", profileRoute("shoes", "write"), async (c) => {
    const id = c.req.param("id");
    if (Id.safeParse(id).success) await deleteShoe(c.get("scope"), id);
    return c.body(null, 204);
  })
  .get(
    "/:id/activities",
    profileRoute("shoes", "read"),
    queryParams(ShoeActivitiesQuery),
    async (c) => {
      const id = c.req.param("id");
      const scope = c.get("scope");
      if (!Id.safeParse(id).success || (await getShoe(scope, id)) === null) return notFound(c);
      const body: ShoeActivitiesResponse = await shoeActivities(
        scope,
        id,
        c.req.valid("query").before,
      );
      return c.json(body);
    },
  );
