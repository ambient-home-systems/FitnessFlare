import {
  FoodBarcode,
  type Provider,
  type ProviderFood,
  type ProviderFoodsResponse,
  ProviderSearchQuery,
} from "@fitnessflare/schema";
import type { Context } from "hono";
import { Hono } from "hono";
import { z } from "zod";
import { readAuthSettings } from "../auth/settings";
import type { AppEnv } from "../auth/types";
import { readProviderSettings, systemScope } from "../data";
import { errorBody, queryParams } from "../http";
import { openFoodFacts } from "../providers/openFoodFacts";
import {
  type ProviderContext,
  type ProviderSource,
  ProviderUnavailable,
  runtimeFetch,
  userAgent,
} from "../providers/shared";
import { usda } from "../providers/usda";

// `/api/v1/providers/foods/...` (implementation plan §8, T1.9): looking a food
// up online. A member asks; no profile data is read or written, and looking
// saves nothing. Each provider answers alone: one that is down says so, and
// never hides another's results. Answers are kept in the Workers cache for a
// day by query, so a search asked twice asks the provider once.

const SOURCES: Record<Provider, ProviderSource> = { off: openFoodFacts, usda };

/** A day, in seconds: how long a provider's answer is kept. */
const CACHE_SECONDS = 24 * 60 * 60;

/** Lets a test hand the providers its own fetch and cache; the Worker uses the real ones. */
export type ProviderDeps = { fetch?: typeof fetch; cache?: Cache | null };
let deps: ProviderDeps = {};
export function setProviderDeps(next: ProviderDeps) {
  deps = next;
}

/**
 * The providers' settings, as the owner or an admin saved them in the app
 * (More, Food providers). Nothing comes from the deploy.
 */
async function contextFor(c: Context<AppEnv>): Promise<ProviderContext> {
  const secret = readAuthSettings(c.env)?.secret;
  const inApp = secret
    ? await readProviderSettings(
        systemScope(c.env.database, "the food providers' settings"),
        secret,
      )
    : { usdaKey: null, contact: null };
  return {
    fetch: deps.fetch ?? runtimeFetch,
    userAgent: userAgent(inApp.contact ?? undefined),
    usdaKey: inApp.usdaKey ?? undefined,
  };
}

/**
 * A provider's answer, from the cache when it has one. A provider that is
 * down is answered as unavailable and not kept, so it is asked again next
 * time.
 */
async function ask(
  c: Context<AppEnv>,
  provider: Provider,
  kind: "search" | "barcode",
  query: string,
): Promise<ProviderFoodsResponse> {
  const cache = deps.cache === undefined ? await caches.open("providers") : deps.cache;
  // A key for the cache alone: never fetched.
  const key = new Request(
    `https://providers.cache/${provider}/${kind}?q=${encodeURIComponent(query.toLowerCase())}`,
  );
  const kept = await cache?.match(key);
  if (kept) return (await kept.json()) as ProviderFoodsResponse;

  const source = SOURCES[provider];
  let foods: ProviderFood[];
  try {
    const ctx = await contextFor(c);
    foods =
      kind === "search" ? await source.search(ctx, query) : await source.byBarcode(ctx, query);
  } catch (error) {
    if (error instanceof ProviderUnavailable) {
      // Why, for the Worker's log: the provider and the reason, never the search.
      console.warn(`food provider unavailable: ${provider} ${kind}: ${error.message}`);
      return { provider, status: "unavailable", foods: [] };
    }
    throw error;
  }
  const body: ProviderFoodsResponse = { provider, status: "ok", foods };
  if (cache) {
    c.executionCtx.waitUntil(
      cache.put(
        key,
        new Response(JSON.stringify(body), {
          headers: {
            "Content-Type": "application/json",
            "Cache-Control": `max-age=${CACHE_SECONDS}`,
          },
        }),
      ),
    );
  }
  return body;
}

const BarcodeQuery = z.object({ provider: z.enum(["off", "usda"]).default("off") }).strict();

export const providerRoutes = new Hono<AppEnv>()
  .get("/foods/search", queryParams(ProviderSearchQuery), async (c) => {
    const { provider, q } = c.req.valid("query");
    return c.json(await ask(c, provider, "search", q));
  })
  .get("/foods/barcode/:code", queryParams(BarcodeQuery), async (c) => {
    const code = FoodBarcode.safeParse(c.req.param("code"));
    if (!code.success) return c.json(errorBody("bad_barcode", "Not a food barcode"), 400);
    return c.json(await ask(c, c.req.valid("query").provider, "barcode", code.data));
  });
