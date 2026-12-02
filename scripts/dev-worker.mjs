// `pnpm dev:worker`: `wrangler dev --local`, with the dev sign-in settings
// from `.dev.vars` passed on as `--var` flags.
//
// wrangler.jsonc declares `secrets.required`, and with that declared Wrangler
// loads from `.dev.vars` only the names in the list (or in `vars`); every other
// line is dropped, `--env-file` included (Cloudflare's "Secrets" page, checked
// 30 Nov 2026 against Wrangler 4.169). The dev provider's settings must not go
// in that list, which production checks at deploy, nor in `vars`, which every
// deploy would carry. `--var` is not filtered, so this script reads the few
// names below from `.dev.vars` and passes them that way. Wrangler shows them as
// "(hidden)" in its startup table.
//
// Only the names in LOCAL_ONLY are passed, so a secret never ends up in a
// process's arguments. `.dev.vars` stays the only place local settings live.

import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

const root = fileURLToPath(new URL("..", import.meta.url));

/** Local-only settings that Wrangler would drop from `.dev.vars`. */
export const LOCAL_ONLY = [
  "AUTH_MODE",
  "DEV_MEMBER_EMAIL",
  "DEV_CREDENTIAL",
  "USDA_API_KEY",
  "PROVIDER_CONTACT",
];

/**
 * The `--var` flags for the LOCAL_ONLY names set in a `.dev.vars` file's text.
 * A name that is missing, commented out or empty is left out.
 * @param {string} text
 * @returns {string[]}
 */
export function localVarArgs(text) {
  const values = parseEnv(text);
  return LOCAL_ONLY.flatMap((name) => {
    const value = values[name];
    return value === undefined || value === "" ? [] : ["--var", `${name}:${value}`];
  });
}

function main() {
  const devVars = join(root, ".dev.vars");
  const varArgs = existsSync(devVars) ? localVarArgs(readFileSync(devVars, "utf8")) : [];
  // Wrangler's package does not export its bin, so it is run by path. Tools
  // are installed at the workspace root.
  const wrangler = join(root, "node_modules", "wrangler", "bin", "wrangler.js");
  const child = spawn(
    process.execPath,
    [wrangler, "dev", "--local", ...varArgs, ...process.argv.slice(2)],
    { cwd: root, stdio: "inherit" },
  );
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, () => child.kill(signal));
  }
  child.on("exit", (code, signal) => {
    process.exitCode = code ?? (signal ? 1 : 0);
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main();
}
