import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import {
  Activity,
  ActivityFile,
  type ActivityReview,
  addDays,
  LIMITS,
  newId,
  type RawPoint,
  Shoe,
  trackFromJson,
} from "@fitnessflare/schema";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../src/app";
import { appBindings } from "../../src/data";
import { HANDLERS } from "../../src/jobs/handlers";
import { type JobMessage, type RunnerTools, runJob } from "../../src/jobs/runner";
import { type Cast, type MemberActorName, seedCast } from "../matrix/cast";
import { fitOf, gpxOf, inventedRun, sha256Of } from "./fixtures";

// Activities on the server (T3.17), against the Phase 3 plan's acceptance
// checks (§14): a FIT and a GPX of the same invented run give the same
// summary; a file sent twice is one activity; a file at the cap is read; a
// file of rubbish fails with a reason; a stage delivered twice writes once.
// Another member's 404s are in test/matrix/cross.test.ts; the matrix case of
// the shoes' `scope.query()` is here. The queue is the test's own: each
// message it is sent is run here by the real runner and handlers.

const database = appBindings(env).database;
const TODAY = new Date().toISOString().slice(0, 10);

let cast: Cast;
const queue: JobMessage[] = [];
const tools: RunnerTools = {
  database,
  fetch,
  send: async (message) => {
    queue.push(message);
  },
};

beforeAll(async () => {
  cast = await seedCast("activities");
});

/** A request to the API as a member, with this test's queue as the jobs binding. */
async function as(
  who: MemberActorName,
  method: string,
  path: string,
  body?: unknown,
  raw?: Uint8Array,
): Promise<Response> {
  const headers: Record<string, string> = { "sec-fetch-site": "same-origin" };
  let sent: BodyInit | undefined;
  if (raw) {
    headers["content-length"] = String(raw.byteLength);
    sent = raw;
  } else if (body !== undefined) {
    headers["content-type"] = "application/json";
    sent = JSON.stringify(body);
  }
  const ctx = createExecutionContext();
  const answer = await createApp().request(
    `http://localhost:8787/api/v1/profiles/me${path}`,
    { method, headers, ...(sent === undefined ? {} : { body: sent }) },
    {
      ...appBindings(env),
      JOBS: tools as unknown as Queue,
      AUTH_MODE: "dev",
      DEV_MEMBER_EMAIL: cast[who].email,
    },
    ctx,
  );
  await waitOnExecutionContext(ctx);
  return answer;
}

async function ok(response: Response | Promise<Response>, status = 200) {
  const answer = await response;
  expect(answer.status, await answer.clone().text()).toBe(status);
  return answer;
}

async function drain(options: { together?: boolean } = {}): Promise<void> {
  for (let message = queue.shift(); message; message = queue.shift()) {
    if (options.together) {
      // Two deliveries of one message at once: only the first to finish writes.
      const outcomes = await Promise.all([
        runJob(message, HANDLERS, tools),
        runJob(message, HANDLERS, tools),
      ]);
      expect(outcomes).toEqual([{ ack: true }, { ack: true }]);
    } else {
      expect(await runJob(message, HANDLERS, tools)).toEqual({ ack: true });
    }
  }
}

/** Uploads a file as an asset of kind `activity_file`, and gives its ID. */
async function upload(who: MemberActorName, content: string | Uint8Array): Promise<string> {
  const bytes = typeof content === "string" ? new TextEncoder().encode(content) : content;
  const id = newId();
  await ok(
    as(who, "POST", "/assets", {
      id,
      kind: "activity_file",
      bytes: bytes.byteLength,
      sha256: await sha256Of(bytes),
    }),
    201,
  );
  await ok(as(who, "PUT", `/assets/${id}/content`, undefined, bytes));
  return id;
}

async function file(who: MemberActorName, id: string): Promise<ActivityFile> {
  return ActivityFile.parse(
    ((await (await ok(as(who, "GET", `/activity-files/${id}`))).json()) as { file: unknown }).file,
  );
}

/** Sends a file and reads it, as the phone and the queue would: the file as it then stands. */
async function read(
  who: MemberActorName,
  content: string | Uint8Array,
  options: { together?: boolean } = {},
): Promise<ActivityFile> {
  const assetId = await upload(who, content);
  const id = newId();
  await ok(as(who, "POST", "/activity-files", { id, assetId, fileName: "run" }), 201);
  await drain(options);
  return await file(who, id);
}

function reviewOf(f: ActivityFile): ActivityReview {
  expect(f.status, JSON.stringify(f)).toBe("review");
  return f.review as ActivityReview;
}

async function save(
  who: MemberActorName,
  f: ActivityFile,
  changes: object = {},
): Promise<Activity> {
  const review = reviewOf(f);
  const answer = await ok(
    as(who, "POST", `/activity-files/${f.id}/save`, {
      sport: review.sport,
      localDate: review.localDate,
      startedAt: review.startedAt,
      name: review.name,
      shoeId: review.shoeId,
      note: null,
      ...changes,
    }),
    201,
  );
  return Activity.parse(((await answer.json()) as { activity: unknown }).activity);
}

async function count(sql: string, ...bind: unknown[]): Promise<number> {
  const row = await env.DB.prepare(sql)
    .bind(...bind)
    .first<{ n: number }>();
  return row?.n ?? 0;
}

/** A run that started on a day of its own, a few days ago, so no two files are the same. */
let runs = 0;
function freshRun(seconds = 600): RawPoint[] {
  runs += 1;
  const start = new Date(Date.parse(`${addDays(TODAY, -3)}T06:00:00.000Z`) + runs * 7_200_000);
  return inventedRun(seconds, start.toISOString());
}

describe("a file read (plan §9.2)", () => {
  it("gives the same summary from a FIT and a GPX of the same invented run", async () => {
    const points = freshRun();
    const fromGpx = reviewOf(await read("owner", gpxOf(points)));
    const fromFit = reviewOf(await read("owner", fitOf(points)));
    const summary = (r: ActivityReview) => ({
      startedAt: r.startedAt,
      endedAt: r.endedAt,
      localDate: r.localDate,
      sport: r.sport,
      distanceM: r.distanceM,
      movingS: r.movingS,
      elapsedS: r.elapsedS,
      ascentM: r.ascentM,
      descentM: r.descentM,
      avgHr: r.avgHr,
      maxHr: r.maxHr,
      hasPlaces: r.hasPlaces,
    });
    expect(summary(fromFit)).toEqual(summary(fromGpx));
    // 600 seconds at 3 m a second, near enough as the places are kept; 30 m of climb.
    expect(fromGpx.distanceM).toBeGreaterThan(1790);
    expect(fromGpx.distanceM).toBeLessThan(1810);
    expect(fromGpx).toMatchObject({
      movingS: 600,
      elapsedS: 600,
      ascentM: 30,
      maxHr: 180,
      sport: "run",
    });
  });

  it("takes a FIT file's own summary as it is, and the laps the device marked", async () => {
    const points = freshRun();
    const f = await read(
      "owner",
      fitOf(points, {
        session: { timerS: 590, elapsedS: 600, distanceM: 1795, kcal: 140 },
        laps: [0, 300],
      }),
    );
    const review = reviewOf(f);
    expect(review).toMatchObject({
      movingS: 590,
      elapsedS: 600,
      distanceM: 1795,
      deviceKcal: 140,
      laps: 2,
    });
    const activity = await save("owner", f);
    expect(activity.laps).toHaveLength(2);
    expect(activity.energy).toEqual({ kcal: 140, source: "device" });
    expect(activity.source).toBe("file");
  });

  it("stores the track and its display copy compressed, and serves them to the member", async () => {
    const points = freshRun(3_000);
    const activity = await save("owner", await read("owner", gpxOf(points)));
    for (const copy of ["display", "full"]) {
      const answer = await ok(as("owner", "GET", `/activities/${activity.id}/track?copy=${copy}`));
      expect(answer.headers.get("content-encoding")).toBe("gzip");
      expect(answer.headers.get("cache-control")).toBe("private, no-cache");
      const bytes = new Uint8Array(await answer.arrayBuffer());
      const text = await new Response(
        new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip")),
      ).text();
      const track = trackFromJson(text);
      expect(track.t.length).toBe(copy === "display" ? LIMITS.displayPoints : 3_001);
    }
  });

  it("is one activity when the same file is sent twice, and lets the second copy go", async () => {
    const bytes = new TextEncoder().encode(gpxOf(freshRun()));
    const first = await read("owner", bytes);
    // While the first waits for review, the same file answers that review.
    const again = await upload("owner", bytes);
    const waiting = await as("owner", "POST", "/activity-files", {
      id: newId(),
      assetId: again,
      fileName: "again",
    });
    expect(waiting.status).toBe(409);
    expect(await waiting.json()).toMatchObject({
      error: { code: "same_file" },
      activityId: null,
      fileId: first.id,
    });
    expect(await count("SELECT count(*) AS n FROM assets WHERE id = ?", again)).toBe(0);

    const activity = await save("owner", first);
    const third = await upload("owner", bytes);
    const saved = await as("owner", "POST", "/activity-files", {
      id: newId(),
      assetId: third,
      fileName: "third",
    });
    expect(saved.status).toBe(409);
    expect(await saved.json()).toMatchObject({ activityId: activity.id, fileId: null });
    expect(
      await count(
        "SELECT count(*) AS n FROM activities WHERE file_sha256 = ?",
        await sha256Of(bytes),
      ),
    ).toBe(1);

    // Saving the review again answers it as saved, and writes nothing more.
    const twice = await ok(
      as("owner", "POST", `/activity-files/${first.id}/save`, {
        sport: "run",
        localDate: activity.localDate,
        startedAt: activity.startedAt,
        name: null,
        shoeId: null,
        note: null,
      }),
    );
    expect(ActivityFile.parse(((await twice.json()) as { file: unknown }).file)).toMatchObject({
      status: "saved",
      activityId: activity.id,
    });
  });

  it("reads a file at the cap", async () => {
    // A record a second is 16 bytes here: as many as the cap holds, ending a day ago.
    const records = Math.floor((LIMITS.activityFileBytes - 400) / 16);
    const end = Date.parse(`${addDays(TODAY, -1)}T00:00:00.000Z`);
    const points = inventedRun(records - 1, new Date(end - (records - 1) * 1000).toISOString());
    const bytes = fitOf(points);
    expect(bytes.byteLength).toBeLessThanOrEqual(LIMITS.activityFileBytes);
    expect(bytes.byteLength).toBeGreaterThan(LIMITS.activityFileBytes - 1_000);
    const review = reviewOf(await read("owner", bytes));
    expect(review.thinnedFrom).toBe(records);
    expect(review.elapsedS).toBe(records - 1);

    // A byte more is refused before it is sent.
    const over = await as("owner", "POST", "/assets", {
      id: newId(),
      kind: "activity_file",
      bytes: LIMITS.activityFileBytes + 1,
      sha256: "0".repeat(64),
    });
    expect(over.status).toBe(400);
  }, 120_000);

  it("fails a file of rubbish, or of the wrong kind, with its reason", async () => {
    const early = freshRun(60);
    const year = new Date(early[0]?.t ?? 0).toISOString().slice(0, 4);
    const cases: [string | Uint8Array, string][] = [
      [Uint8Array.from({ length: 2_000 }, (_, i) => (i * 7919) % 256), "damaged"],
      ["This is not an activity.", "damaged"],
      [fitOf(freshRun(), { fileType: 6 }), "not_recorded"],
      [
        '<?xml version="1.0"?><gpx version="1.1" creator="test" xmlns="http://www.topografix.com/GPX/1/1"><rte><rtept lat="51" lon="0"/><rtept lat="51.1" lon="0"/></rte></gpx>',
        "route_only",
      ],
      // A device whose clock was decades ahead.
      [gpxOf(early).replaceAll(`<time>${year}-`, "<time>2099-"), "in_future"],
    ];
    for (const [content, reason] of cases) {
      const f = await read("owner", content);
      expect(f, reason).toMatchObject({ status: "failed", failure: reason, review: null });
      // "Try again" is for the server's failures, not the file's.
      expect((await as("owner", "POST", `/activity-files/${f.id}/retry`)).status).toBe(409);
      // "Remove" lets the file go.
      const assetId = (
        await env.DB.prepare("SELECT input FROM jobs WHERE id = ?")
          .bind(f.id)
          .first<{ input: string }>()
      )?.input;
      await ok(as("owner", "POST", `/activity-files/${f.id}/remove`));
      expect(
        await count(
          "SELECT count(*) AS n FROM assets WHERE id = ?",
          JSON.parse(assetId ?? "{}").assetId,
        ),
      ).toBe(0);
    }
  });

  it("writes once when its stage is delivered twice at once", async () => {
    const before = await count(
      "SELECT count(*) AS n FROM assets WHERE member_id = ? AND kind IN ('track', 'track_display')",
      cast.owner.id,
    );
    const f = await read("owner", gpxOf(freshRun()), { together: true });
    expect(f.status).toBe("review");
    const after = await count(
      "SELECT count(*) AS n FROM assets WHERE member_id = ? AND kind IN ('track', 'track_display')",
      cast.owner.id,
    );
    expect(after - before).toBe(2);
  });

  it("removes a file waiting for review with its track, writing nothing", async () => {
    const f = await read("owner", gpxOf(freshRun()));
    const job = await env.DB.prepare("SELECT input, work FROM jobs WHERE id = ?")
      .bind(f.id)
      .first<{ input: string; work: string }>();
    const worked = JSON.parse(job?.work ?? "{}").data.worked;
    const ids = [
      JSON.parse(job?.input ?? "{}").assetId,
      worked.trackAssetId,
      worked.displayAssetId,
    ];
    const removed = ActivityFile.parse(
      (
        (await (await ok(as("owner", "POST", `/activity-files/${f.id}/remove`))).json()) as {
          file: unknown;
        }
      ).file,
    );
    expect(removed.status).toBe("cancelled");
    for (const id of ids) {
      expect(await count("SELECT count(*) AS n FROM assets WHERE id = ?", id)).toBe(0);
      expect(await env.BLOBS.head(`assets/${cast.owner.id}/${id}`)).toBeNull();
    }
    expect(
      await count("SELECT count(*) AS n FROM activities WHERE id = ?", worked.activityId),
    ).toBe(0);
  });

  it("works zones out when the member has them, and again with today's", async () => {
    // A birth date makes zones from the age's estimate: 40 gives a maximum of 180.
    const birth = `${Number(TODAY.slice(0, 4)) - 40}-01-01`;
    await env.DB.prepare(
      `INSERT INTO profiles (id, member_id, effective_from, birth_date, sex, height_cm, goal_weight_kg, version, created_at, updated_at)
       VALUES (?, ?, '2000-01-01', ?, NULL, NULL, NULL, 1, ?, ?)`,
    )
      .bind(newId(), cast.otherMember.id, birth, new Date().toISOString(), new Date().toISOString())
      .run();
    const activity = await save("otherMember", await read("otherMember", gpxOf(freshRun())));
    const zones = activity.zoneSeconds;
    expect(zones?.bounds).toEqual([90, 108, 126, 144, 162]);
    // 600 seconds with a heart rate from 120 to 180: nothing below zone 3.
    expect(zones?.below).toBe(0);
    expect(zones?.zones.reduce((a, b) => a + b, 0)).toBe(600);

    await env.DB.prepare("UPDATE activities SET zone_seconds = NULL WHERE id = ?")
      .bind(activity.id)
      .run();
    await ok(as("otherMember", "POST", `/activities/${activity.id}/zones`, { id: newId() }), 202);
    await drain();
    const again = Activity.parse(
      (
        (await (await ok(as("otherMember", "GET", `/activities/${activity.id}`))).json()) as {
          activity: unknown;
        }
      ).activity,
    );
    expect(again.zoneSeconds).toEqual(zones);
  });
});

describe("a typed activity (feature spec §65)", () => {
  it("is made, estimated from the member's weight, and edited", async () => {
    await ok(
      as("admin", "POST", "/weight-entries", {
        id: newId(),
        localDate: addDays(TODAY, -5),
        weightKg: 70,
      }),
      201,
    );
    const id = newId();
    const made = Activity.parse(
      (
        (await (
          await ok(
            as("admin", "POST", "/activities", {
              id,
              sport: "walk",
              localDate: addDays(TODAY, -1),
              startedAt: `${addDays(TODAY, -1)}T12:00:00.000Z`,
              movingS: 3600,
              distanceM: null,
              name: null,
              avgHr: null,
              ascentM: null,
              energyKcal: null,
              shoeId: null,
              note: null,
            }),
            201,
          )
        ).json()) as { activity: unknown }
      ).activity,
    );
    expect(made).toMatchObject({
      source: "typed",
      movingS: 3600,
      elapsedS: 3600,
      hasTrack: false,
      splits: null,
    });
    expect(made.endedAt).toBe(`${addDays(TODAY, -1)}T13:00:00.000Z`);
    // An hour's walk at 70 kg: (3.8 less 1) times 70, the 2024 Compendium's walk, worked out when read.
    expect(made.energy?.source).toBe("estimate");
    expect(made.energy?.kcal).toBeCloseTo(196, 6);

    const changed = await ok(
      as("admin", "PUT", `/activities/${id}`, {
        version: 1,
        sport: "run",
        localDate: made.localDate,
        startedAt: made.startedAt,
        name: "Lunch run",
        shoeId: null,
        note: null,
        energyKcal: 400,
        movingS: 1800,
        distanceM: 5000,
      }),
    );
    expect(
      Activity.parse(((await changed.json()) as { activity: unknown }).activity),
    ).toMatchObject({
      sport: "run",
      movingS: 1800,
      distanceM: 5000,
      energy: { kcal: 400, source: "typed" },
    });
  });

  it("refuses a day ahead, a start in the future, a pair not the member's, and a file's numbers", async () => {
    const body = (changes: object) => ({
      id: newId(),
      sport: "run",
      localDate: TODAY,
      startedAt: `${TODAY}T00:00:00.000Z`,
      movingS: 600,
      distanceM: 2000,
      name: null,
      avgHr: null,
      ascentM: null,
      energyKcal: null,
      shoeId: null,
      note: null,
      ...changes,
    });
    const refused = async (changes: object, code: string) => {
      const answer = await as("admin", "POST", "/activities", body(changes));
      expect(answer.status).toBe(422);
      expect(await answer.json()).toMatchObject({ error: { code } });
    };
    await refused({ localDate: addDays(TODAY, 3) }, "day_ahead");
    await refused({ startedAt: new Date(Date.now() + 3_600_000).toISOString() }, "in_future");
    await refused({ shoeId: newId() }, "no_shoe");
    // Shoes on a ride are refused by the request's shape.
    expect(
      (await as("admin", "POST", "/activities", body({ sport: "ride", shoeId: newId() }))).status,
    ).toBe(400);

    const fromFile = await save("admin", await read("admin", gpxOf(freshRun())));
    const answer = await as("admin", "PUT", `/activities/${fromFile.id}`, {
      version: fromFile.version,
      sport: "run",
      localDate: fromFile.localDate,
      startedAt: fromFile.startedAt,
      name: null,
      shoeId: null,
      note: null,
      energyKcal: null,
      movingS: 60,
    });
    expect(answer.status).toBe(422);
    expect(await answer.json()).toMatchObject({ error: { code: "from_file" } });
  });
});

describe("shoes (feature spec §68)", () => {
  const pair = (changes: object = {}) => ({
    id: newId(),
    name: "Blue pair",
    startedOn: addDays(TODAY, -60),
    retiredOn: null,
    startDistanceM: 10_000,
    targetDistanceM: 800_000,
    usual: null,
    ...changes,
  });

  it("count their activities' distance, move the usual pair, and leave activities when deleted", async () => {
    const first = Shoe.parse(
      (
        (await (await ok(as("admin", "POST", "/shoes", pair({ usual: "run" })), 201)).json()) as {
          shoe: unknown;
        }
      ).shoe,
    );
    const second = await ok(
      as("admin", "POST", "/shoes", pair({ name: "Red pair", usual: "run" })),
      201,
    );
    const body = (await second.json()) as { shoe: Shoe; movedFrom: string | null };
    expect(body.movedFrom).toBe(first.id);
    const listed = ((await (await ok(as("admin", "GET", "/shoes"))).json()) as { shoes: Shoe[] })
      .shoes;
    expect(listed.find((s) => s.id === first.id)?.usual).toBeNull();

    // A file of a run is offered the usual pair.
    const f = await read("admin", gpxOf(freshRun()));
    expect(reviewOf(f).shoeId).toBe(body.shoe.id);
    const run = await save("admin", f);
    const counted = Shoe.parse(
      ((await (await ok(as("admin", "GET", `/shoes/${body.shoe.id}`))).json()) as { shoe: unknown })
        .shoe,
    );
    expect(counted.activities).toBe(1);
    expect(counted.distanceM).toBeCloseTo(10_000 + (run.distanceM ?? 0), 6);
    const page = (await (
      await ok(as("admin", "GET", `/shoes/${body.shoe.id}/activities`))
    ).json()) as { activities: { id: string }[] };
    expect(page.activities.map((a) => a.id)).toEqual([run.id]);

    await ok(as("admin", "DELETE", `/shoes/${body.shoe.id}`), 204);
    const kept = Activity.parse(
      (
        (await (await ok(as("admin", "GET", `/activities/${run.id}`))).json()) as {
          activity: unknown;
        }
      ).activity,
    );
    expect(kept.shoeId).toBeNull();
  });

  it("counts only the member's own activities: the matrix case of the shoes' scope.query()", async () => {
    const mine = Shoe.parse(
      ((await (await ok(as("owner", "POST", "/shoes", pair()), 201)).json()) as { shoe: unknown })
        .shoe,
    );
    // An activity of another member naming the owner's pair, as no route
    // could write it: the sum must not see it.
    const now = new Date().toISOString();
    await env.DB.prepare(
      `INSERT INTO activities (id, member_id, local_date, started_at, ended_at, sport, source, distance_m, moving_s,
         elapsed_s, energy_source, laps, shoe_id, version, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'run', 'typed', 5000, 1500, 1500, 'estimate', '[]', ?, 1, ?, ?)`,
    )
      .bind(newId(), cast.otherMember.id, TODAY, now, now, mine.id, now, now)
      .run();
    const read = Shoe.parse(
      ((await (await ok(as("owner", "GET", `/shoes/${mine.id}`))).json()) as { shoe: unknown })
        .shoe,
    );
    expect(read).toMatchObject({ distanceM: 10_000, activities: 0, lastUsed: null });
    const listed = ((await (await ok(as("owner", "GET", "/shoes"))).json()) as { shoes: Shoe[] })
      .shoes;
    expect(listed.find((s) => s.id === mine.id)?.distanceM).toBe(10_000);
    // Nor are the other member's own pairs given the owner's activities.
    expect(
      (
        (await (await ok(as("otherMember", "GET", "/shoes"))).json()) as { shoes: Shoe[] }
      ).shoes.map((s) => s.id),
    ).not.toContain(mine.id);
  });

  it("refuses a retired pair as anyone's usual one, and more than fifty", async () => {
    expect(
      (await as("owner", "POST", "/shoes", pair({ retiredOn: TODAY, usual: "walk" }))).status,
    ).toBe(400);
    const have = (
      (await (await ok(as("otherMember", "GET", "/shoes"))).json()) as { shoes: Shoe[] }
    ).shoes.length;
    for (let i = have; i < LIMITS.shoes; i += 1)
      await ok(as("otherMember", "POST", "/shoes", pair()), 201);
    const over = await as("otherMember", "POST", "/shoes", pair());
    expect(over.status).toBe(422);
  });
});
