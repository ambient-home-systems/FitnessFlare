import { createMemoryHistory } from "@tanstack/react-router";
import { render } from "@testing-library/react";
import { App } from "./App";
import { createAppRouter } from "./router";

/**
 * Renders the whole app at an address, as someone arriving there would see
 * it. Ported from Recipeflare. Waits for the route, and a mock screen's
 * on-demand file, to load.
 */
export async function renderAt(path: string) {
  const router = createAppRouter(createMemoryHistory({ initialEntries: [path] }));
  await router.load();
  return { router, ...render(<App router={router} />) };
}
