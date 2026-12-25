// The guards on "only apps/worker/src/data/core/ touches the database"
// (implementation plan §4.6), each tried against a route file that reaches for
// the database. If one of these starts passing, a guard has been switched off.

import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { findViolations, RULES, readSources } from "./check-data-access.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const worker = join(root, "apps", "worker");
const bin = (name: string) => join(root, "node_modules", ".bin", name);

function run(command: string, args: string[], cwd: string) {
  const result = spawnSync(command, args, { cwd, encoding: "utf8" });
  if (result.error) throw result.error;
  return { status: result.status, output: `${result.stdout}${result.stderr}` };
}

/** A route that imports the database layer and queries D1 itself. */
const BAD_ROUTE = `import { drizzle } from "drizzle-orm/d1";
import { Hono } from "hono";
import type { AppEnv } from "../app";
import { orm } from "../data/core/database";

export const route = new Hono<AppEnv>()
  .get("/raw", async (c) => c.json(await c.env.DB.prepare("SELECT 1").first()))
  .get("/orm", async (c) => c.json(await drizzle(c.env.DB).run("SELECT 1")))
  .get("/token", async (c) => c.json(await orm(c.env.database).run("SELECT 1")))
  .get("/blob", async (c) => c.body((await c.env.BLOBS.get("assets/someone/file"))?.body ?? null));
`;

/** The same route, written as routes must be: it only carries the token. */
const GOOD_ROUTE = `import { Hono } from "hono";
import type { AppEnv } from "../app";
import type { Database } from "../data";

const describeDatabase = (database: Database) => typeof database;

export const route = new Hono<AppEnv>().get("/", (c) =>
  c.json({ database: describeDatabase(c.env.database) }),
);
`;

describe("pnpm check:data", () => {
  it("passes on the Worker as it is", () => {
    expect(findViolations(readSources())).toEqual([]);
  });

  it("refuses a route that reaches the database, naming each line", () => {
    const violations = findViolations([{ path: "apps/worker/src/routes/bad.ts", text: BAD_ROUTE }]);
    const found = new Set(violations.map((v: { rule: string }) => v.rule));

    expect(found).toEqual(
      new Set([
        "the D1 binding",
        "the R2 bucket",
        "drizzle-orm/d1",
        "an import from data/core",
        "drizzle(",
        "orm, bucket, systemOrm or systemBucket",
        ".prepare(",
      ]),
    );
  });

  it.each([
    ["the D1 binding", "const { DB } = env;"],
    ["the D1 binding", 'const db = env["DB"];'],
    ["the R2 bucket", "const { BLOBS } = env;"],
    ["the R2 bucket", 'await env["BLOBS"].get(key);'],
    [".batch(", "await db.batch([a, b]);"],
    [".exec(", 'await db.exec("DELETE FROM members");'],
    ["systemScope(", 'const scope = systemScope("because");'],
    ["adminScope(", "const scope = adminScope(c.env.database, actor);"],
    ["openProfile(", "const scope = await openProfile(c.env.database, actor, id);"],
    // By name, not only by a call (issue #22).
    ["openProfile(", 'import { openProfile as open } from "../data";'],
    ["systemScope(", "const system = systemScope;"],
    ["adminScope(", "export const scopes = { adminScope };"],
    ["setting the actor", 'c.set("actor", { member: someone, limit: "full" });'],
    // What makes rows and objects reachable without a scope (issue #21).
    ["orm, bucket, systemOrm or systemBucket", "return orm(database).select().from(waterEntries);"],
    ["orm, bucket, systemOrm or systemBucket", "await bucket(database).get(key);"],
    [
      "orm, bucket, systemOrm or systemBucket",
      'import { type Database, bucket, orm } from "../core/database";',
    ],
    ["orm, bucket, systemOrm or systemBucket", 'const db = systemOrm(scope, "write");'],
    ["orm, bucket, systemOrm or systemBucket", "await systemBucket(scope).list();"],
    // T2.3: only the jobs code sends to the jobs queue.
    ["the jobs queue", "await c.env.JOBS.send({ jobId, memberId, stage: null });"],
    ["the jobs queue", "const { JOBS } = c.env;"],
    ["an import from data/core", 'const core = await import("./data/core/database");'],
  ])("refuses %s outside data/core: %s", (rule, line) => {
    const violations = findViolations([{ path: "apps/worker/src/app.ts", text: line }]);
    expect(violations.map((v: { rule: string }) => v.rule)).toContain(rule);
  });

  it("allows the same code inside data/core, and imports of data/core from elsewhere in data/", () => {
    expect(
      findViolations([
        { path: "apps/worker/src/data/core/database.ts", text: BAD_ROUTE },
        { path: "apps/worker/src/data/index.ts", text: 'export * from "./core/bindings";' },
      ]),
    ).toEqual([]);
  });

  it("refuses a repository that reaches rows and objects without a scope (issue #21)", () => {
    // As the T0.13 review wrote it: a repository taking the database token and
    // a member ID, and a route handing it an ID from its path. Both passed
    // every guard before.
    const repository = `import { type Database, bucket, orm } from "../core/database";
import { waterEntries } from "../core/schema";

export async function everyWaterEntry(database: Database, memberId: string) {
  await bucket(database).get(\`assets/\${memberId}/anything\`);
  return orm(database).select().from(waterEntries);
}
`;
    const violations = findViolations([
      { path: "apps/worker/src/data/repos/reports.ts", text: repository },
    ]);
    expect(violations.map((v: { line: number }) => v.line)).toEqual([1, 5, 6]);
  });

  it("does not mistake drizzle-orm for orm", () => {
    expect(
      findViolations([
        { path: "apps/worker/src/data/repos/water.ts", text: 'import { eq } from "drizzle-orm";' },
      ]),
    ).toEqual([]);
  });

  it("ignores lines that are only comments", () => {
    const text = "// Routes never see c.env.DB.\n/* or db.prepare() */\n * nor .batch()\n";
    expect(findViolations([{ path: "apps/worker/src/app.ts", text }])).toEqual([]);
  });

  const SCOPE_MAKERS = ["systemScope(", "adminScope(", "openProfile(", "openCatalogWriter("];
  /** Not a way to the database: who is asking, set by the sign-in middleware only. */
  const ACTOR = "setting the actor";
  /** Not a way to the database either: the jobs queue, sent to by the jobs code only (T2.3). */
  const QUEUE = "the jobs queue";

  it("allows each way to the database only inside the data layer", () => {
    for (const rule of RULES.filter(
      (r: { name: string }) =>
        !SCOPE_MAKERS.includes(r.name) && r.name !== ACTOR && r.name !== QUEUE,
    )) {
      for (const entry of rule.allowed) {
        expect(entry.startsWith("apps/worker/src/data/")).toBe(true);
      }
    }
  });

  it("lets only these files make a scope", () => {
    const allowed = Object.fromEntries(
      RULES.filter((r: { name: string }) => SCOPE_MAKERS.includes(r.name)).map(
        (r: { name: string; allowed: string[] }) => [r.name, r.allowed],
      ),
    );

    expect(allowed).toEqual({
      "systemScope(": [
        "apps/worker/src/data/core/",
        // Each maker is named there once, to export it (issue #22).
        "apps/worker/src/data/index.ts",
        "apps/worker/src/auth/",
        "apps/worker/src/routes/me.ts",
        "apps/worker/src/routes/invitations.ts",
        // T0.12: whether anyone has signed up yet, with no sign-in.
        "apps/worker/src/routes/install.ts",
        // After T1.9: the food providers' key and contact, set in the app; no member's data.
        "apps/worker/src/routes/providers.ts",
        // T3.24: whether the map is on and its credit, for any member's activity; no member's data.
        "apps/worker/src/routes/map.ts",
        // T3.27: whether the install has weather on, for any member; no member's data.
        "apps/worker/src/routes/weather.ts",
        // T2.14: the install's saved mappings, for any member's mapping screen; no member's data.
        "apps/worker/src/routes/imports.ts",
        // T2.3: whether a job's member is active; the sweep's walk of members.
        "apps/worker/src/jobs/runner.ts",
        "apps/worker/src/jobs/sweep.ts",
      ],
      "adminScope(": [
        "apps/worker/src/data/core/",
        "apps/worker/src/data/index.ts",
        "apps/worker/src/routes/admin.ts",
      ],
      "openProfile(": [
        "apps/worker/src/data/core/",
        "apps/worker/src/data/index.ts",
        "apps/worker/src/routes/profiles.ts",
        // T2.3: the runner opens the profile of the member a job belongs to.
        "apps/worker/src/jobs/runner.ts",
      ],
      // T3.5: the runner makes the catalog writer for an admin's catalog import.
      "openCatalogWriter(": [
        "apps/worker/src/data/core/",
        "apps/worker/src/data/index.ts",
        "apps/worker/src/jobs/runner.ts",
      ],
    });
    expect(RULES.find((r: { name: string }) => r.name === ACTOR)?.allowed).toEqual([
      "apps/worker/src/auth/middleware.ts",
    ]);
    expect(RULES.find((r: { name: string }) => r.name === QUEUE)?.allowed).toEqual([
      "apps/worker/src/jobs/",
    ]);
  });

  // T2.3: the runner opens a job's profile; a handler is given the scope and never opens one.
  it("allows openProfile( in the job runner and refuses it in a job's handler", () => {
    const line = "const scope = await openProfile(database, actor, memberId);";
    expect(
      findViolations([{ path: "apps/worker/src/jobs/runner.ts", text: line }]).map(
        (v: { rule: string }) => v.rule,
      ),
    ).not.toContain("openProfile(");
    for (const path of [
      "apps/worker/src/jobs/handlers.ts",
      "apps/worker/src/jobs/importCsv.ts",
      "apps/worker/src/jobs/sweep.ts",
    ]) {
      expect(findViolations([{ path, text: line }]).map((v: { rule: string }) => v.rule)).toContain(
        "openProfile(",
      );
    }
  });

  // T3.5: the runner makes the catalog writer and hands it on; a handler or a route never makes one.
  it("allows openCatalogWriter( in the job runner and refuses it in a handler or a route", () => {
    const line = "const catalog = openCatalogWriter(systemScope(database, why), member);";
    const rules = (path: string) =>
      findViolations([{ path, text: line }]).map((v: { rule: string }) => v.rule);
    expect(rules("apps/worker/src/jobs/runner.ts")).not.toContain("openCatalogWriter(");
    for (const path of [
      "apps/worker/src/jobs/catalog.ts",
      "apps/worker/src/jobs/handlers.ts",
      "apps/worker/src/routes/catalog.ts",
      "apps/worker/src/routes/admin.ts",
      "apps/worker/src/data/repos/catalog.ts",
    ]) {
      expect(rules(path)).toContain("openCatalogWriter(");
    }
  });
});

describe("pnpm lint", () => {
  let dir: string;

  // Biome reads overrides only for files on disk, and skips git-ignored ones,
  // so the route is written into a copy of the repository's layout with the
  // real biome.json beside it.
  function lint(path: string, text: string) {
    const file = join(dir, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
    return run(bin("biome"), ["lint", "--vcs-enabled=false", path], dir);
  }

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "fitnessflare-lint-"));
    copyFileSync(join(root, "biome.json"), join(dir, "biome.json"));
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("refuses a route that imports the database layer", () => {
    const { status, output } = lint("apps/worker/src/routes/bad.ts", BAD_ROUTE);

    expect(status).not.toBe(0);
    expect(output).toContain("bad.ts:1:25 lint/style/noRestrictedImports");
    expect(output).toContain("bad.ts:4:21 lint/style/noRestrictedImports");
  });

  it("refuses the Worker's env from cloudflare:workers outside data/", () => {
    const text = 'import { env } from "cloudflare:workers";\n\nexport const bindings = env;\n';
    const { status, output } = lint("apps/worker/src/auth/bad.ts", text);

    expect(status).not.toBe(0);
    expect(output).toContain("lint/style/noRestrictedImports");
  });

  it("allows a route that only carries the token", () => {
    const { status, output } = lint("apps/worker/src/routes/good.ts", GOOD_ROUTE);
    expect(output).not.toContain("noRestrictedImports");
    expect(status).toBe(0);
  });

  it("allows the data layer to import its own core", () => {
    const text = 'import { orm } from "../core/database";\n\nexport const builder = orm;\n';
    const { status } = lint("apps/worker/src/data/repos/fine.ts", text);
    expect(status).toBe(0);
  });
});

describe("pnpm typecheck", () => {
  let dir: string;

  // The route is checked with the Worker's own compiler settings and types,
  // from a git-ignored folder inside apps/worker so that it resolves the
  // Worker's dependencies. Its imports point at the real source.
  function typecheck(text: string) {
    mkdirSync(join(dir, "routes"), { recursive: true });
    writeFileSync(join(dir, "routes", "route.ts"), text.replaceAll('"../', '"../../../src/'));
    return run(bin("tsc"), ["--noEmit", "-p", dir], worker);
  }

  beforeAll(() => {
    // `pnpm typecheck` generates the Worker's binding types; a bare `pnpm test` may not have.
    if (!existsSync(join(worker, "worker-configuration.d.ts"))) {
      const types = run("pnpm", ["run", "types"], root);
      if (types.status !== 0) throw new Error(types.output);
    }
    mkdirSync(join(worker, ".probes"), { recursive: true });
    dir = mkdtempSync(join(worker, ".probes", "typecheck-"));
    writeFileSync(
      join(dir, "tsconfig.json"),
      JSON.stringify({
        extends: "../../tsconfig.json",
        include: ["routes", "../../worker-configuration.d.ts"],
      }),
    );
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("refuses a route that reaches for the D1 binding or the bucket", () => {
    const { status, output } = typecheck(BAD_ROUTE);

    expect(status).not.toBe(0);
    // c.env.DB on lines 7 and 8: routes are typed without the binding.
    expect(output).toMatch(/route\.ts\(7,\d+\): error TS2339: Property 'DB' does not exist/);
    expect(output).toMatch(/route\.ts\(8,\d+\): error TS2339: Property 'DB' does not exist/);
    // c.env.BLOBS on line 10: nor with the bucket.
    expect(output).toMatch(/route\.ts\(10,\d+\): error TS2339: Property 'BLOBS' does not exist/);
  });

  it("refuses a route that treats the database token as a query builder", () => {
    const text = `${GOOD_ROUTE}
export const query = (c: { env: import("../app").AppEnv["Bindings"] }) =>
  c.env.database.select();
`;
    const { status, output } = typecheck(text);

    expect(status).not.toBe(0);
    expect(output).toMatch(/error TS2339: Property 'select' does not exist on type 'Database'/);
  });

  it("allows a route that only carries the token", () => {
    const { status, output } = typecheck(GOOD_ROUTE);
    expect(output).toBe("");
    expect(status).toBe(0);
  });
});

describe("pnpm db:check", () => {
  let dir: string;

  beforeAll(() => {
    mkdirSync(join(worker, ".probes"), { recursive: true });
    dir = mkdtempSync(join(worker, ".probes", "schema-"));
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  /** Runs the check with the real migrations and the real schema plus `extra`. */
  function check(extra: string) {
    const name = dir.slice(worker.length + 1).replaceAll("\\", "/");
    writeFileSync(
      join(dir, "schema.ts"),
      `import { sqliteTable, text } from "drizzle-orm/sqlite-core";\n` +
        `export * from "../../src/data/core/schema";\n${extra}`,
    );
    writeFileSync(
      join(dir, "drizzle.config.ts"),
      `import { defineConfig } from "drizzle-kit";\n` +
        `export default defineConfig({ dialect: "sqlite", schema: "./${name}/schema.ts", out: "./migrations" });\n`,
    );
    return run(
      "node",
      ["scripts/check-migrations.mjs", "--config", `${name}/drizzle.config.ts`],
      root,
    );
  }

  it("passes on the schema and migrations as they are", () => {
    const { status, output } = run("node", ["scripts/check-migrations.mjs"], root);
    expect(output).toContain("the schema and the migrations agree");
    expect(status).toBe(0);
  });

  it("fails on a schema change that has no migration", () => {
    const { status, output } = check(
      `export const probe = sqliteTable("probe", { id: text("id").primaryKey() });\n`,
    );

    expect(status).not.toBe(0);
    expect(output).toContain("the schema has changes with no migration");
    expect(output).toContain("create_table probe");
  });
});
