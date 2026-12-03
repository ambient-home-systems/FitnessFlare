import type { Persister } from "@tanstack/react-query-persist-client";
import { createMemoryHistory } from "@tanstack/react-router";
import { render } from "@testing-library/react";
import { vi } from "vitest";
import { App } from "./App";
import { createQueryClient } from "./api/queries";
import { createAppRouter } from "./router";

/**
 * Renders the whole app at an address, as someone arriving there would see
 * it. Ported from Recipeflare. Waits for the route, and a mock screen's
 * on-demand file, to load. Given a persister, the cache is saved and read
 * back as on a phone (T1.21).
 */
export async function renderAt(path: string, options: { persister?: Persister } = {}) {
  const router = createAppRouter(createMemoryHistory({ initialEntries: [path] }));
  const queryClient = createQueryClient();
  await router.load();
  return {
    router,
    queryClient,
    ...render(<App router={router} queryClient={queryClient} persister={options.persister} />),
  };
}

/** What the stubbed API answers: a status and a JSON body, by method and path under `/api/v1`. */
export type StubAnswer = { status: number; body?: unknown };

/**
 * Replaces `fetch` for the app's own API with answers chosen by the test, so a
 * page can be drawn as it is with no server. Each answer is keyed by
 * `"<METHOD> <path>"`, the path under `/api/v1` without its query; anything
 * not listed answers 404. An answer that is a function is given the request's
 * address, its JSON body and its headers, so it can answer by query or
 * check what was sent. Returns the requests made, in order.
 */
export type StubRequest = { url: URL; body: unknown; headers: Headers };
export function stubApi(
  answers: Record<string, StubAnswer | ((request: StubRequest) => StubAnswer)>,
) {
  const calls: string[] = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(
      typeof input === "string" ? input : input instanceof URL ? input.href : input.url,
      "http://localhost",
    );
    const method = (
      init?.method ?? (input instanceof Request ? input.method : "GET")
    ).toUpperCase();
    const key = `${method} ${url.pathname.replace(/^\/api\/v1/, "")}`;
    calls.push(key);
    const found = answers[key];
    const sent = typeof init?.body === "string" ? (JSON.parse(init.body) as unknown) : undefined;
    const headers = new Headers(init?.headers);
    const answer = typeof found === "function" ? found({ url, body: sent, headers }) : found;
    if (!answer) {
      return Response.json({ error: { code: "not_found", message: "Not found" } }, { status: 404 });
    }
    return answer.body === undefined
      ? new Response(null, { status: answer.status })
      : Response.json(answer.body, { status: answer.status });
  });
  return calls;
}
