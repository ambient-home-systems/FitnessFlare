import { createApp } from "./app";
import { appBindings } from "./data";

export type { AppType } from "./app";

const app = createApp();

export default {
  // The D1 binding is swapped for a database token before the app sees it.
  fetch: (request, env, ctx) => app.fetch(request, appBindings(env), ctx),
} satisfies ExportedHandler<Env>;
