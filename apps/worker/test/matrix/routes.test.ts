import { createExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { newId } from "@fitnessflare/schema";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../src/app";
import {
  adminOnly,
  readOnlyReads,
  requireActor,
  sameOriginWrites,
  signInRateLimit,
} from "../../src/auth/middleware";
import { appBindings } from "../../src/data";
import { POLICY } from "../../src/data/core/policy";
import { MAP_TILES_KEY } from "../../src/data/core/scope";
import { noStore } from "../../src/http";
import { openProfileScope, type ProfileGuard, profileGuardOf } from "../../src/routes/profiles";
import { setProviderDeps } from "../../src/routes/providers";
import { insertFileReview } from "../activities/fixtures";
import { CASES, type CatalogCase, insertCatalogImage, type TableCase } from "./cases";
import { ACTORS, type ActorName, type Cast, expected, FIXTURE_DATE, seedCast } from "./cast";
import { ROUTES, type RouteRow } from "./routes";

// The permission matrix, per route (implementation plan §4.7). Every route
// the app registers must be in the route table, and every route under
// /profiles/:profileId/ must start with its guard. Then every actor calls
// every route with no valid body, signed in through the dev provider as each
// member of the cast, and gets the answer the policy says.

type Registered = { method: string; path: string; handlers: unknown[] };

/**
 * The middleware the app mounts with `.use()`, by name. Anything else the app
 * registers is a route and must be in the route table, a handler mounted on
 * ALL with a wildcard included: telling middleware by the shape of its path
 * would let such a handler through unlisted (the T0.13 review, issue #23). New
 * middleware is added here, where a reviewer sees it.
 */
const MIDDLEWARE = new Map<unknown, string>([
  [signInRateLimit, "signInRateLimit"],
  [sameOriginWrites, "sameOriginWrites"],
  [requireActor, "requireActor"],
  [openProfileScope, "openProfileScope"],
  [readOnlyReads, "readOnlyReads"],
  [adminOnly, "adminOnly"],
  [noStore, "noStore"],
]);

/** The app's routes, one per method and path, with their handlers in order. Middleware is left out. */
function registeredRoutes(
  app: { routes: { method: string; path: string; handler: unknown }[] } = createApp(),
): Registered[] {
  const byKey = new Map<string, Registered>();
  for (const route of app.routes) {
    if (MIDDLEWARE.has(route.handler)) continue;
    const key = `${route.method} ${route.path}`;
    const found = byKey.get(key) ?? { method: route.method, path: route.path, handlers: [] };
    found.handlers.push(route.handler);
    byKey.set(key, found);
  }
  return [...byKey.values()];
}

const key = (route: { method: string; path: string }) => `${route.method} ${route.path}`;

describe("the route table", () => {
  it("names every route the app registers, and no other", () => {
    const registered = registeredRoutes().map(key).sort();
    const listed = ROUTES.map(key).sort();

    expect(registered.filter((route) => !listed.includes(route))).toEqual([]);
    expect(listed.filter((route) => !registered.includes(route))).toEqual([]);
  });

  it("puts a guard first on every route under /profiles/:profileId/, matching its row", () => {
    for (const route of registeredRoutes()) {
      if (!route.path.startsWith("/api/v1/profiles/")) continue;
      const row = ROUTES.find((r) => key(r) === key(route));
      const guard: ProfileGuard | undefined = profileGuardOf(route.handlers[0]);

      expect(guard, `${key(route)} has no profileRoute() guard`).toBeDefined();
      expect(row?.kind, key(route)).toBe("profile");
      if (row?.kind === "profile") expect(guard).toEqual({ table: row.table, access: row.access });
    }
  });

  it("has no route that makes or reads a grant: family sharing is gone (T0.15)", () => {
    const routes = registeredRoutes().map(key);
    expect(routes.filter((route) => /family|grant|shar/i.test(route))).toEqual([]);
  });

  it("says why each route outside /profiles/ takes an ID from its path (issue #21)", () => {
    const unexplained = ROUTES.filter(
      (row) => row.kind !== "profile" && row.path.includes("/:") && !row.why,
    ).map(key);
    expect(unexplained).toEqual([]);
  });

  it("would catch a handler mounted on every method under a wildcard (issue #23)", () => {
    const app = createApp();
    app.all("/api/v1/reports/*", (c) => c.text("x"));
    app.use("/api/v1/answers/*", async (c) => c.text("a .use() that answers"));

    const keys = registeredRoutes(app).map(key);
    expect(keys).toContain("ALL /api/v1/reports/*");
    expect(keys).toContain("ALL /api/v1/answers/*");
  });

  it("knows each piece of middleware the app mounts, and only those", () => {
    const mounted = new Set(
      createApp()
        .routes.filter((route) => MIDDLEWARE.has(route.handler))
        .map((route) => MIDDLEWARE.get(route.handler)),
    );
    expect([...mounted].sort()).toEqual([...MIDDLEWARE.values()].sort());
  });

  it("would catch a profile route without a guard", () => {
    const unguarded = createApp().get("/api/v1/profiles/:profileId/unguarded", (c) => c.text("x"));
    const route = unguarded.routes.find((r) => r.path.endsWith("/unguarded"));

    expect(profileGuardOf(route?.handler)).toBeUndefined();
  });
});

async function seededPresetId(profileId: string): Promise<string> {
  const versionId = await CASES.goal_presets.seed(profileId);
  const row = await env.DB.prepare("SELECT preset_id FROM goal_presets WHERE id = ?")
    .bind(versionId)
    .first<{ preset_id: string }>();
  return row?.preset_id ?? "";
}

/**
 * A finished export of the owner's (T2.17), with its zip's row and object, so
 * that every export route reaches something real: the jobs case seeds an
 * import, which the export routes do not read.
 */
async function seededExportId(profileId: string): Promise<string> {
  const id = newId();
  const zipId = newId();
  const at = new Date().toISOString();
  const zip = new Uint8Array([0x50, 0x4b, 0x05, 0x06, ...new Array(18).fill(0)]);
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO assets (id, member_id, kind, content_type, bytes, sha256, status, version, created_at, updated_at)
       VALUES (?, ?, 'export', 'application/zip', ?, ?, 'stored', 1, ?, ?)`,
    ).bind(zipId, profileId, zip.length, "0".repeat(64), at, at),
    env.DB.prepare(
      `INSERT INTO jobs (id, member_id, kind, status, stage, input, work, result, attempts, finished_at, version, created_at, updated_at)
       VALUES (?, ?, 'export', 'done', 'finish', '{"photos":false}', ?, ?, 0, ?, 1, ?, ?)`,
    ).bind(
      id,
      profileId,
      JSON.stringify({
        cursor: null,
        steps: 13,
        data: { parts: [], zipId, bytes: zip.length, photos: 0 },
      }),
      JSON.stringify({ zipId, bytes: zip.length, photos: 0, files: 11 }),
      at,
      at,
      at,
    ),
  ]);
  await env.BLOBS.put(`assets/${profileId}/${zipId}`, zip);
  return id;
}

/**
 * A route's path with its parameters filled in. Under a profile, `:id` is a
 * row seeded in the owner's profile just now, so a caller who is let in
 * reaches a real row, and a 404 can only be a refusal; elsewhere it is an ID
 * that names nothing.
 */
async function fill(row: RouteRow, profileId: string): Promise<string> {
  let id = newId();
  if (row.kind === "profile" && row.path.includes(":id")) {
    // A profile or catalog table's case, never SYSTEM: neither type names a system table.
    const tableCase: TableCase | CatalogCase = CASES[row.table];
    id =
      "catalog" in tableCase ? await tableCase.seed() : await tableCase.seed(profileId, profileId);
  }
  // A catalog picture, stored, with its object (T3.5).
  const imageId = row.path.includes(":imageId") ? await insertCatalogImage() : "";
  // The install's map tiles file (T3.24): nobody's, at its one key, so a caller let in reaches bytes.
  if (row.path.endsWith("/map/tiles")) await env.BLOBS.put(MAP_TILES_KEY, new Uint8Array(256));
  // A favourite names a food the owner can see: one of their own.
  const foodId = row.path.includes(":foodId") ? await CASES.foods.seed(profileId) : "";
  // A starred meal likewise names one of the owner's own meals.
  const mealId = row.path.includes(":mealId") ? await CASES.meals.seed(profileId) : "";
  // A meal type's entry count names one of the owner's own meal types.
  const mealTypeId = row.path.includes(":mealTypeId") ? await CASES.meal_types.seed(profileId) : "";
  // A preset is named by its own ID, which its versions share: one of the owner's.
  const presetId = row.path.includes(":presetId") ? await seededPresetId(profileId) : "";
  const exportId = row.path.includes(":exportId") ? await seededExportId(profileId) : "";
  // A file waiting for review, with its track's copies (T3.17).
  const fileId = row.path.includes(":fileId")
    ? await insertFileReview(profileId, FIXTURE_DATE)
    : "";
  return (
    row.path
      .replace(":profileId", profileId)
      .replace(":token", "not-a-token")
      .replace(":id", id)
      .replace(":foodId", foodId)
      .replace(":mealId", mealId)
      .replace(":mealTypeId", mealTypeId)
      .replace(":presetId", presetId)
      .replace(":exportId", exportId)
      .replace(":fileId", fileId)
      .replace(":imageId", imageId)
      .replace(":date", FIXTURE_DATE)
      // A run program's first session (T3.18).
      .replace(":session", "1-1")
      // An exercise's reference: a catalog one, which is nobody's (T3.6, T3.7).
      .replace(":ref", `catalog:${id}`)
      .replace(":code", "5012345678900")
      .replace("/auth/*", "/auth/get-session")
  );
}

/** Calls a route as one of the cast, on localhost, with no valid body. */
async function call(row: RouteRow, actor: ActorName, cast: Cast): Promise<Response> {
  const vars: Record<string, string> =
    actor === "anonymous"
      ? {}
      : {
          AUTH_MODE: "dev",
          DEV_MEMBER_EMAIL: cast[actor].email,
          ...(cast[actor].actor.limit === "readOnly" ? { DEV_CREDENTIAL: "read-only" } : {}),
        };
  const hasBody = row.method === "POST" || row.method === "PATCH" || row.method === "PUT";
  const init: RequestInit = {
    method: row.method,
    headers: {
      "sec-fetch-site": "same-origin",
      "cf-connecting-ip": `198.51.100.${ACTORS.indexOf(actor) + 1}`,
      ...(hasBody ? { "content-type": "application/json" } : {}),
    },
    ...(hasBody ? { body: "{}" } : {}),
  };
  return await createApp().request(
    `http://localhost:8787${await fill(row, cast.ownerId)}`,
    init,
    { ...appBindings(env), ...vars },
    // Some routes finish work after answering, with waitUntil.
    createExecutionContext(),
  );
}

/** Neither a refusal nor a failure: the caller got as far as the handler or its validation. */
const REFUSALS = [401, 403, 404];

// The provider routes would reach the network, which tests do not have: they
// are handed a fetch that answers as a provider that is down, and no cache.
beforeAll(() => {
  setProviderDeps({
    fetch: (async () => new Response(null, { status: 503 })) as typeof fetch,
    cache: null,
  });
});
afterAll(() => setProviderDeps({}));

describe.each(ROUTES)("$method $path", (row) => {
  let cast: Cast;

  beforeAll(async () => {
    const tag = `${row.method}_${row.path}`.replace(/[^a-z0-9]+/gi, "-").toLowerCase();
    cast = await seedCast(tag);
  });

  it.each(ACTORS)("as %s", async (actor) => {
    const response = await call(row, actor, cast);
    const { status } = response;
    expect(status).toBeLessThan(500);
    // Nothing between the app and the Worker keeps an answer (T1.23, issue #65).
    // Asset content says "private, no-cache" itself: kept, and asked about before each use.
    expect(response.headers.get("cache-control")).toMatch(/^(no-store|private, no-cache)$/);

    if (row.kind === "public") {
      expect(status).not.toBe(401);
      return;
    }
    if (actor === "anonymous") {
      expect(status).toBe(401);
      return;
    }
    if (row.kind === "signedIn") {
      // Every member is let in; a read-only credential only to read, refused every write before the route runs.
      if (actor.startsWith("readOnly") && row.method !== "GET") expect(status).toBe(403);
      else expect(REFUSALS).not.toContain(status);
      return;
    }
    if (row.kind === "admin") {
      // The cast's owner owns the profile under test, not the install: to the
      // admin routes they are a member like the rest. The admin and the
      // install's owner are let in, and may still be told that a member or
      // invitation does not exist.
      if (actor === "admin" || actor === "installOwner") {
        expect([401, 403]).not.toContain(status);
      } else if (actor === "readOnlyAdmin" || actor === "readOnlyInstallOwner") {
        // Let in to read, and refused every write before the route runs (issue #20).
        if (row.method === "GET") expect([401, 403]).not.toContain(status);
        else expect(status).toBe(403);
      } else {
        expect(status).toBe(403);
      }
      return;
    }
    if (row.kind !== "profile") throw new Error(`Unknown kind of route: ${row.kind}`);

    const should = expected(actor, POLICY[row.table]);
    if (!should.opens) {
      expect(status).toBe(404);
    } else if (row.admin) {
      // The profile's owner is a plain member: the route refuses them after the guard (T3.5).
      expect(status).toBe(403);
    } else if (row.access === "read" ? should.read : should.write) {
      expect(REFUSALS).not.toContain(status);
    } else {
      expect(status).toBe(403);
    }
  });
});
