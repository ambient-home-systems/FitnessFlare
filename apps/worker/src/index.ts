import { createApp } from "./app";
import { appBindings } from "./data";

export type { AppType } from "./app";

const app = createApp();

export default {
  // The D1 binding and the bucket are swapped for a token before the app sees them.
  fetch: (request, env, ctx) => app.fetch(request, appBindings(env), ctx),
} satisfies ExportedHandler<Env>;
