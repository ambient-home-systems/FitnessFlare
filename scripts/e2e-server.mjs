// Serves the built app from a local Worker for the end-to-end run, on its own
// port and with its own empty database, so a run never touches the data that
// `pnpm dev` uses and always starts from an empty install. Ported from
// Recipeflare's, with the app's real sign-in in place of the dev provider.
//
//   node scripts/e2e-server.mjs <port>
//
// Playwright starts and stops this (playwright.config.ts).

import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const port = process.argv[2] ?? "8799";
const state = join(root, ".wrangler", "e2e");

function run(label, command, args) {
  const result = spawnSync(command, args, {
    cwd: root,
    stdio: "inherit",
    shell: process.platform === "win32",
    env: { ...process.env, CI: process.env.CI ?? "true" },
  });
  if (result.status !== 0) {
    console.error(`e2e: "${label}" failed`);
    process.exit(result.status ?? 1);
  }
}

rmSync(state, { recursive: true, force: true });
run("build the web app", "pnpm", ["run", "build"]);
run("apply migrations", "pnpm", [
  "exec",
  "wrangler",
  "d1",
  "migrations",
  "apply",
  "DB",
  "--local",
  "--persist-to",
  state,
]);

// The app's own sign-in, as deployed: no dev provider. The address and the
// secret are made up for this run, and the secret is never printed. Both
// rate limits in front of sign-in count per client address, and each test
// sends its own (e2e/fixtures.ts).
const server = spawn(
  "pnpm",
  [
    "exec",
    "wrangler",
    "dev",
    "--local",
    "--port",
    port,
    "--persist-to",
    state,
    "--var",
    `APP_ORIGIN:http://localhost:${port}`,
    "--var",
    `AUTH_SECRET:${randomBytes(32).toString("hex")}`,
    "--show-interactive-dev-session=false",
  ],
  {
    cwd: root,
    stdio: "inherit",
    shell: process.platform === "win32",
    env: { ...process.env, CI: process.env.CI ?? "true" },
  },
);
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => server.kill(signal));
}
server.on("exit", (code) => process.exit(code ?? 0));
