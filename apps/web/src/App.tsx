import { type QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type Persister, PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { RouterProvider } from "@tanstack/react-router";
import { CACHE_VERSION, persistOptions } from "./api/persist";
import type { createAppRouter } from "./router";

/**
 * The whole app: the cache of what the API has said, and the router. Given a
 * persister, the cache is saved on the phone and read back first (T1.21), so
 * the app opens with no connection. Whatever is read back is asked for again
 * as soon as there is a connection.
 */
export function App({
  router,
  queryClient,
  persister,
}: {
  router: ReturnType<typeof createAppRouter>;
  queryClient: QueryClient;
  persister?: Persister | null;
}) {
  if (persister) {
    return (
      <PersistQueryClientProvider
        client={queryClient}
        persistOptions={persistOptions(persister, CACHE_VERSION)}
        // What was read back is drawn at once, and every answer is asked for
        // again: the session above all, so a copy never stands in for it.
        onSuccess={() => queryClient.invalidateQueries()}
      >
        <RouterProvider router={router} />
      </PersistQueryClientProvider>
    );
  }
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}
