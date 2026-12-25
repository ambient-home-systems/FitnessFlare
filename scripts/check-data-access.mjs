// Fails when Worker code outside the data layer reaches the database.
//
//   node scripts/check-data-access.mjs        (pnpm check:data)
//
// One of the four guards on the rule "only apps/worker/src/data/core/ touches
// the database", and the R2 bucket beside it (implementation plan §4.6, §9).
// The others are the lint rule in biome.json, the route types (routes see
// neither binding) and the permission matrix. This one looks for the calls
// themselves, so that a route which got round the lint rule and the types
// still fails CI.
//
// It reads every source file under apps/worker/src and looks for each pattern
// below outside the files allowed to use it. Repositories in data/repos/ write
// through `scope.write()`, never `.batch(`, so that rule stays at data/core/. It prints the allowed list every
// time, so that a reviewer sees in a pull request when the list grows.

import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const sourceDir = "apps/worker/src";

/** Only data/core/ holds the database. */
const CORE = "apps/worker/src/data/core/";

/** What the rest of the Worker may import from the data layer. */
const DATA_INDEX = "apps/worker/src/data/index.ts";

/**
 * What is looked for, and where it is allowed. A path that ends in "/" allows
 * the whole folder. Widening an entry changes who can reach the database:
 * the pull request says why, and the printed list shows it in the CI log.
 */
export const RULES = [
  {
    name: "the D1 binding",
    pattern: /\.DB\b|\[\s*["'`]DB["'`]\s*\]|\{[^}]*\bDB\b[^}]*\}\s*=/,
    allowed: [CORE],
  },
  // The R2 bucket: objects are reached through a scope, which keeps each
  // profile to its own keys (implementation plan §9).
  {
    name: "the R2 bucket",
    pattern: /\.BLOBS\b|\[\s*["'`]BLOBS["'`]\s*\]|\{[^}]*\bBLOBS\b[^}]*\}\s*=/,
    allowed: [CORE],
  },
  { name: "drizzle-orm/d1", pattern: /["'`]drizzle-orm\/d1["'`]/, allowed: [CORE] },
  {
    name: "an import from data/core",
    pattern: /["'`][^"'`]*\bdata\/core\b/,
    allowed: ["apps/worker/src/data/"],
  },
  { name: "drizzle(", pattern: /\bdrizzle\s*\(/, allowed: [CORE] },
  // What turns the database token into a query builder or the bucket, by
  // name, imports included, so that no file outside data/core (a repository
  // included) can reach rows or objects without a scope (the T0.13 review,
  // issue #21). Not after a hyphen, so that "drizzle-orm" is not one.
  {
    name: "orm, bucket, systemOrm or systemBucket",
    pattern: /(?<![\w-])(?:orm|bucket|systemOrm|systemBucket)\b/,
    allowed: [CORE],
  },
  { name: ".prepare(", pattern: /\.prepare\s*\(/, allowed: [CORE] },
  { name: ".batch(", pattern: /\.batch\s*\(/, allowed: [CORE] },
  { name: ".exec(", pattern: /\.exec\s*\(/, allowed: [CORE] },
  // Scopes for system tables (implementation plan §4.4): sign-in, the two
  // routes that read only rows about the actor or an invitation, and the
  // route that says only whether anyone has signed up. Each scope maker is
  // matched by its name, not only by a call, so that importing it under
  // another name, or handing it on, is caught too (the T0.13 review, issue
  // #22). data/index.ts names each once, to export it.
  {
    name: "systemScope(",
    pattern: /\bsystemScope\b/,
    allowed: [
      CORE,
      DATA_INDEX,
      "apps/worker/src/auth/",
      "apps/worker/src/routes/me.ts",
      "apps/worker/src/routes/invitations.ts",
      "apps/worker/src/routes/install.ts",
      // Reads the food providers' key and contact, set by the owner or an admin; no member's data.
      "apps/worker/src/routes/providers.ts",
      // The map's switch and credit, set by the owner or an admin, read by any member (T3.24).
      "apps/worker/src/routes/map.ts",
      // The weather's switch, set by the owner or an admin, read by any member (T3.27).
      "apps/worker/src/routes/weather.ts",
      // The install's saved import mappings, read by any member (T2.14).
      "apps/worker/src/routes/imports.ts",
      // Jobs (T2.3): whether a job's member is still active, before their profile is opened.
      "apps/worker/src/jobs/runner.ts",
      // The daily sweep (T2.3): the list of active members, idempotency keys,
      // and objects under members who no longer exist. No member's rows.
      "apps/worker/src/jobs/sweep.ts",
    ],
  },
  {
    name: "adminScope(",
    pattern: /\badminScope\b/,
    allowed: [CORE, DATA_INDEX, "apps/worker/src/routes/admin.ts"],
  },
  // The two places a profile is opened: the middleware in front of
  // /profiles/:profileId, and the job runner, which opens the profile of the
  // member a job belongs to (T2.3, Phase 2 plan §4.2). No handler of a job
  // opens one: it is given its member's scope.
  {
    name: "openProfile(",
    pattern: /\bopenProfile\b/,
    allowed: [
      CORE,
      DATA_INDEX,
      "apps/worker/src/routes/profiles.ts",
      "apps/worker/src/jobs/runner.ts",
    ],
  },
  // The catalog writer (T3.5, Phase 3 plan §4.4): the one way to write the
  // exercise catalog, which is nobody's. Only the job runner makes one, for
  // a catalog import of the owner's or an admin's, and hands it to the
  // handler; no handler or route makes one.
  {
    name: "openCatalogWriter(",
    pattern: /\bopenCatalogWriter\b/,
    allowed: [CORE, DATA_INDEX, "apps/worker/src/jobs/runner.ts"],
  },
  // The jobs queue (T2.3): only the jobs code sends to it, so a message's
  // member is always one whose scope made the job.
  {
    name: "the jobs queue",
    pattern: /\.JOBS\b|\[\s*["'`]JOBS["'`]\s*\]|\{[^}]*\bJOBS\b[^}]*\}\s*=/,
    allowed: ["apps/worker/src/jobs/"],
  },
  // Who is asking is decided in one place, the sign-in middleware: a route
  // that set the actor itself could open anyone's profile (issue #22).
  {
    name: "setting the actor",
    pattern: /\.set\(\s*["'`]actor["'`]/,
    allowed: ["apps/worker/src/auth/middleware.ts"],
  },
];

/** A line that is only a comment, which may name what it describes. */
const COMMENT_LINE = /^\s*(?:\/\/|\/\*|\*)/;

const SOURCE_FILE = /\.(?:ts|tsx|mts|cts|js|mjs|cjs)$/;

function isAllowed(path, allowed) {
  return allowed.some((entry) => (entry.endsWith("/") ? path.startsWith(entry) : path === entry));
}

/**
 * Every use of a pattern outside its allowed files.
 * @param {{ path: string, text: string }[]} files paths relative to the repository root, with "/"
 */
export function findViolations(files) {
  const violations = [];
  for (const { path, text } of files) {
    const lines = text.split("\n");
    for (const rule of RULES) {
      if (isAllowed(path, rule.allowed)) continue;
      lines.forEach((line, index) => {
        if (COMMENT_LINE.test(line)) return;
        if (rule.pattern.test(line)) {
          violations.push({ path, line: index + 1, rule: rule.name, text: line.trim() });
        }
      });
    }
  }
  return violations;
}

/** Every source file under apps/worker/src, as { path, text }. */
export function readSources(base = root) {
  const files = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (SOURCE_FILE.test(entry.name)) {
        const path = relative(base, full).split(sep).join("/");
        files.push({ path, text: readFileSync(full, "utf8") });
      }
    }
  };
  walk(join(base, sourceDir));
  return files;
}

function main() {
  const files = readSources();
  const violations = findViolations(files);

  console.log("check-data-access: where each is allowed");
  for (const rule of RULES) {
    console.log(`  ${rule.name}: ${rule.allowed.join(", ")}`);
  }

  if (violations.length > 0) {
    console.error(`\ncheck-data-access: ${violations.length} use(s) outside the data layer:`);
    for (const v of violations) {
      console.error(`  ${v.path}:${v.line}  ${v.rule}  ${v.text}`);
    }
    console.error(
      "\nCode outside apps/worker/src/data/ calls repository functions from data/index.ts, never the database.",
    );
    process.exit(1);
  }
  console.log(`\ncheck-data-access: ${files.length} files checked, none reaches the database.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main();
}
