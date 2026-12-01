import { defineConfig, devices } from "@playwright/test";

/**
 * The end-to-end run (implementation plan §11.1): the built app, served by a
 * local Worker with an empty database and the app's own sign-in, driven at a
 * phone's size. `pnpm e2e` runs it; CI runs it on every pull request.
 *
 * The household uses iPhones, so everything runs in WebKit as well as
 * Chromium, except the passkey story: its virtual authenticator exists only
 * in Chromium. WebKit on a CI machine is not Safari on a phone; the phone
 * checks in the tasks stay.
 */

const PORT = 8799;
const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

export default defineConfig({
  testDir: "e2e",
  // One database, one story: the specs run in order, one at a time.
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  forbidOnly: Boolean(process.env.CI),
  // Each run starts from an empty install; a retry would not.
  retries: 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "off",
    screenshot: "only-on-failure",
  },
  projects: [
    // The owner's account, made on the empty install through the app.
    {
      name: "setup",
      testMatch: /owner\.setup\.ts/,
      use: {
        ...devices["Desktop Chrome"],
        ...phone,
        launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined },
      },
    },
    {
      name: "chromium",
      dependencies: ["setup"],
      use: {
        ...devices["Desktop Chrome"],
        ...phone,
        launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined },
      },
    },
    {
      name: "webkit",
      dependencies: ["setup"],
      testIgnore: /passkey\.spec\.ts/,
      use: { ...devices["iPhone 15"] },
    },
  ],
  webServer: {
    command: `node scripts/e2e-server.mjs ${PORT}`,
    url: `http://localhost:${PORT}/api/v1/health`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
