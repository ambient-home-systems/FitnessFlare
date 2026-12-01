import { test as base } from "@playwright/test";

let next = 1;

/**
 * Each test as a person on their own connection. The sign-in library counts
 * attempts per client address (3 sign-ins in 10 seconds), and every request
 * of the run comes from this machine, so each test sends its own invented
 * address (from the range kept for documentation) in the header Cloudflare
 * sets. Locally, `wrangler dev` passes a request's own header through;
 * Cloudflare replaces it, so this works only here.
 */
export const test = base.extend<{ clientAddress: string }>({
  clientAddress: async ({ browserName }, use) => {
    const project = browserName === "webkit" ? 2 : 1;
    await use(`198.51.${project}00.${next++}`);
  },
  extraHTTPHeaders: async ({ clientAddress }, use) => {
    await use({ "CF-Connecting-IP": clientAddress });
  },
});

export { expect } from "@playwright/test";
