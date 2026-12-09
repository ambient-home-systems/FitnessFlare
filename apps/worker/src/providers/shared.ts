import type { NutrientAmounts, ProviderFood } from "@fitnessflare/schema";

// What the food providers share (implementation plan §8, T1.9): a provider is
// one file that takes `fetch` and answers foods in this app's shape. What it
// cannot map is left out, never guessed.

export type Fetch = typeof fetch;

/** What a provider needs from the Worker: its fetch, the app's user agent, and a key where it takes one. */
export type ProviderContext = {
  fetch: Fetch;
  userAgent: string;
  usdaKey?: string | undefined;
};

/**
 * The runtime's own fetch, called as a plain function. Workers refuses its
 * global `fetch` called as a method of another object ("Illegal invocation"),
 * which `ctx.fetch(...)` would be, so the context holds this wrapper.
 */
export const runtimeFetch: Fetch = (input, init) => fetch(input, init);

/** How long a provider's answer is waited for: one that does not answer in time is down. */
export const PROVIDER_TIMEOUT_MS = 8000;

/** Results a search asks a provider for. */
export const PAGE_SIZE = 20;

/**
 * A provider that did not answer, or answered with something that is not a
 * list of foods. Its message says which, in a few words with no search text
 * (an HTTP status, a timeout, not JSON), so the Worker's log can say why.
 */
export class ProviderUnavailable extends Error {
  constructor(reason = "not a list of foods") {
    super(reason);
  }
}

/**
 * The user agent providers are asked with (Open Food Facts asks for
 * `AppName/Version (ContactEmail)`). The contact is a Worker secret, never
 * committed; without one, the app's name alone.
 */
export function userAgent(contact: string | undefined): string {
  const trimmed = contact?.trim();
  return trimmed ? `FitnessFlare/1.0 (${trimmed})` : "FitnessFlare/1.0";
}

/** Statuses that say a provider is busy for a moment, not that the request was wrong. */
const BUSY = new Set([502, 503, 504]);

/** How long to wait before asking a busy provider once more. */
export const RETRY_AFTER_MS = 400;

async function ask(ctx: ProviderContext, url: string, headers: Record<string, string>) {
  try {
    return await ctx.fetch(url, {
      headers: { "User-Agent": ctx.userAgent, Accept: "application/json", ...headers },
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
    });
  } catch (error) {
    throw new ProviderUnavailable(
      error instanceof Error && error.name === "TimeoutError" ? "timed out" : "no answer",
    );
  }
}

/**
 * A provider's JSON, or `ProviderUnavailable` for anything else: an error, a
 * timeout, a 5xx. A provider that answers busy (502, 503, 504) is asked once
 * more after a short wait: Open Food Facts' search often answers 503 to the
 * first request and the same search a moment later (found at the T1.24 gate).
 */
export async function getJson(
  ctx: ProviderContext,
  url: string,
  headers: Record<string, string> = {},
) {
  let response = await ask(ctx, url, headers);
  if (BUSY.has(response.status)) {
    await new Promise((resolve) => setTimeout(resolve, RETRY_AFTER_MS));
    response = await ask(ctx, url, headers);
  }
  if (response.status === 404) return null;
  if (!response.ok) throw new ProviderUnavailable(`HTTP ${response.status}`);
  try {
    return (await response.json()) as unknown;
  } catch {
    throw new ProviderUnavailable(
      `not JSON (${response.headers.get("Content-Type")?.split(";")[0] ?? "no type"})`,
    );
  }
}

/** A finite, non-negative number from a provider's field, which may be a number or a string. */
export function amount(value: unknown): number | undefined {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) && n >= 0 ? n : undefined;
}

/** Sets a nutrient only when the provider stated it. */
export function put(out: NutrientAmounts, key: keyof NutrientAmounts, value: number | undefined) {
  if (value !== undefined) out[key] = value;
}

/** A provider's text, trimmed, or null when empty. */
export function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim().slice(0, 200) : null;
}

export type ProviderSource = {
  search(ctx: ProviderContext, query: string): Promise<ProviderFood[]>;
  byBarcode(ctx: ProviderContext, code: string): Promise<ProviderFood[]>;
};
