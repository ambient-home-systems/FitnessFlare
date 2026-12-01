import { randomInt } from "node:crypto";
import { test as base } from "@playwright/test";

/**
 * An invented client address from 198.18.0.0/15, the range kept for testing,
 * picked at random. Picked, not counted: Playwright starts a new worker after
 * a failed test, and a counter would start again and hand a later test an
 * address an earlier one had just used, which the rate limits would refuse.
 */
function address(): string {
  return `198.${18 + randomInt(2)}.${randomInt(256)}.${1 + randomInt(254)}`;
}

/**
 * Each test as a person on their own connection. The sign-in library counts
 * attempts per client address (3 sign-ins in 10 seconds), and every request
 * of the run comes from this machine, so each test sends its own invented
 * address in the header Cloudflare sets. Locally, `wrangler dev` passes a
 * request's own header through; Cloudflare replaces it, so this works only
 * here.
 */
export const test = base.extend<{ clientAddress: string; otherAddress: string }>({
  // biome-ignore lint/correctness/noEmptyPattern: Playwright reads a fixture's dependencies from this pattern, and it has none
  clientAddress: async ({}, use) => {
    await use(address());
  },
  /** For a second person in the same test, on their own connection. */
  // biome-ignore lint/correctness/noEmptyPattern: as above
  otherAddress: async ({}, use) => {
    await use(address());
  },
  extraHTTPHeaders: async ({ clientAddress }, use) => {
    await use({ "CF-Connecting-IP": clientAddress });
  },
});

export { expect } from "@playwright/test";
