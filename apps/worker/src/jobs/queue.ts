import type { Job } from "@fitnessflare/schema";
import type { AppBindings, Scope } from "../data";
import { pushKeysOf } from "../push";
import { type AlertMessage, type AlertTools, alertToolsOf, delayUntil } from "./alerts";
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

/** The alert tools (T3.32), from the Worker's bindings: its VAPID keys, and the queue. */
export function alertTools(env: AppBindings): AlertTools {
  return alertToolsOf(env.database, pushKeysOf(env), (message, delaySeconds) =>
    env.JOBS.send(message, { delaySeconds }),
  );
}

/**
 * Sends an alert's message (T3.32, plan §8.1), delayed to arrive at its
 * moment, for a route that has just put the alert. The member is the
 * scope's own. A message for an alert that moves again later finds it
 * changed and sends nothing.
 */
export async function queueAlert(
  env: AppBindings,
  scope: Scope,
  alert: { id: string; dueAt: string },
  now: Date,
): Promise<void> {
  const message: AlertMessage = {
    alertId: alert.id,
    memberId: scope.profileId,
    dueAt: alert.dueAt,
  };
  await env.JOBS.send(message, { delaySeconds: delayUntil(alert.dueAt, now) });
}
