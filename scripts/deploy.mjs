// Builds the web app, applies database migrations, and deploys the Worker.
// Ported from Recipeflare's script of the same name.
//
//   node scripts/deploy.mjs                 deploy the top-level (production) config
//   node scripts/deploy.mjs --env staging   deploy the staging environment
//   node scripts/deploy.mjs --dry-run       build and bundle, but change nothing remote
//
// Everything that identifies the install comes from the environment, never from
// the repository:
//
//   APP_HOSTNAME       The hostname to serve the app on, attached to the Worker
//                      as a custom domain. The Wrangler file turns off the
//                      workers.dev and preview addresses, so without it the
//                      Worker has no address at all.
//   REQUIRE_HOSTNAME   Set to "true" to fail when APP_HOSTNAME is missing. CI
//                      sets it, so a deploy never leaves the app unreachable.
//   AUTH_SECRET        The sign-in library's signing secret, at least 32
//                      characters. Required by any deploy with a hostname, and
//                      passed to the Worker as a secret. The Worker's other
//                      sign-in setting, APP_ORIGIN, is made from APP_HOSTNAME.
//   VAPID_PUBLIC_KEY   The install's key pair for alerts on a locked phone
//   VAPID_PRIVATE_KEY  (T3.32), passed to the Worker as secrets when set.
//                      Without them the app offers no alerts.
//
// Wrangler reads CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID itself.
//
// The repository and its CI logs are public. GitHub masks the values of
// secrets, and this script never prints the hostname. What Wrangler prints is
// passed through with anything shaped like a Cloudflare ID replaced, because
// Wrangler names the databases and buckets it creates and migrates by their IDs.

import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const migrationsDir = join(root, "apps", "worker", "migrations");

/**
 * Worker secrets taken from the environment when they are set: the sign-in
 * secret (T0.6), and the key pair that signs alerts on a locked phone
 * (T3.32). Each is named in docs/operations.md, and passed to this script by
 * the deploy jobs. The food providers' key and contact are set in the app
 * (More, Food providers), not here.
 */
const SECRET_NAMES = ["AUTH_SECRET", "VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY"];

/** The shortest AUTH_SECRET accepted, as in apps/worker/src/auth/settings.ts. */
const MIN_SECRET_LENGTH = 32;

function fail(message) {
  console.error(`deploy: ${message}`);
  process.exit(1);
}

function parseArgs(argv) {
  let env = null;
  let dryRun = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg === "--env" || arg === "-e") {
      env = argv[++i] ?? fail("--env needs a value");
    } else if (arg.startsWith("--env=")) {
      env = arg.slice("--env=".length);
    } else {
      fail(`unknown argument "${arg}"`);
    }
  }
  if (env !== null && !/^[a-z][a-z0-9-]*$/.test(env)) {
    fail(`"${env}" is not a valid environment name`);
  }
  return { env, dryRun };
}

/**
 * The hostname and each domain above it, longest first. GitHub masks the
 * secret's whole value in a log, but not the domain it sits in, which Wrangler
 * may print on its own when it attaches the hostname.
 */
function namesToHide(hostname) {
  const labels = hostname.toLowerCase().split(".");
  const names = [];
  for (let i = 0; i <= labels.length - 2; i++) {
    names.push(labels.slice(i).join("."));
  }
  return names;
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

let hiddenNames = [];

/** Replaces anything shaped like a Cloudflare ID, and the app's hostname and its domains. */
function redact(text) {
  let out = (text ?? "")
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "<id>")
    .replace(/\b[0-9a-f]{32}\b/gi, "<id>");
  for (const name of hiddenNames) {
    out = out.replace(new RegExp(escapeRegExp(name), "gi"), "<hostname>");
  }
  return out;
}

/** Runs a command and prints what it printed, redacted. Fails the deploy if it fails. */
function run(label, command, args) {
  console.log(`\ndeploy: ${label}`);
  const result = spawnSync(command, args, {
    cwd: root,
    encoding: "utf8",
    // No terminal on either end, so Wrangler never waits for a yes.
    stdio: ["ignore", "pipe", "pipe"],
    // pnpm is a .cmd shim on Windows, which needs a shell to start.
    shell: process.platform === "win32",
    env: { ...process.env, CI: process.env.CI ?? "true" },
    maxBuffer: 64 * 1024 * 1024,
  });
  process.stdout.write(redact(result.stdout));
  process.stderr.write(redact(result.stderr));
  if (result.error) {
    fail(`could not start ${command}: ${result.error.message}`);
  }
  if (result.status !== 0) {
    fail(`"${label}" failed with exit code ${result.status}`);
  }
}

/** True if a command succeeds. Nothing it prints is shown: a queue's details include its ID. */
function succeeds(command, args) {
  const result = spawnSync(command, args, {
    cwd: root,
    stdio: "ignore",
    shell: process.platform === "win32",
    env: { ...process.env, CI: process.env.CI ?? "true" },
  });
  return result.status === 0;
}

/** JSON with comments and trailing commas, as wrangler.jsonc is written, parsed. From Recipeflare. */
function parseJsonc(text) {
  let out = "";
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (inString) {
      out += char;
      if (char === "\\") {
        out += text[++i] ?? "";
      } else if (char === '"') {
        inString = false;
      }
    } else if (char === '"') {
      inString = true;
      out += char;
    } else if (char === "/" && text[i + 1] === "/") {
      while (i < text.length && text[i] !== "\n") {
        i++;
      }
      out += "\n";
    } else if (char === "/" && text[i + 1] === "*") {
      i = text.indexOf("*/", i + 2);
      if (i === -1) {
        break;
      }
      i++;
    } else {
      out += char;
    }
  }
  return JSON.parse(out.replace(/,(\s*[}\]])/g, "$1"));
}

/**
 * Every queue this environment's Worker sends to, consumes or sends dead
 * letters to (T2.3). Wrangler refuses to deploy a consumer of a queue that
 * does not exist, so each is made first if it is missing. Queue names are in
 * the Wrangler file and identify nobody.
 */
function queuesToEnsure(envName) {
  const config = parseJsonc(readFileSync(join(root, "wrangler.jsonc"), "utf8"));
  const queues = (envName ? config.env?.[envName]?.queues : config.queues) ?? {};
  const named = [
    ...(queues.producers ?? []).map((producer) => producer.queue),
    ...(queues.consumers ?? []).flatMap((consumer) => [consumer.queue, consumer.dead_letter_queue]),
  ];
  return [...new Set(named)].filter(
    (name) => typeof name === "string" && /^[a-z0-9-]{1,63}$/.test(name),
  );
}

function hasMigrations() {
  return (
    existsSync(migrationsDir) && readdirSync(migrationsDir).some((name) => !name.startsWith("."))
  );
}

/** A hostname only: no scheme, path, port or spaces. */
function validHostname(value) {
  return /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(value);
}

const { env, dryRun } = parseArgs(process.argv.slice(2));
// An empty --env names the top-level configuration, which is production.
const envArgs = ["--env", env ?? ""];
const hostname = process.env.APP_HOSTNAME?.trim() ?? "";

if (hostname === "" && process.env.REQUIRE_HOSTNAME === "true") {
  fail("APP_HOSTNAME is not set. Add it as a secret of this deploy environment.");
}
if (hostname !== "" && !validHostname(hostname)) {
  // Do not print the value: it may be a mistyped secret.
  fail("APP_HOSTNAME is not a plain hostname. Use a name such as app.example.com.");
}
hiddenNames = hostname === "" ? [] : namesToHide(hostname);

// A Worker that can be reached must be able to sign people in. Without the
// secret its sign-in routes answer 503, so the deploy stops here instead.
const authSecret = process.env.AUTH_SECRET?.trim() ?? "";
if (!dryRun && hostname !== "" && authSecret.length < MIN_SECRET_LENGTH) {
  fail(
    `AUTH_SECRET is not set or is shorter than ${MIN_SECRET_LENGTH} characters. Add it as a secret of this deploy environment.`,
  );
}

run("build the web app", "pnpm", ["run", "build"]);

if (dryRun) {
  console.log("\ndeploy: dry run, skipping database migrations");
} else if (hasMigrations()) {
  // Before the new code is uploaded: each migration must work with the code already live.
  run("apply database migrations", "pnpm", [
    "exec",
    "wrangler",
    "d1",
    "migrations",
    "apply",
    "DB",
    "--remote",
    ...envArgs,
  ]);
} else {
  console.log("\ndeploy: no database migrations to apply");
}

if (dryRun) {
  console.log("\ndeploy: dry run, not checking the queues");
} else {
  for (const queue of queuesToEnsure(env)) {
    if (succeeds("pnpm", ["exec", "wrangler", "queues", "info", queue])) {
      console.log(`\ndeploy: queue ${queue} exists`);
    } else {
      run(`create queue ${queue}`, "pnpm", ["exec", "wrangler", "queues", "create", queue]);
    }
  }
}

const secrets = SECRET_NAMES.map((name) => [name, process.env[name]?.trim() ?? ""]).filter(
  ([, value]) => value !== "",
);
if (hostname !== "") {
  // The sign-in library's address, and the passkey's relying party: always
  // the app's own hostname, never a parent domain.
  secrets.push(["APP_ORIGIN", `https://${hostname}`]);
}

const deployArgs = ["exec", "wrangler", "deploy", ...envArgs];
if (hostname !== "") {
  deployArgs.push("--domain", hostname);
}
if (dryRun) {
  deployArgs.push("--dry-run");
}

let secretsDir = null;
try {
  if (secrets.length > 0) {
    secretsDir = mkdtempSync(join(tmpdir(), "fitnessflare-deploy-"));
    const secretsFile = join(secretsDir, "secrets.json");
    // JSON, not dotenv: Wrangler expands $VAR in a dotenv file.
    writeFileSync(secretsFile, JSON.stringify(Object.fromEntries(secrets)), { mode: 0o600 });
    deployArgs.push("--secrets-file", secretsFile);
    console.log(`\ndeploy: setting ${secrets.length} Worker secret(s)`);
  }
  run(`deploy the Worker (${env ?? "production"})`, "pnpm", deployArgs);
} finally {
  if (secretsDir) {
    rmSync(secretsDir, { recursive: true, force: true });
  }
}

console.log("\ndeploy: done");
