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
export const test = base.extend<{
  clientAddress: string;
  otherAddress: string;
  failureNotes: undefined;
}>({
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
  /**
   * When a test fails, what its page said: the browser's errors and warnings,
   * failed requests, and what the screen showed, printed to the run's log, so
   * a failure in CI can be read without its artifacts. Every value is invented
   * test data.
   */
  failureNotes: [
    async ({ page }, use, testInfo) => {
      const notes: string[] = [];
      page.on("console", (message) => {
        if (message.type() === "error" || message.type() === "warning") {
          notes.push(`console ${message.type()}: ${message.text().slice(0, 500)}`);
        }
      });
      page.on("pageerror", (error) => notes.push(`page error: ${String(error).slice(0, 500)}`));
      page.on("requestfailed", (request) =>
        notes.push(`request failed: ${request.method()} ${new URL(request.url()).pathname}`),
      );
      page.on("response", (response) => {
        if (response.status() >= 400) {
          notes.push(`answer ${response.status()}: ${new URL(response.url()).pathname}`);
        }
      });
      await use(undefined);
      if (testInfo.status === testInfo.expectedStatus) return;
      const screen = await page
        .locator("body")
        .ariaSnapshot({ timeout: 2_000 })
        .catch(() => "(no snapshot)");
      console.log(
        [`--- What the page said: ${testInfo.title}`, ...notes.slice(-40), screen, "---"].join(
          "\n",
        ),
      );
    },
    { auto: true },
  ],
});

export { expect } from "@playwright/test";
