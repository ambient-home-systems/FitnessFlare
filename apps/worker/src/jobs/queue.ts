import type { Job } from "@fitnessflare/schema";
import type { AppBindings, Scope } from "../data";
import type { JobMessage, RunnerTools } from "./runner";

// The jobs queue (T2.3). Only src/jobs/ names its binding (`pnpm check:data`),
// so every message is one this file or the runner wrote.

/** The runner's tools, from the Worker's bindings. */
export function runnerTools(env: AppBindings): RunnerTools {
  return {
    database: env.database,
    fetch: (input, init) => fetch(input, init),
    send: (message) => env.JOBS.send(message),
  };
}

/**
 * Sends a job's first message, for a route that has just made it with
 * `createJob()` or set it going again with `resumeJob()`. The member is the
 * scope's own, so a message always names the member whose profile made the
 * job.
 */
export async function queueJob(
  env: AppBindings,
  scope: Scope,
  job: Job,
  /** Where the stage carries on from: the cursor its job was resumed with (T3.5's "Try again"). */
  cursor: string | null = null,
): Promise<void> {
  const message: JobMessage = {
    jobId: job.id,
    memberId: scope.profileId,
    stage: job.stage,
    cursor,
  };
  await env.JOBS.send(message);
}
