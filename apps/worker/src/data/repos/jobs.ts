import { FINISHED_JOB_STATUSES, type Job, JobKind, JobStatus, LIMITS } from "@fitnessflare/schema";
import { and, desc, eq, inArray, lte, notInArray } from "drizzle-orm";
import { jobs } from "../core/schema";
import type { Scope, Write } from "../core/scope";
import type { CreateResult } from "./water";

// Jobs (T2.3, Phase 2 plan §4). A private table: a member lists, reads and
// cancels their own, through their own scope. The runner (src/jobs/runner.ts)
// opens the job's member's profile and moves the job on through the same
// scope, so a job reaches nothing a route of that member's could not.

type Row = typeof jobs.$inferSelect;

/**
 * What the runner keeps in a job's `work`: where the current stage has got
 * to (`cursor`), how many stages have run (`steps`), and what the stages
 * have gathered (`data`), which is the handler's own.
 */
export type JobWork = { cursor: string | null; steps: number; data: unknown };

const NEW_WORK: JobWork = { cursor: null, steps: 0, data: null };

/** A job left waiting for its member's review this long is cancelled (§8.3). */
export const STALE_REVIEW_MS = 7 * 24 * 60 * 60 * 1000;

/** A running job whose row has not moved for this long is taken as stuck (§4.3). */
export const STUCK_JOB_MS = 60 * 60 * 1000;

const UNFINISHED = JobStatus.options.filter((status) => !FINISHED_JOB_STATUSES.includes(status));

function parse(text: string | null): unknown {
  return text === null ? null : JSON.parse(text);
}

function toJob(row: Row): Job {
  return {
    id: row.id,
    profileId: row.memberId,
    kind: JobKind.parse(row.kind),
    status: JobStatus.parse(row.status),
    stage: row.stage,
    result: parse(row.result),
    error: row.errorCode === null ? null : { code: row.errorCode, message: row.errorMessage ?? "" },
    attempts: row.attempts,
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    finishedAt: row.finishedAt,
  };
}

/** The member's latest jobs, newest first. */
export async function listJobs(scope: Scope): Promise<Job[]> {
  const rows = await scope
    .rows(jobs)
    .orderBy(desc(jobs.createdAt), desc(jobs.id))
    .limit(LIMITS.jobsListed);
  return rows.map(toJob);
}

/** One job of the member's, or null if the scope cannot see it. */
export async function getJob(scope: Scope, id: string): Promise<Job | null> {
  const row = await scope.rows(jobs, eq(jobs.id, id)).get();
  return row ? toJob(row) : null;
}

export type NewJob = {
  readonly id: string;
  readonly kind: JobKind;
  /** The stage its first message is for. */
  readonly stage: string;
  readonly input: unknown;
};

/**
 * Makes a job, `queued` at its first stage, with the client's ID. Sending it
 * again answers the job already made. The caller then sends its first
 * message (`queueJob()` in src/jobs/queue.ts).
 */
export async function createJob(scope: Scope, input: NewJob): Promise<CreateResult<Job>> {
  scope.mustWrite(jobs);
  const [inserted] = await scope.write([
    scope.insert(jobs, {
      id: input.id,
      kind: input.kind,
      status: "queued",
      stage: input.stage,
      input: JSON.stringify(input.input ?? null),
      work: JSON.stringify(NEW_WORK),
      result: null,
      errorCode: null,
      errorMessage: null,
      attempts: 0,
      finishedAt: null,
    }),
  ]);
  const made = inserted[0];
  if (made) return { created: toJob(made) };
  const existing = await getJob(scope, input.id);
  return existing ? { existing } : { idTaken: true };
}

/** A job as the runner needs it: what the member sees, with its input and work. */
export type JobRun = { job: Job; input: unknown; work: JobWork };

/** A job and what it holds for the runner, or null if the scope cannot see it. */
export async function loadJobRun(scope: Scope, id: string): Promise<JobRun | null> {
  const row = await scope.rows(jobs, eq(jobs.id, id)).get();
  if (!row) return null;
  return { job: toJob(row), input: parse(row.input), work: JSON.parse(row.work) as JobWork };
}

/**
 * Takes a job's current stage for one run: `running`, one more attempt.
 * Null when the job has moved since it was read (another delivery took it)
 * or is no longer one to run.
 */
export async function claimJob(scope: Scope, job: Job): Promise<Job | null> {
  scope.mustWrite(jobs);
  if (job.status !== "queued" && job.status !== "running") return null;
  const [updated] = await scope.write([
    scope.update(jobs, job.id, job.version, { status: "running", attempts: job.attempts + 1 }),
  ]);
  const row = updated[0];
  return row ? toJob(row) : null;
}

/** What the end of a stage changes on its job. */
export type JobChange = {
  readonly status: JobStatus;
  readonly stage: string | null;
  readonly work: JobWork;
  readonly result?: unknown;
  readonly error?: { readonly code: string; readonly message: string };
};

/**
 * The write that ends a stage, for the runner to put in one batch with the
 * stage's own writes. If the job has moved past `version` since the stage
 * was claimed (a second delivery ran it, or the member cancelled), the batch
 * fails whole and nothing of the stage is written: `RowMoved`.
 */
export function endStage(scope: Scope, job: Job, change: JobChange): Write<Row[]> {
  scope.mustWrite(jobs);
  const finished = FINISHED_JOB_STATUSES.includes(change.status);
  return scope.updateOrFail(jobs, job.id, job.version, {
    status: change.status,
    stage: change.stage,
    work: JSON.stringify(change.work),
    // A job moving on starts its count of attempts again.
    attempts: change.status === "running" ? 0 : job.attempts,
    ...(change.result === undefined ? {} : { result: JSON.stringify(change.result) }),
    ...(change.error === undefined
      ? {}
      : { errorCode: change.error.code, errorMessage: change.error.message }),
    ...(finished ? { finishedAt: new Date().toISOString() } : {}),
  });
}

/**
 * Ends a job that has not finished as `to` (failed or cancelled), whatever
 * stage it is at, trying again if it moves while this runs. Answers the job
 * as it now is, or null if the scope cannot see it. A job already finished
 * is answered as it is.
 */
async function finish(
  scope: Scope,
  id: string,
  to: "failed" | "cancelled",
  error: { code: string; message: string } | null,
): Promise<Job | null> {
  scope.mustWrite(jobs);
  for (let tries = 0; tries < 5; tries++) {
    const job = await getJob(scope, id);
    if (job === null || FINISHED_JOB_STATUSES.includes(job.status)) return job;
    const [updated] = await scope.write([
      scope.update(jobs, id, job.version, {
        status: to,
        finishedAt: new Date().toISOString(),
        ...(error === null ? {} : { errorCode: error.code, errorMessage: error.message }),
      }),
    ]);
    const row = updated[0];
    if (row) return toJob(row);
  }
  throw new Error("The job kept changing while it was being ended");
}

/**
 * The write that ends a job waiting for review as done, for a route that
 * finishes the work itself with the member's answer (T3.17: an activity
 * file's "Save"), to go in one batch with what it writes. If the job has
 * moved past the version read, the batch fails whole: `RowMoved`.
 */
export function closeReview(scope: Scope, job: Job, result: unknown): Write<Row[]> {
  scope.mustWrite(jobs);
  return scope.updateOrFail(jobs, job.id, job.version, {
    status: "done",
    result: JSON.stringify(result ?? null),
    finishedAt: new Date().toISOString(),
  });
}

/** The member's jobs of one kind, newest first, with their input: imports and their undos (T2.14). */
export async function listJobRuns(scope: Scope, kinds: readonly JobKind[]): Promise<JobRun[]> {
  const rows = await scope
    .rows(jobs, inArray(jobs.kind, [...kinds]))
    .orderBy(desc(jobs.createdAt), desc(jobs.id))
    .limit(LIMITS.jobsListed * 2);
  return rows.map((row) => ({
    job: toJob(row),
    input: parse(row.input),
    work: JSON.parse(row.work) as JobWork,
  }));
}

/** Fails a job that has not finished, with why. Answers it as it now is. */
export function failJob(
  scope: Scope,
  id: string,
  error: { code: string; message: string },
): Promise<Job | null> {
  return finish(scope, id, "failed", error);
}

/**
 * Cancels a job at the member's word. One already finished is answered as it
 * is, so the route can say so. A stage running as it is cancelled writes
 * nothing: the job has moved on under it.
 */
export function cancelJob(scope: Scope, id: string): Promise<Job | null> {
  return finish(scope, id, "cancelled", null);
}

/**
 * Sets a job going again at a stage, for a route acting on its member's
 * answer (T2.14: a mapping, a review, "Try again"): `queued`, its attempts
 * and any error cleared, with the work it carries on from. Null when the
 * job has moved since `version` was read. The caller then sends the
 * stage's message (`queueJob()`).
 */
export async function resumeJob(
  scope: Scope,
  id: string,
  version: number,
  change: { stage: string; work: JobWork },
): Promise<Job | null> {
  scope.mustWrite(jobs);
  const [updated] = await scope.write([
    scope.update(jobs, id, version, {
      status: "queued",
      stage: change.stage,
      work: JSON.stringify(change.work),
      attempts: 0,
      errorCode: null,
      errorMessage: null,
      finishedAt: null,
    }),
  ]);
  const row = updated[0];
  return row ? toJob(row) : null;
}

/** Deletes a finished job. One still to finish is left alone: it is cancelled first. */
export async function deleteJob(scope: Scope, id: string): Promise<void> {
  scope.mustWrite(jobs);
  await scope.write([scope.remove(jobs, id, notInArray(jobs.status, UNFINISHED))]);
}

/**
 * Fails the member's jobs that have been `running` with no change for an
 * hour (the daily sweep, §4.3). Answers how many.
 */
export async function failStuckJobs(scope: Scope, now: Date): Promise<number> {
  scope.mustWrite(jobs);
  const cutoff = new Date(now.getTime() - STUCK_JOB_MS).toISOString();
  const stuck = await scope
    .rows(jobs, and(inArray(jobs.status, ["running"]), lte(jobs.updatedAt, cutoff)))
    .orderBy(jobs.id);
  let failed = 0;
  for (const row of stuck) {
    const [updated] = await scope.write([
      scope.update(jobs, row.id, row.version, {
        status: "failed",
        finishedAt: now.toISOString(),
        errorCode: "stuck",
        errorMessage: "The job stopped part way and did not carry on.",
      }),
    ]);
    if (updated[0]) failed++;
  }
  return failed;
}

/**
 * Cancels the member's jobs that have waited for review for seven days (the
 * daily sweep, Phase 2 plan §8.3). Answers how many.
 */
export async function cancelStaleReviews(scope: Scope, now: Date): Promise<number> {
  scope.mustWrite(jobs);
  const cutoff = new Date(now.getTime() - STALE_REVIEW_MS).toISOString();
  const waiting = await scope
    .rows(jobs, and(eq(jobs.status, "review"), lte(jobs.updatedAt, cutoff)))
    .orderBy(jobs.id);
  let cancelled = 0;
  for (const row of waiting) {
    const [updated] = await scope.write([
      scope.update(jobs, row.id, row.version, {
        status: "cancelled",
        finishedAt: now.toISOString(),
        // So the Import screen can say why (feature spec §31.4).
        errorCode: "review_expired",
        errorMessage: "The review was left for seven days.",
      }),
    ]);
    if (updated[0]) cancelled++;
  }
  return cancelled;
}
