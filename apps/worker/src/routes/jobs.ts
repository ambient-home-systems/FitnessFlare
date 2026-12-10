import {
  FINISHED_JOB_STATUSES,
  Id,
  type JobResponse,
  type JobsResponse,
} from "@fitnessflare/schema";
import { Hono } from "hono";
import type { AppEnv } from "../auth/types";
import { cancelJob, getJob, listJobs } from "../data";
import { errorBody, notFound } from "../http";
import { profileRoute } from "./profiles";

/**
 * `/api/v1/profiles/:profileId/jobs` (T2.3, Phase 2 plan §4): the member's
 * own jobs, to list, read and cancel. Jobs are made by the routes of the
 * kinds that run them (from T2.14), never here.
 */
export const jobRoutes = new Hono<AppEnv>()
  .get("/", profileRoute("jobs", "read"), async (c) => {
    const body: JobsResponse = { jobs: await listJobs(c.get("scope")) };
    return c.json(body);
  })
  .get("/:id", profileRoute("jobs", "read"), async (c) => {
    const id = c.req.param("id");
    if (!Id.safeParse(id).success) return notFound(c);
    const job = await getJob(c.get("scope"), id);
    if (job === null) return notFound(c);
    const body: JobResponse = { job };
    return c.json(body);
  })
  // Cancelling one already cancelled answers it again. One that ended
  // otherwise cannot be cancelled, and the answer carries it as it is.
  .post("/:id/cancel", profileRoute("jobs", "write"), async (c) => {
    const id = c.req.param("id");
    if (!Id.safeParse(id).success) return notFound(c);
    const scope = c.get("scope");
    const before = await getJob(scope, id);
    if (before === null) return notFound(c);
    if (before.status !== "cancelled" && FINISHED_JOB_STATUSES.includes(before.status)) {
      const body: JobResponse = { job: before };
      return c.json(
        { ...errorBody("job_finished", "This job has already finished"), ...body },
        409,
      );
    }
    const job = await cancelJob(scope, id);
    if (job === null) return notFound(c);
    if (job.status !== "cancelled") {
      // It finished on its own while this was asked.
      const body: JobResponse = { job };
      return c.json(
        { ...errorBody("job_finished", "This job has already finished"), ...body },
        409,
      );
    }
    const body: JobResponse = { job };
    return c.json(body);
  });
