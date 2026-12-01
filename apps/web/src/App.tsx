import { RouterProvider } from "@tanstack/react-router";
import type { createAppRouter } from "./router";

/** The whole app: the router. The cache of what the API has said joins it when the first screen is connected (T0.12). */
export function App({ router }: { router: ReturnType<typeof createAppRouter> }) {
  return <RouterProvider router={router} />;
}
