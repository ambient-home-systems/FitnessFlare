import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import {
  addDays,
  distanceAtElapsed,
  FitnessTest,
  LatestTestsResponse,
  newId,
  ProgramEnrolment,
  type Settings,
  TWELVE_MINUTES_S,
  trainingSettingsOf,
} from "@fitnessflare/schema";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../src/app";
import { appBindings, openProfile, zonesFor } from "../../src/data";
import { insertTrackAssets, sha256Of } from "../activities/fixtures";
import { type Cast, type MemberActorName, seedCast } from "../matrix/cast";

// Fitness tests and run programs on the server (T3.18), against the Phase 3
// plan's acceptance checks (§14): one program at a time, also when two
// starts race; a session done by an activity is undone when the activity is
// deleted. The matrix's cases and another member's 404s are in
// test/matrix/.

const database = appBindings(env).database;
const DAY = "2026-11-20";
const TODAY = new Date().toISOString().slice(0, 10);
const TOMORROW = addDays(TODAY, 2);

let cast: Cast;

beforeAll(async () => {
  cast = await seedCast("fitness");
});

async function as(
  who: MemberActorName,
  method: string,
  path: string,
  body?: unknown,
): Promise<Response> {
  const headers: Record<string, string> = { "sec-fetch-site": "same-origin" };
  if (body !== undefined) headers["content-type"] = "application/json";
  const ctx = createExecutionContext();
  const answer = await createApp().request(
    `http://localhost:8787/api/v1/profiles/me${path}`,
    { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) },
    { ...appBindings(env), AUTH_MODE: "dev", DEV_MEMBER_EMAIL: cast[who].email },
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

async function refusal(response: Response | Promise<Response>, status: number, code: string) {
  const answer = await response;
  expect(answer.status, await answer.clone().text()).toBe(status);
  expect(((await answer.json()) as { error: { code: string } }).error.code).toBe(code);
}

/** A typed activity of the member's, on DAY. */
async function typedActivity(
  who: MemberActorName,
  sport: string,
  extra: Record<string, unknown> = {},
): Promise<string> {
  const id = newId();
  await ok(
    as(who, "POST", "/activities", {
      id,
      sport,
      localDate: DAY,
      startedAt: `${DAY}T07:00:00.000Z`,
      movingS: 1500,
      distanceM: 5000,
      name: null,
      avgHr: null,
      ascentM: null,
      energyKcal: null,
      shoeId: null,
      note: null,
      ...extra,
    }),
    201,
  );
  return id;
}

/** An activity from a file with a track of `seconds`, its highest heart rate given, straight into the database. */
async function trackedActivity(who: MemberActorName, seconds: number, maxHr: number | null) {
  const profileId = cast[who].id;
  const { track, display, built } = await insertTrackAssets(profileId, seconds);
  const id = newId();
  await env.DB.prepare(
    `INSERT INTO activities (id, member_id, local_date, started_at, ended_at, sport, name, source,
       file_asset_id, track_asset_id, display_asset_id, file_sha256, has_places, distance_m, moving_s,
       elapsed_s, max_hr, energy_source, laps, version, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'run', 'Tracked run', 'file', NULL, ?, ?, ?, 1, ?, ?, ?, ?, 'estimate',
       '[]', 1, ?, ?)`,
  )
    .bind(
      id,
      profileId,
      DAY,
      `${DAY}T07:00:00.000Z`,
      `${DAY}T08:00:00.000Z`,
      track,
      display,
      await sha256Of(new TextEncoder().encode(id)),
      built.summary.distanceM,
      seconds,
      seconds,
      maxHr,
      new Date().toISOString(),
      new Date().toISOString(),
    )
    .run();
  return { id, track: built.track };
}

const typed = (kind: string, value: number, extra: Record<string, unknown> = {}) => ({
  id: newId(),
  kind,
  localDate: DAY,
  value,
  exerciseRef: null,
  note: null,
  ...extra,
});

describe("fitness test results", () => {
  it("keeps a typed result, and answers the same ID again with it", async () => {
    const body = typed("push_ups", 31);
    const made = FitnessTest.parse(
      (
        (await (await ok(as("owner", "POST", "/fitness-tests", body), 201)).json()) as {
          result: unknown;
        }
      ).result,
    );
    expect(made).toMatchObject({ kind: "push_ups", value: 31, localDate: DAY, activityId: null });
    await ok(as("owner", "POST", "/fitness-tests", body), 200);
  });

  it("refuses a number out of range, a day ahead, and an exercise on the wrong test", async () => {
    await refusal(
      as("owner", "POST", "/fitness-tests", typed("push_ups", 1.5)),
      400,
      "validation_failed",
    );
    await refusal(
      as("owner", "POST", "/fitness-tests", typed("max_heart_rate", 260)),
      400,
      "validation_failed",
    );
    await refusal(
      as("owner", "POST", "/fitness-tests", typed("one_rep_max", 100)),
      400,
      "validation_failed",
    );
    await refusal(
      as(
        "owner",
        "POST",
        "/fitness-tests",
        typed("push_ups", 10, { exerciseRef: `catalog:${newId()}` }),
      ),
      400,
      "validation_failed",
    );
    await refusal(
      as("owner", "POST", "/fitness-tests", typed("push_ups", 10, { localDate: TOMORROW })),
      422,
      "day_ahead",
    );
  });

  it("keeps a one-rep maximum by its exercise, and lists an exercise's alone", async () => {
    const bench = `catalog:${newId()}`;
    const squat = `catalog:${newId()}`;
    await ok(
      as("admin", "POST", "/fitness-tests", typed("one_rep_max", 100, { exerciseRef: bench })),
      201,
    );
    await ok(
      as(
        "admin",
        "POST",
        "/fitness-tests",
        typed("one_rep_max", 140, { exerciseRef: squat, localDate: addDays(DAY, 1) }),
      ),
      201,
    );
    const answer = (await (
      await ok(as("admin", "GET", `/fitness-tests?kind=one_rep_max&exerciseRef=${bench}`))
    ).json()) as { results: FitnessTest[] };
    expect(answer.results.map((r) => r.value)).toEqual([100]);
    const latest = LatestTestsResponse.parse(
      await (await ok(as("admin", "GET", "/fitness-tests/latest"))).json(),
    ).latest;
    expect(latest.one_rep_max?.value).toBe(140);
    expect(latest.five_km).toBeNull();
  });

  it("changes a typed result at the version read, and answers a stale version with the result", async () => {
    const body = typed("five_km", 1800);
    await ok(as("owner", "POST", "/fitness-tests", body), 201);
    const changed = { version: 1, localDate: DAY, value: 1750, exerciseRef: null, note: "Windy" };
    await ok(as("owner", "PUT", `/fitness-tests/${body.id}`, changed));
    const stale = await as("owner", "PUT", `/fitness-tests/${body.id}`, changed);
    expect(stale.status).toBe(409);
    expect(((await stale.json()) as { result: FitnessTest }).result.value).toBe(1750);
  });

  it("works a 12-minute run out of a track, and refuses a track too short", async () => {
    const long = await trackedActivity("owner", 800, null);
    const id = newId();
    const answer = await ok(
      as("owner", "POST", "/fitness-tests", {
        id,
        kind: "twelve_minute_run",
        activityId: long.id,
        note: null,
      }),
      201,
    );
    const result = ((await answer.json()) as { result: FitnessTest }).result;
    expect(result.value).toBe(distanceAtElapsed(long.track, TWELVE_MINUTES_S));
    expect(result).toMatchObject({ activityId: long.id, localDate: DAY });
    const short = await trackedActivity("owner", 300, null);
    await refusal(
      as("owner", "POST", "/fitness-tests", {
        id: newId(),
        kind: "twelve_minute_run",
        activityId: short.id,
        note: null,
      }),
      422,
      "too_short",
    );
    // An activity's result keeps its day and number: only the note changes.
    await refusal(
      as("owner", "PUT", `/fitness-tests/${id}`, {
        version: 1,
        localDate: DAY,
        value: 3000,
        exerciseRef: null,
        note: null,
      }),
      422,
      "from_activity",
    );
    await ok(
      as("owner", "PUT", `/fitness-tests/${id}`, {
        version: 1,
        localDate: DAY,
        value: result.value,
        exerciseRef: null,
        note: "Track",
      }),
    );
  });

  it("gives a typed 5 km its time, and refuses an activity with no heart rate", async () => {
    const run = await typedActivity("owner", "run");
    const answer = await ok(
      as("owner", "POST", "/fitness-tests", {
        id: newId(),
        kind: "five_km",
        activityId: run,
        note: null,
      }),
      201,
    );
    expect(((await answer.json()) as { result: FitnessTest }).result.value).toBe(1500);
    await refusal(
      as("owner", "POST", "/fitness-tests", {
        id: newId(),
        kind: "max_heart_rate",
        activityId: run,
        note: null,
      }),
      422,
      "no_heart_rate",
    );
  });

  it("uses the latest tested maximum on or before a day for zones set to it", async () => {
    const who = "installOwner" as const;
    await ok(as(who, "POST", "/fitness-tests", typed("max_heart_rate", 180)), 201);
    await ok(
      as(
        who,
        "POST",
        "/fitness-tests",
        typed("max_heart_rate", 190, { localDate: addDays(DAY, 5) }),
      ),
      201,
    );
    const read = (await (await ok(as(who, "GET", "/settings"))).json()) as {
      settings: Settings;
      version: number;
    };
    const training = trainingSettingsOf(read.settings);
    const settings = {
      ...read.settings,
      training: { ...training, zones: { ...training.zones, method: "max", maxFrom: "tested" } },
    };
    await ok(as(who, "PUT", "/settings", { version: read.version, settings }));
    const scope = await openProfile(database, cast[who].actor, "me");
    const before = await zonesFor(scope, addDays(DAY, -1));
    expect(before).toEqual({ ok: false, missing: "max" });
    const on = await zonesFor(scope, addDays(DAY, 1));
    expect(on.ok && on.bounds).toEqual([90, 108, 126, 144, 162]);
    const later = await zonesFor(scope, addDays(DAY, 6));
    expect(later.ok && later.max).toEqual({ beats: 190, from: "tested" });
  });
});

const START = {
  program: "first_5k",
  startsOn: DAY,
  weekdays: ["monday", "wednesday", "friday"],
  replaces: null,
};

async function enrolment(response: Response | Promise<Response>, status = 200) {
  const answer = await ok(response, status);
  return ProgramEnrolment.parse(((await answer.json()) as { enrolment: unknown }).enrolment);
}

describe("run programs", () => {
  it("keeps one program at a time, and asks before replacing it", async () => {
    const first = await enrolment(
      as("otherMember", "POST", "/program-enrolments", { id: newId(), ...START }),
      201,
    );
    const second = { id: newId(), ...START, program: "steady_running" };
    const busy = await as("otherMember", "POST", "/program-enrolments", second);
    expect(busy.status).toBe(409);
    const body = (await busy.json()) as { error: { code: string }; current: { id: string } };
    expect(body.error.code).toBe("program_in_progress");
    expect(body.current.id).toBe(first.id);
    // A stale "replaces" is refused as well, and stops nothing.
    await refusal(
      as("otherMember", "POST", "/program-enrolments", {
        ...second,
        replaces: { id: first.id, version: first.version + 1, endedOn: DAY },
      }),
      409,
      "program_in_progress",
    );
    const replaced = await enrolment(
      as("otherMember", "POST", "/program-enrolments", {
        ...second,
        replaces: { id: first.id, version: first.version, endedOn: DAY },
      }),
      201,
    );
    const list = (await (await ok(as("otherMember", "GET", "/program-enrolments"))).json()) as {
      current: { id: string };
      earlier: { id: string; endedOn: string }[];
    };
    expect(list.current.id).toBe(replaced.id);
    expect(list.earlier).toMatchObject([{ id: first.id, endedOn: DAY }]);
  });

  it("leaves one program when two starts race", async () => {
    const answers = await Promise.all(
      [0, 1, 2].map(() =>
        as("installOwner", "POST", "/program-enrolments", {
          id: newId(),
          ...START,
        }),
      ),
    );
    const statuses = answers.map((a) => a.status).sort();
    expect(statuses).toEqual([201, 409, 409]);
    const open = await env.DB.prepare(
      "SELECT count(*) AS n FROM program_enrolments WHERE member_id = ? AND ended_on IS NULL",
    )
      .bind(cast.installOwner.id)
      .first<{ n: number }>();
    expect(open?.n).toBe(1);
  });

  it("marks sessions in order, by a tick, a skip or a run, and takes a mark away", async () => {
    const who = "owner" as const;
    let program = await enrolment(
      as(who, "POST", "/program-enrolments", { id: newId(), ...START }),
      201,
    );
    const path = (session: string) => `/program-enrolments/${program.id}/sessions/${session}`;
    await refusal(
      as(who, "PUT", path("1-2"), { version: program.version, mark: { kind: "tick", day: DAY } }),
      409,
      "not_next",
    );
    await refusal(
      as(who, "PUT", path("12-1"), { version: program.version, mark: { kind: "tick", day: DAY } }),
      404,
      "no_session",
    );
    await refusal(
      as(who, "PUT", path("1-1"), {
        version: program.version,
        mark: { kind: "tick", day: TOMORROW },
      }),
      422,
      "day_ahead",
    );
    program = await enrolment(
      as(who, "PUT", path("1-1"), { version: program.version, mark: { kind: "tick", day: DAY } }),
    );
    const run = await typedActivity(who, "run", { localDate: addDays(DAY, 2) });
    program = await enrolment(
      as(who, "PUT", path("1-2"), {
        version: program.version,
        mark: { kind: "activity", activityId: run },
      }),
    );
    expect(program.done["1-2"]).toEqual({
      kind: "activity",
      activityId: run,
      day: addDays(DAY, 2),
    });
    await refusal(
      as(who, "PUT", path("1-3"), {
        version: program.version,
        mark: { kind: "activity", activityId: run },
      }),
      409,
      "activity_used",
    );
    const ride = await typedActivity(who, "ride");
    await refusal(
      as(who, "PUT", path("1-3"), {
        version: program.version,
        mark: { kind: "activity", activityId: ride },
      }),
      422,
      "activity_sport",
    );
    // A tick replaced by the activity brought in later (feature spec §70.2).
    const walk = await typedActivity(who, "walk");
    program = await enrolment(
      as(who, "PUT", path("1-1"), {
        version: program.version,
        mark: { kind: "activity", activityId: walk },
      }),
    );
    expect(program.done["1-1"]?.kind).toBe("activity");
    program = await enrolment(
      as(who, "PUT", path("1-3"), {
        version: program.version,
        mark: { kind: "skipped", day: DAY },
      }),
    );
    // A stale version changes nothing and answers the program as it is.
    const stale = await as(who, "DELETE", `${path("1-3")}?version=${program.version - 1}`);
    expect(stale.status).toBe(409);
    program = await enrolment(as(who, "DELETE", `${path("1-3")}?version=${program.version}`));
    expect(Object.keys(program.done).sort()).toEqual(["1-1", "1-2"]);

    // "Repeat this week" clears week 1's marks.
    program = await enrolment(
      as(who, "POST", `/program-enrolments/${program.id}/repeat-week`, {
        version: program.version,
      }),
    );
    expect(program.done).toEqual({});

    // Weekdays change; stopping keeps the marks, and a stopped program takes none.
    program = await enrolment(
      as(who, "PUT", `/program-enrolments/${program.id}`, {
        version: program.version,
        weekdays: ["tuesday", "thursday", "sunday"],
      }),
    );
    expect(program.weekdays).toEqual(["tuesday", "thursday", "sunday"]);
    program = await enrolment(
      as(who, "POST", `/program-enrolments/${program.id}/stop`, {
        version: program.version,
        endedOn: DAY,
      }),
    );
    expect(program.endedOn).toBe(DAY);
    await refusal(
      as(who, "PUT", path("1-1"), { version: program.version, mark: { kind: "tick", day: DAY } }),
      409,
      "ended",
    );
  });

  it("undoes a session, and removes a test result, when their activity is deleted", async () => {
    const who = "admin" as const;
    const { id: activity } = await trackedActivity(who, 120, 176);
    const program = await enrolment(
      as(who, "POST", "/program-enrolments", { id: newId(), ...START }),
      201,
    );
    const path = `/program-enrolments/${program.id}/sessions/1-1`;
    await ok(
      as(who, "PUT", path, {
        version: program.version,
        mark: { kind: "activity", activityId: activity },
      }),
    );
    const test = newId();
    await ok(
      as(who, "POST", "/fitness-tests", {
        id: test,
        kind: "max_heart_rate",
        activityId: activity,
        note: null,
      }),
      201,
    );
    await ok(as(who, "DELETE", `/activities/${activity}`), 204);

    const after = await enrolment(as(who, "GET", `/program-enrolments/${program.id}`));
    expect(after.done).toEqual({});
    expect(after.version).toBe(program.version + 2);
    await ok(as(who, "GET", `/fitness-tests/${test}`), 404);
    const stored = await env.DB.prepare("SELECT done FROM program_enrolments WHERE id = ?")
      .bind(program.id)
      .first<{ done: string }>();
    expect(stored?.done).toBe("{}");
  });

  it("begins at a later week on two days, and moves back and forward (feature spec §70.6)", async () => {
    const who = "owner" as const;
    await refusal(
      as(who, "POST", "/program-enrolments", { id: newId(), ...START, firstWeek: 10 }),
      422,
      "no_week",
    );
    let program = await enrolment(
      as(who, "POST", "/program-enrolments", {
        id: newId(),
        ...START,
        weekdays: ["tuesday", "saturday"],
        firstWeek: 3,
      }),
      201,
    );
    expect(program.weekdays).toEqual(["tuesday", "saturday"]);
    expect(Object.keys(program.done).sort()).toEqual(["1-1", "1-2", "1-3", "2-1", "2-2", "2-3"]);
    expect(program.done["2-3"]).toEqual({ kind: "passed", day: DAY });
    const path = (session: string) => `/program-enrolments/${program.id}/sessions/${session}`;
    // A session passed over is reached only by moving back to its week.
    await refusal(
      as(who, "PUT", path("2-3"), { version: program.version, mark: { kind: "tick", day: DAY } }),
      409,
      "not_next",
    );
    await refusal(as(who, "DELETE", `${path("1-1")}?version=${program.version}`), 409, "not_next");
    program = await enrolment(
      as(who, "PUT", path("3-1"), { version: program.version, mark: { kind: "tick", day: DAY } }),
    );
    const move = (week: number, day = DAY) =>
      as(who, "POST", `/program-enrolments/${program.id}/move-week`, {
        version: program.version,
        week,
        day,
      });
    await refusal(move(11), 422, "no_week");
    await refusal(move(2, TOMORROW), 422, "day_ahead");
    // Back: weeks 2 and 3 begin again; week 1 stays passed.
    program = await enrolment(move(2));
    expect(Object.keys(program.done).sort()).toEqual(["1-1", "1-2", "1-3"]);
    // Forward: what is not marked before week 5 is passed over on the day of the move.
    program = await enrolment(
      as(who, "PUT", path("2-1"), { version: program.version, mark: { kind: "tick", day: DAY } }),
    );
    program = await enrolment(move(5, addDays(DAY, -1)));
    expect(program.done["2-1"]).toEqual({ kind: "tick", day: DAY });
    expect(program.done["4-3"]).toEqual({ kind: "passed", day: addDays(DAY, -1) });
    expect(program.done["5-1"]).toBeUndefined();
    const stale = await as(who, "POST", `/program-enrolments/${program.id}/move-week`, {
      version: program.version - 1,
      week: 1,
      day: DAY,
    });
    expect(stale.status).toBe(409);
  });

  it("leaves out a mark whose activity is gone, however it went", async () => {
    const who = "admin" as const;
    const current = (await (await ok(as(who, "GET", "/program-enrolments"))).json()) as {
      current: { id: string };
    };
    const ghost = newId();
    await env.DB.prepare("UPDATE program_enrolments SET done = ? WHERE id = ?")
      .bind(
        JSON.stringify({
          "1-1": { kind: "tick", day: DAY },
          "1-2": { kind: "activity", activityId: ghost, day: DAY },
        }),
        current.current.id,
      )
      .run();
    const read = await enrolment(as(who, "GET", `/program-enrolments/${current.current.id}`));
    expect(Object.keys(read.done)).toEqual(["1-1"]);
  });
});
