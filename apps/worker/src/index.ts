import { createApp } from "./app";
import { appBindings } from "./data";
import { alertMessages } from "./jobs/alerts";
import { HANDLERS } from "./jobs/handlers";
import { alertTools, runnerTools } from "./jobs/queue";
import { handleJobBatch } from "./jobs/runner";
import { runSweep } from "./jobs/sweep";

export type { AppType } from "./app";

const app = createApp();

export default {
  // The D1 binding and the bucket are swapped for a token before the app sees them.
  fetch: (request, env, ctx) => app.fetch(request, appBindings(env), ctx),
  // Jobs (T2.3): each message is one stage of one job, run in its member's
  // own scope; on the dead-letter queue, a job to give up on. An alert's
  // message (T3.32) sends a locked phone its alert.
  queue: (batch, env) => {
    const bindings = appBindings(env);
    return handleJobBatch(
      batch,
      HANDLERS,
      runnerTools(bindings),
      alertMessages(alertTools(bindings)),
    );
  },
  // The daily sweep (T2.3), at the hour the Cron Trigger in wrangler.jsonc names.
  scheduled: (controller, env, ctx) => {
    ctx.waitUntil(runSweep(appBindings(env).database, new Date(controller.scheduledTime)));
  },
} satisfies ExportedHandler<Env>;
