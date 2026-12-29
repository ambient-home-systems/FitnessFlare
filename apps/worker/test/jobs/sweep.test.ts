import {
  createExecutionContext,
  createScheduledController,
  waitOnExecutionContext,
} from "cloudflare:test";
import { env } from "cloudflare:workers";
import { newId } from "@fitnessflare/schema";
import { beforeAll, describe, expect, it } from "vitest";
import worker from "../../src";
import { appBindings, getJob, openProfile, type Scope } from "../../src/data";
import { runSweep, sweepMember } from "../../src/jobs/sweep";
import { type Cast, seedCast } from "../matrix/cast";

// The daily sweep (T2.3, Phase 2 plan §4.3). Each test seeds rows and
// objects for two members straight into the database and the bucket, with
// times set in the past, and passes the sweep its own `now`.

const database = appBindings(env).database;
const NOW = new Date("2026-12-10T10:00:00.000Z");
const hoursAgo = (hours: number) => new Date(NOW.getTime() - hours * 3_600_000).toISOString();

let cast: Cast;
let owner: Scope;
let other: Scope;

beforeAll(async () => {
  cast = await seedCast("sweep");
  owner = await openProfile(database, cast.owner.actor, "me");
  other = await openProfile(database, cast.otherMember.actor, "me");
});

const CONTENT = new TextEncoder().encode("a sweep's bytes");

/** An asset row, and its object if `object`, for a member, made at `at`. */
async function asset(
  memberId: string,
  options: { at: string; status?: "pending" | "stored"; kind?: string; object?: boolean },
): Promise<string> {
  const id = newId();
  await env.DB.prepare(
    `INSERT INTO assets (id, member_id, kind, content_type, bytes, sha256, status, version, created_at, updated_at)
     VALUES (?, ?, ?, NULL, ?, ?, ?, 1, ?, ?)`,
  )
    .bind(
      id,
      memberId,
      options.kind ?? "photo",
      CONTENT.length,
      "0".repeat(64),
      options.status ?? "pending",
      options.at,
      options.at,
    )
    .run();
  if (options.object) await env.BLOBS.put(`assets/${memberId}/${id}`, CONTENT);
  return id;
}

/** An object under a member's prefix with no row. */
async function strayObject(memberId: string): Promise<string> {
  const id = newId();
  await env.BLOBS.put(`assets/${memberId}/${id}`, CONTENT);
  return id;
}

async function job(memberId: string, status: string, updatedAt: string): Promise<string> {
  const id = newId();
  await env.DB.prepare(
    `INSERT INTO jobs (id, member_id, kind, status, stage, input, work, attempts, version, created_at, updated_at)
     VALUES (?, ?, 'export', ?, 'write', 'null', '{"cursor":null,"steps":0,"data":null}', 1, 1, ?, ?)`,
  )
    .bind(id, memberId, status, updatedAt, updatedAt)
    .run();
  return id;
}

/**
 * An activity file's job (T3.17) holding a file as sent and, once read, the
 * track's two copies, each an asset made at `filesAt`.
 */
async function activityJob(
  memberId: string,
  status: string,
  updatedAt: string,
  filesAt: string,
): Promise<{ job: string; files: string[] }> {
  const at = { at: filesAt, status: "stored" as const, object: true };
  const file = await asset(memberId, { ...at, kind: "activity_file" });
  const track = await asset(memberId, { ...at, kind: "track" });
  const display = await asset(memberId, { ...at, kind: "track_display" });
  const id = newId();
  const input = { assetId: file, fileName: "run.fit", sha256: "0".repeat(64) };
  const work = {
    cursor: null,
    steps: 1,
    data: { worked: { trackAssetId: track, displayAssetId: display } },
  };
  await env.DB.prepare(
    `INSERT INTO jobs (id, member_id, kind, status, stage, input, work, attempts, version, created_at, updated_at)
     VALUES (?, ?, 'import_activity', ?, 'read', ?, ?, 1, 1, ?, ?)`,
  )
    .bind(id, memberId, status, JSON.stringify(input), JSON.stringify(work), updatedAt, updatedAt)
    .run();
  return { job: id, files: [file, track, display] };
}

/** An activity of a member's holding a track. */
async function activityHolding(memberId: string, trackAssetId: string): Promise<void> {
  const at = hoursAgo(24 * 30);
  await env.DB.prepare(
    `INSERT INTO activities (id, member_id, local_date, started_at, ended_at, sport, source, track_asset_id,
       moving_s, elapsed_s, energy_source, created_at, updated_at)
     VALUES (?, ?, '2026-11-10', ?, ?, 'run', 'file', ?, 600, 600, 'estimate', ?, ?)`,
  )
    .bind(newId(), memberId, at, at, trackAssetId, at, at)
    .run();
}

const row = (id: string) => env.DB.prepare("SELECT id FROM assets WHERE id = ?").bind(id).first();
const object = async (memberId: string, id: string) =>
  (await env.BLOBS.head(`assets/${memberId}/${id}`)) !== null;

/** What the sweep should leave and take for one member. */
async function seedFor(memberId: string) {
  return {
    stalePending: await asset(memberId, { at: hoursAgo(25), object: true }),
    freshPending: await asset(memberId, { at: hoursAgo(2) }),
    // A track an activity holds (T3.17).
    stored: await asset(memberId, {
      at: hoursAgo(24 * 30),
      status: "stored",
      kind: "track",
      object: true,
    }),
    // A photo sent and never placed in a pose (T2.7).
    unplacedPhoto: await asset(memberId, { at: hoursAgo(25), status: "stored", object: true }),
    oldExport: await asset(memberId, {
      at: hoursAgo(24 * 8),
      status: "stored",
      kind: "export",
      object: true,
    }),
    newExport: await asset(memberId, {
      at: hoursAgo(24 * 6),
      status: "stored",
      kind: "export",
      object: true,
    }),
    stray: await strayObject(memberId),
    stuckJob: await job(memberId, "running", hoursAgo(2)),
    busyJob: await job(memberId, "running", hoursAgo(0.5)),
    waitingJob: await job(memberId, "review", hoursAgo(48)),
    staleReview: await job(memberId, "review", hoursAgo(24 * 8)),
    // Activity files (T3.28): a review left eight days, one left two, a file
    // that failed two days ago and one that failed eight, a track no
    // activity or job holds, and a file sent an hour ago and not yet read.
    expiredReview: await activityJob(memberId, "review", hoursAgo(24 * 8), hoursAgo(24 * 8)),
    waitingReview: await activityJob(memberId, "review", hoursAgo(48), hoursAgo(72)),
    failedLately: await activityJob(memberId, "failed", hoursAgo(48), hoursAgo(24 * 5)),
    failedLongAgo: await activityJob(memberId, "failed", hoursAgo(24 * 8), hoursAgo(24 * 10)),
    looseTrack: await asset(memberId, {
      at: hoursAgo(48),
      status: "stored",
      kind: "track",
      object: true,
    }),
    justSent: await asset(memberId, {
      at: hoursAgo(1),
      status: "stored",
      kind: "activity_file",
      object: true,
    }),
  };
}

/** Each of the files given, row and object, gone or there. */
async function expectFiles(memberId: string, ids: string[], there: boolean) {
  for (const id of ids) {
    expect((await row(id)) !== null).toBe(there);
    expect(await object(memberId, id)).toBe(there);
  }
}

type Seeded = Awaited<ReturnType<typeof seedFor>>;

async function expectSwept(memberId: string, scope: Scope, seeded: Seeded) {
  expect(await row(seeded.stalePending)).toBeNull();
  expect(await object(memberId, seeded.stalePending)).toBe(false);
  expect(await row(seeded.oldExport)).toBeNull();
  expect(await object(memberId, seeded.oldExport)).toBe(false);
  expect(await row(seeded.unplacedPhoto)).toBeNull();
  expect(await object(memberId, seeded.unplacedPhoto)).toBe(false);
  expect(await object(memberId, seeded.stray)).toBe(false);
  expect(await getJob(scope, seeded.stuckJob)).toMatchObject({
    status: "failed",
    error: { code: "stuck" },
  });
  expect(await getJob(scope, seeded.staleReview)).toMatchObject({ status: "cancelled" });
  expect(await getJob(scope, seeded.expiredReview.job)).toMatchObject({
    status: "cancelled",
    error: { code: "review_expired" },
  });
  await expectFiles(memberId, seeded.expiredReview.files, false);
  await expectFiles(memberId, seeded.failedLongAgo.files, false);
  await expectFiles(memberId, [seeded.looseTrack], false);
  await expectKept(memberId, scope, seeded);
}

async function expectUntouched(memberId: string, scope: Scope, seeded: Seeded) {
  expect(await row(seeded.stalePending)).not.toBeNull();
  expect(await object(memberId, seeded.stalePending)).toBe(true);
  expect(await row(seeded.unplacedPhoto)).not.toBeNull();
  expect(await row(seeded.oldExport)).not.toBeNull();
  expect(await object(memberId, seeded.stray)).toBe(true);
  expect(await getJob(scope, seeded.stuckJob)).toMatchObject({ status: "running" });
  expect(await getJob(scope, seeded.staleReview)).toMatchObject({ status: "review" });
  expect(await getJob(scope, seeded.expiredReview.job)).toMatchObject({ status: "review" });
  await expectFiles(memberId, seeded.expiredReview.files, true);
  await expectFiles(memberId, seeded.failedLongAgo.files, true);
  await expectFiles(memberId, [seeded.looseTrack], true);
  await expectKept(memberId, scope, seeded);
}

async function expectKept(memberId: string, scope: Scope, seeded: Seeded) {
  expect(await row(seeded.freshPending)).not.toBeNull();
  expect(await row(seeded.stored)).not.toBeNull();
  expect(await object(memberId, seeded.stored)).toBe(true);
  expect(await row(seeded.newExport)).not.toBeNull();
  expect(await object(memberId, seeded.newExport)).toBe(true);
  expect(await getJob(scope, seeded.busyJob)).toMatchObject({ status: "running" });
  expect(await getJob(scope, seeded.waitingJob)).toMatchObject({ status: "review" });
  expect(await getJob(scope, seeded.waitingReview.job)).toMatchObject({ status: "review" });
  await expectFiles(memberId, seeded.waitingReview.files, true);
  await expectFiles(memberId, seeded.failedLately.files, true);
  await expectFiles(memberId, [seeded.justSent], true);
}

describe("the daily sweep (T2.3)", () => {
  it("touches one member only inside that member's own scope", async () => {
    const mine = await seedFor(cast.owner.id);
    const theirs = await seedFor(cast.otherMember.id);
    await activityHolding(cast.owner.id, mine.stored);
    await activityHolding(cast.otherMember.id, theirs.stored);

    const swept = await sweepMember(owner, NOW);

    expect(swept).toEqual({
      stalePending: 1,
      temporary: 1,
      strayObjects: 1,
      stuckJobs: 1,
      staleReviews: 2,
      unplacedPhotos: 1,
      activityFiles: 7,
      staleAlerts: 0,
    });
    await expectSwept(cast.owner.id, owner, mine);
    // Nothing of the other member's moved: the owner's scope cannot reach it.
    await expectUntouched(cast.otherMember.id, other, theirs);

    await sweepMember(other, NOW);
    await expectSwept(cast.otherMember.id, other, theirs);
  });

  it("sweeps each of two members, each in their own scope, with the old idempotency keys", async () => {
    const mine = await seedFor(cast.owner.id);
    const theirs = await seedFor(cast.otherMember.id);
    await activityHolding(cast.owner.id, mine.stored);
    await activityHolding(cast.otherMember.id, theirs.stored);
    await env.DB.batch(
      [
        ["old", hoursAgo(25)],
        ["new", hoursAgo(1)],
      ].map(([key, at]) =>
        env.DB.prepare(
          `INSERT INTO idempotency_keys (member_id, key, route, status, body, created_at) VALUES (?, ?, 'POST /x', 200, '{}', ?)`,
        ).bind(cast.owner.id, `sweep-${key}`, at),
      ),
    );

    await runSweep(database, NOW);

    await expectSwept(cast.owner.id, owner, mine);
    await expectSwept(cast.otherMember.id, other, theirs);
    const keys = await env.DB.prepare(
      "SELECT key FROM idempotency_keys WHERE member_id = ? ORDER BY key",
    )
      .bind(cast.owner.id)
      .all<{ key: string }>();
    expect(keys.results.map((r) => r.key)).toEqual(["sweep-new"]);
  });

  it("removes the objects of a member who no longer exists, and nobody else's", async () => {
    const gone = newId();
    const left = await strayObject(gone);
    const kept = await asset(cast.owner.id, {
      at: hoursAgo(1),
      status: "stored",
      object: true,
    });

    await runSweep(database, NOW);

    expect(await object(gone, left)).toBe(false);
    expect(await object(cast.owner.id, kept)).toBe(true);
  });

  it("removes the catalog's pictures that no row names, and keeps those one does (T3.28)", async () => {
    const at = hoursAgo(24);
    const exercise = newId();
    const named = newId();
    const stray = newId();
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO catalog_exercises (id, source, source_id, name, category, equipment, records, license, seen_at, created_at, updated_at)
         VALUES (?, 'wger', ?, 'Invented press', 'strength', 'barbell', 'weight_reps', 'CC0-1.0', ?, ?, ?)`,
      ).bind(exercise, exercise, at, at, at),
      env.DB.prepare(
        `INSERT INTO catalog_exercise_images (id, exercise_id, source, source_id, license, source_url, seen_at, created_at, updated_at)
         VALUES (?, ?, 'wger', ?, 'CC0-1.0', 'https://example.com/a.png', ?, ?, ?)`,
      ).bind(named, exercise, named, at, at, at),
    ]);
    await env.BLOBS.put(`catalog_exercise_images/${named}`, CONTENT);
    await env.BLOBS.put(`catalog_exercise_images/${stray}`, CONTENT);

    await runSweep(database, NOW);

    expect(await env.BLOBS.head(`catalog_exercise_images/${named}`)).not.toBeNull();
    expect(await env.BLOBS.head(`catalog_exercise_images/${stray}`)).toBeNull();
  });

  it("leaves a disabled member's profile alone: it is not opened", async () => {
    const disabled = await seedCast("sweep_disabled");
    await env.DB.prepare("UPDATE members SET status = 'disabled' WHERE id = ?")
      .bind(disabled.owner.id)
      .run();
    const stray = await strayObject(disabled.owner.id);

    await runSweep(database, NOW);

    expect(await object(disabled.owner.id, stray)).toBe(true);
  });

  it("is what the Worker's scheduled handler runs", async () => {
    const stray = await strayObject(cast.owner.id);
    const controller = createScheduledController({
      scheduledTime: NOW,
      cron: "0 10 * * *",
    });
    const ctx = createExecutionContext();
    await worker.scheduled(controller, env, ctx);
    await waitOnExecutionContext(ctx);
    expect(await object(cast.owner.id, stray)).toBe(false);
  });
});
