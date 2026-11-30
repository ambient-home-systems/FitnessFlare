// The sign-in spike's end-to-end run (T0.6): the built app served by a local
// Worker with its own empty database, driven by Chromium with a virtual
// authenticator through the spike's test page.
//
//   pnpm build && pnpm spike:sign-in
//
// It signs up the first member, adds a passkey, signs out, signs back in with
// the passkey, signs out, and signs in with the password. Each step must
// succeed. It needs Playwright's Chromium, which CI does not install, so it is
// run by hand; T0.12 replaces it with the end-to-end suite.

import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = fileURLToPath(new URL("..", import.meta.url));
const port = Number(process.env.SPIKE_PORT ?? 8799);
const origin = `http://localhost:${port}`;
const state = mkdtempSync(join(tmpdir(), "fitnessflare-spike-"));
// Invented for this run only.
const vars = [
  "--var",
  `APP_ORIGIN:${origin}`,
  "--var",
  `AUTH_SECRET:${randomBytes(32).toString("hex")}`,
];

const member = { email: "spike@example.com", password: "correct horse battery", name: "Spike" };

function fail(message) {
  console.error(`spike: ${message}`);
  process.exitCode = 1;
}

if (!existsSync(join(root, "apps/web/dist/spike/sign-in.html"))) {
  console.error("spike: build the app first (pnpm build)");
  process.exit(1);
}

const wrangler = (args, options = {}) =>
  spawn("pnpm", ["exec", "wrangler", ...args], { cwd: root, ...options });

console.log("spike: applying the migrations to an empty local database");
const migrate = spawnSync(
  "pnpm",
  ["exec", "wrangler", "d1", "migrations", "apply", "DB", "--local", "--persist-to", state],
  { cwd: root, encoding: "utf8", env: { ...process.env, CI: "true" } },
);
if (migrate.status !== 0) {
  console.error(migrate.stdout, migrate.stderr);
  process.exit(1);
}

console.log(`spike: starting the Worker on ${origin}`);
const worker = wrangler(
  ["dev", "--local", "--port", String(port), "--persist-to", state, ...vars],
  { stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, CI: "true" } },
);
let workerOutput = "";
worker.stdout.on("data", (chunk) => {
  workerOutput += chunk;
});
worker.stderr.on("data", (chunk) => {
  workerOutput += chunk;
});

async function waitForWorker() {
  for (let i = 0; i < 120; i++) {
    try {
      const response = await fetch(`${origin}/api/v1/health`);
      if (response.ok) return;
    } catch {
      // Not listening yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`the Worker did not start:\n${workerOutput}`);
}

let browser;
try {
  await waitForWorker();
  browser = await chromium.launch();
  const context = await browser.newContext();
  const page = await context.newPage();
  page.on("pageerror", (error) => console.error(`  page error: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") console.error(`  page console: ${message.text()}`);
  });

  // A platform authenticator that holds discoverable credentials and always
  // verifies the user, as Face ID does.
  const cdp = await context.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });

  await page.goto(`${origin}/spike/sign-in.html`);
  const status = page.locator("#status");
  let entries = 0;

  /** Clicks a button and waits for its line in the page's log; fails unless it says ok. */
  async function step(id) {
    await page.click(`#${id}`);
    entries++;
    await page.waitForFunction((n) => document.querySelectorAll("#log li").length >= n, entries);
    const line = page.locator("#log li").first();
    const text = await line.textContent();
    console.log(`  ${text}`);
    if ((await line.getAttribute("data-outcome")) !== "ok") throw new Error(`step failed: ${text}`);
  }

  async function expectStatus(pattern) {
    await page.waitForFunction(
      (source) => new RegExp(source).test(document.querySelector("#status")?.textContent ?? ""),
      pattern.source,
    );
    console.log(`  status: ${await status.textContent()}`);
  }

  await page.fill("#email", member.email);
  await page.fill("#password", member.password);
  await page.fill("#name", member.name);

  await step("sign-up");
  await expectStatus(/Signed in as spike@example\.com/);

  await step("add-passkey");
  const { credentials } = await cdp.send("WebAuthn.getCredentials", { authenticatorId });
  if (credentials.length !== 1)
    throw new Error(`expected one passkey, found ${credentials.length}`);
  if (credentials[0].rpId !== "localhost")
    throw new Error(`wrong relying party: ${credentials[0].rpId}`);

  await step("sign-out");
  await expectStatus(/Signed out/);

  await step("sign-in-passkey");
  await expectStatus(/Signed in as spike@example\.com/);
  const after = await cdp.send("WebAuthn.getCredentials", { authenticatorId });
  if (after.credentials[0].signCount < 1) throw new Error("the passkey was not used");

  await step("sign-out");
  await expectStatus(/Signed out/);

  await step("sign-in");
  await expectStatus(/Signed in as spike@example\.com/);

  console.log("spike: the passkey story passed");
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
  console.error(`spike: the Worker printed:\n${workerOutput.slice(-4000)}`);
} finally {
  await browser?.close();
  worker.kill();
  rmSync(state, { recursive: true, force: true });
}
