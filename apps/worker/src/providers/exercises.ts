import { type ContentLicense, LIMITS } from "@fitnessflare/schema";
import type { CatalogExerciseInput } from "../data";

// What the exercise sources share (T3.5, Phase 3 plan §4.4): each source is
// one file that takes `fetch` and answers exercises in this app's shape, as
// the food providers do, so that tests hand it invented answers. What a
// source says that this project's lists do not hold is mapped by a table in
// its file, or left out; it is never guessed from words.

export type Fetch = typeof fetch;

/** What a source needs from the Worker: its fetch and the app's user agent. */
export type SourceContext = { readonly fetch: Fetch; readonly userAgent: string };

/** How the import names itself to a source (plan §2: it is not a crawler, and says what it is). */
export const CATALOG_USER_AGENT =
  "FitnessFlare/1.0 (exercise library import, run by an install's owner)";

/** How long a source's answer is waited for. */
export const SOURCE_TIMEOUT_MS = 30_000;

/**
 * A source that did not answer, or answered with something that is not what
 * it serves. Its message says which in a few words (an HTTP status, not
 * JSON), never the content. `busy` says it may answer later.
 */
export class SourceUnavailable extends Error {
  readonly busy: boolean;

  constructor(reason: string, busy: boolean) {
    super(reason);
    this.name = "SourceUnavailable";
    this.busy = busy;
  }
}

/** Statuses that say a source is busy for a while, not that the request was wrong. */
const BUSY = new Set([408, 425, 429, 500, 502, 503, 504]);

/** Asks a source for JSON. A failure is `SourceUnavailable`. */
export async function getJson(ctx: SourceContext, url: string): Promise<unknown> {
  let response: Response;
  try {
    response = await ctx.fetch(url, {
      headers: { "User-Agent": ctx.userAgent, Accept: "application/json" },
      signal: AbortSignal.timeout(SOURCE_TIMEOUT_MS),
    });
  } catch {
    throw new SourceUnavailable("no answer", true);
  }
  if (!response.ok)
    throw new SourceUnavailable(`HTTP ${response.status}`, BUSY.has(response.status));
  try {
    return await response.json();
  } catch {
    throw new SourceUnavailable("not JSON", false);
  }
}

/** What fetching a picture gave: its bytes, or why there are none. */
export type FetchedPicture =
  | { readonly bytes: Uint8Array }
  | { readonly missing: "picture_missing" | "picture_too_large" };

/**
 * Fetches a picture, holding at most `LIMITS.catalogPictureBytes` of it: one
 * larger is given up as soon as that is known. A picture the source no
 * longer has (404, 410) is missing; any other failure is `SourceUnavailable`.
 */
export async function getPicture(ctx: SourceContext, url: string): Promise<FetchedPicture> {
  let response: Response;
  try {
    response = await ctx.fetch(url, {
      headers: { "User-Agent": ctx.userAgent, Accept: "image/*" },
      signal: AbortSignal.timeout(SOURCE_TIMEOUT_MS),
    });
  } catch {
    throw new SourceUnavailable("no answer", true);
  }
  if (response.status === 404 || response.status === 410) {
    await response.body?.cancel();
    return { missing: "picture_missing" };
  }
  if (!response.ok) {
    await response.body?.cancel();
    throw new SourceUnavailable(`HTTP ${response.status}`, BUSY.has(response.status));
  }
  const declared = Number(response.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > LIMITS.catalogPictureBytes) {
    await response.body?.cancel();
    return { missing: "picture_too_large" };
  }
  const reader = response.body?.getReader();
  if (reader === undefined) return { bytes: new Uint8Array() };
  const chunks: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > LIMITS.catalogPictureBytes) {
      await reader.cancel();
      return { missing: "picture_too_large" };
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(length);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.byteLength;
  }
  return { bytes };
}

/**
 * A name as two sources' names are compared (plan §4.3: where both have an
 * exercise of the same name, the first's words are kept and the second's
 * pictures shown beside them): lower case, accents and punctuation gone,
 * words in their order.
 */
export function nameKey(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Whether instructions fit the catalog: at most `LIMITS.instructionSteps` steps, each within its length. */
export function fitsCatalog(steps: readonly string[]): boolean {
  return (
    steps.length <= LIMITS.instructionSteps &&
    steps.every((step) => step.length <= LIMITS.instructionLength)
  );
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

/** Text with its HTML character references read. */
function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (whole, name: string) => {
    if (name.startsWith("#x") || name.startsWith("#X")) {
      return String.fromCodePoint(Number.parseInt(name.slice(2), 16));
    }
    if (name.startsWith("#")) return String.fromCodePoint(Number.parseInt(name.slice(1), 10));
    return ENTITIES[name.toLowerCase()] ?? whole;
  });
}

/**
 * Instructions written as HTML (wger's), as plain steps: each list item and
 * each paragraph outside a list is a step, its tags dropped and its words
 * unchanged. Text in neither is a step of its own. This changes their
 * format, not their words (`docs/licenses/exercise-sources.md`).
 */
export function stepsFromHtml(html: string): string[] {
  const steps: string[] = [];
  const blocks = html.replace(/<br\s*\/?>/gi, " ").split(/<\/?(?:p|li|ul|ol|div|h[1-6])\b[^>]*>/i);
  for (const block of blocks) {
    const text = decodeEntities(block.replace(/<[^>]*>/g, ""))
      .replace(/\s+/g, " ")
      .trim();
    if (text.length > 0) steps.push(text);
  }
  return steps;
}

/** A source's entry and what it says of its pictures, before the catalog has given it an ID. */
export type SourcePicture = {
  readonly sourceId: string;
  readonly sort: number;
  readonly license: ContentLicense;
  readonly author: string | null;
  readonly sourceUrl: string;
};

export type SourceExercise = CatalogExerciseInput & {
  /** The exercise's pictures, licensed ones only. */
  readonly pictures: readonly SourcePicture[];
};
