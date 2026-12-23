import { z } from "zod";
import { Id } from "./id";
import { Timestamp } from "./primitives";

// Jobs (Phase 2 plan §4, T2.3): work that runs outside a request, one stage
// per queue message. A job is its member's: they list, read and cancel their
// own, and nobody reads another member's.

/** The kinds of job. Each arrives with the task that builds it; T2.3 builds the runner alone. */
export const JOB_KINDS = [
  "import_csv",
  "import_undo",
  "export",
  "catalog_import",
  "import_activity",
  "activity_zones",
] as const;
export const JobKind = z.enum(JOB_KINDS);
export type JobKind = z.infer<typeof JobKind>;

/**
 * Where a job is. `queued` until its first stage runs, `running` while
 * stages run, `review` while it waits for its member's answer, then one of
 * the three ends.
 */
export const JOB_STATUSES = ["queued", "running", "review", "done", "failed", "cancelled"] as const;
export const JobStatus = z.enum(JOB_STATUSES);
export type JobStatus = z.infer<typeof JobStatus>;

/** The statuses a job does not leave. */
export const FINISHED_JOB_STATUSES: readonly JobStatus[] = ["done", "failed", "cancelled"];

/** Why a job failed: a code the app can explain, and a sentence for a person. */
export const JobError = z.object({ code: z.string(), message: z.string() });
export type JobError = z.infer<typeof JobError>;

/**
 * A job as its member sees it. What its stages gather (`work`) and what it
 * was given (`input`) stay on the server; `result` is what a finished job,
 * or one waiting for review, has to show.
 */
export const Job = z.object({
  id: Id,
  profileId: Id,
  kind: JobKind,
  status: JobStatus,
  stage: z.string().nullable(),
  result: z.unknown().nullable(),
  error: JobError.nullable(),
  /** How many times the current stage has been tried. */
  attempts: z.number().int(),
  version: z.number().int(),
  createdAt: Timestamp,
  updatedAt: Timestamp,
  finishedAt: Timestamp.nullable(),
});
export type Job = z.infer<typeof Job>;

/** `GET /api/v1/profiles/:profileId/jobs`: the member's latest jobs, newest first. */
export const JobsResponse = z.object({ jobs: z.array(Job) });
export type JobsResponse = z.infer<typeof JobsResponse>;

/** `GET /api/v1/profiles/:profileId/jobs/:id`, and `POST .../cancel`. */
export const JobResponse = z.object({ job: Job });
export type JobResponse = z.infer<typeof JobResponse>;
