import {
  CheckInDayResponse,
  ErrorBody,
  FastResponse,
  FastsResponse,
  MindfulSessionResponse,
  MoodEntriesResponse,
  MoodEntryResponse,
  newId,
  SleepSessionResponse,
  SleepSessionsResponse,
} from "@fitnessflare/schema";
import { beforeAll, describe, expect, it } from "vitest";
import { type Cast, type MemberActorName, seedCast } from "../matrix/cast";
import { asMember } from "../matrix/request";

// T2.6's acceptance checks (Phase 2 plan §12): a second open fast is refused,
// also when two starts race; a fast cannot end before it starts; an empty
// mood entry is refused; a night is listed on the day it ended; summary
// minutes cannot exceed the session. With them, the rules of feature spec
// §18 and §24 to §27 the server holds: no fast under 18, nothing logged
// ahead, Undo after a delete, and a day of Check-in. The matrix cases are in
// test/matrix/. Each member here has a part of its own: the owner fasts, the
// other member is the one who turns 18, the admin logs mood and mindfulness,
// the install's owner sleeps.

let cast: Cast;
const as = (who: MemberActorName, method: string, path: string, body?: unknown) =>
  asMember(cast[who].email, method, `/profiles/me${path}`, body);

const code = async (response: Response) => ErrorBody.parse(await response.json()).error.code;

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
const today = () => new Date().toISOString().slice(0, 10);

async function checkIn(who: MemberActorName, date: string) {
  const answer = await as(who, "GET", `/check-in/${date}`);
  expect(answer.status).toBe(200);
  return CheckInDayResponse.parse(await answer.json());
}

beforeAll(async () => {
  cast = await seedCast("checkin");
});

describe("fasts", () => {
  it("refuses a second open fast, also when two starts race", async () => {
    const start = () => ({
      id: newId(),
      localDate: today(),
      startedAt: hoursAgo(1),
      targetHours: 16,
    });
    const [a, b] = await Promise.all([
      as("owner", "POST", "/fasts", start()),
      as("owner", "POST", "/fasts", start()),
    ]);
    const statuses = [a.status, b.status].sort();
    expect(statuses).toEqual([201, 409]);
    const loser = a.status === 409 ? a : b;
    const winner = a.status === 201 ? a : b;
    const body = await loser.json();
    expect(ErrorBody.parse(body).error.code).toBe("fast_open");
    // The second start is shown the open fast (feature spec §24.1).
    const open = FastResponse.parse(await winner.json()).fast;
    expect(FastResponse.parse(body).fast.id).toBe(open.id);

    const third = await as("owner", "POST", "/fasts", start());
    expect(third.status).toBe(409);
    // A past fast, ended, can be added while one is open.
    const pastStart = hoursAgo(30);
    const past = await as("owner", "POST", "/fasts", {
      id: newId(),
      localDate: pastStart.slice(0, 10),
      startedAt: pastStart,
      endedAt: hoursAgo(20),
      targetHours: 16,
    });
    expect(past.status).toBe(201);
    // Opening that past fast again while one is open is refused too.
    const reopened = await as(
      "owner",
      "PATCH",
      `/fasts/${FastResponse.parse(await past.json()).fast.id}`,
      {
        version: 1,
        endedAt: null,
      },
    );
    expect(reopened.status).toBe(409);
    expect(await code(reopened)).toBe("fast_open");

    // The open fast shows on today's Check-in whichever day it started on.
    const day = await checkIn("owner", today());
    expect(day.openFast?.id).toBe(open.id);

    // Ending it lets the next one start.
    const ended = await as("owner", "PATCH", `/fasts/${open.id}`, {
      version: open.version,
      endedAt: new Date().toISOString(),
    });
    expect(ended.status).toBe(200);
    const next = await as("owner", "POST", "/fasts", start());
    expect(next.status).toBe(201);
    const nextFast = FastResponse.parse(await next.json()).fast;
    await as("owner", "DELETE", `/fasts/${nextFast.id}`);
  });

  it("cannot end before it starts, nor last more than 30 days", async () => {
    const fast = {
      id: newId(),
      localDate: "2026-11-04",
      startedAt: "2026-11-04T20:00:00.000Z",
      endedAt: "2026-11-04T19:00:00.000Z",
      targetHours: 14,
    };
    const before = await as("owner", "POST", "/fasts", fast);
    expect(before.status).toBe(422);
    const body = ErrorBody.parse(await before.json());
    expect(body.error.code).toBe("invalid_fast");
    expect(body.error.issues?.[0]?.code).toBe("endsBeforeStart");
    const same = await as("owner", "POST", "/fasts", { ...fast, endedAt: fast.startedAt });
    expect(await code(same)).toBe("invalid_fast");
    const long = await as("owner", "POST", "/fasts", {
      ...fast,
      endedAt: "2026-12-05T20:00:00.000Z",
    });
    expect(ErrorBody.parse(await long.json()).error.issues?.[0]?.code).toBe("tooLong");

    const made = await as("owner", "POST", "/fasts", {
      ...fast,
      endedAt: "2026-11-05T12:00:00.000Z",
    });
    expect(made.status).toBe(201);
    const moved = await as("owner", "PATCH", `/fasts/${fast.id}`, {
      version: 1,
      endedAt: "2026-11-04T08:00:00.000Z",
    });
    expect(await code(moved)).toBe("invalid_fast");
  });

  it("is never logged ahead or ended later than now", async () => {
    const ahead = await as("owner", "POST", "/fasts", {
      id: newId(),
      localDate: "2099-01-01",
      startedAt: "2099-01-01T08:00:00.000Z",
    });
    expect(await code(ahead)).toBe("day_ahead");
    const later = await as("owner", "POST", "/fasts", {
      id: newId(),
      localDate: today(),
      startedAt: hoursAgo(3),
      endedAt: new Date(Date.now() + 3_600_000).toISOString(),
    });
    expect(await code(later)).toBe("in_future");
    // The day is the start's, in some time zone.
    const elsewhere = await as("owner", "POST", "/fasts", {
      id: newId(),
      localDate: "2026-11-01",
      startedAt: "2026-11-06T08:00:00.000Z",
      endedAt: "2026-11-06T20:00:00.000Z",
    });
    expect(await code(elsewhere)).toBe("wrong_day");
  });

  it("is not offered on a day the member is under 18, and opens on their birthday", async () => {
    const who = "otherMember";
    const past = (date: string) => ({
      id: newId(),
      localDate: date,
      startedAt: `${date}T18:00:00.000Z`,
      endedAt: `${date}T23:00:00.000Z`,
      targetHours: 4,
    });
    // No birth date: not treated as under 18, as the energy target's rules.
    const unknown = past("2026-11-20");
    expect((await as(who, "POST", "/fasts", unknown)).status).toBe(201);
    await as(who, "PUT", "/profile", {
      id: newId(),
      effectiveFrom: "2026-01-01",
      birthDate: "2008-11-25",
      sex: "female",
      heightCm: 165,
      goalWeightKg: null,
    });
    const young = await as(who, "POST", "/fasts", past("2026-11-24"));
    expect(young.status).toBe(422);
    expect(await code(young)).toBe("fasting_not_offered");
    const started = await as(who, "POST", "/fasts", {
      id: newId(),
      localDate: today(),
      startedAt: hoursAgo(1),
    });
    // Today is past the birthday the profile gives: allowed.
    expect(started.status).toBe(201);
    await as(who, "DELETE", `/fasts/${FastResponse.parse(await started.json()).fast.id}`);
    expect((await as(who, "POST", "/fasts", past("2026-11-25"))).status).toBe(201);
    // Moving a fast to a day before 18 is refused too; deleting one is not.
    const moved = await as(who, "PATCH", `/fasts/${unknown.id}`, {
      version: 1,
      localDate: "2026-11-20",
      note: "Now under 18 on this day",
    });
    expect(await code(moved)).toBe("fasting_not_offered");
    expect((await as(who, "DELETE", `/fasts/${unknown.id}`)).status).toBe(204);
  });

  it("comes back with its own ID after a delete (Undo)", async () => {
    const fast = {
      id: newId(),
      localDate: "2026-11-08",
      startedAt: "2026-11-08T20:00:00.000Z",
      endedAt: "2026-11-09T12:00:00.000Z",
      targetHours: 16,
      note: "Before a long run",
    };
    expect((await as("owner", "POST", "/fasts", fast)).status).toBe(201);
    expect((await as("owner", "POST", "/fasts", fast)).status).toBe(200);
    expect((await as("owner", "DELETE", `/fasts/${fast.id}`)).status).toBe(204);
    const back = await as("owner", "POST", "/fasts", fast);
    expect(back.status).toBe(201);
    expect(FastResponse.parse(await back.json()).fast.note).toBe("Before a long run");
    const list = await as("owner", "GET", "/fasts?from=2026-11-08&to=2026-11-08");
    expect(FastsResponse.parse(await list.json()).fasts.map((f) => f.id)).toEqual([fast.id]);
  });
});

describe("mood", () => {
  it("refuses an empty entry, on a create and on a change", async () => {
    const empty = await as("admin", "POST", "/mood-entries", {
      id: newId(),
      localDate: "2026-11-10",
      localTime: "08:00",
    });
    expect(empty.status).toBe(422);
    expect(await code(empty)).toBe("empty_entry");
    const blank = await as("admin", "POST", "/mood-entries", {
      id: newId(),
      localDate: "2026-11-10",
      localTime: "08:00",
      tags: [],
      note: "   ",
    });
    expect(await code(blank)).toBe("empty_entry");

    for (const one of [{ mood: 4 }, { energy: 2 }, { tags: ["Work"] }, { note: "Slow day" }]) {
      const made = await as("admin", "POST", "/mood-entries", {
        id: newId(),
        localDate: "2026-11-10",
        localTime: "09:00",
        ...one,
      });
      expect(made.status).toBe(201);
    }
    const only = await as("admin", "POST", "/mood-entries", {
      id: newId(),
      localDate: "2026-11-11",
      localTime: "09:00",
      mood: 3,
    });
    const entry = MoodEntryResponse.parse(await only.json()).entry;
    const emptied = await as("admin", "PATCH", `/mood-entries/${entry.id}`, {
      version: 1,
      mood: null,
    });
    expect(await code(emptied)).toBe("empty_entry");
    const changed = await as("admin", "PATCH", `/mood-entries/${entry.id}`, {
      version: 1,
      mood: null,
      energy: 5,
      tags: ["Rest", "Family"],
    });
    expect(changed.status).toBe(200);
    expect(MoodEntryResponse.parse(await changed.json()).entry).toMatchObject({
      mood: null,
      energy: 5,
      tags: ["Rest", "Family"],
    });
  });

  it("refuses more than ten tags or a tag twice, and keeps tags as words", async () => {
    const tags = Array.from({ length: 11 }, (_, i) => `Tag ${i}`);
    const many = await as("admin", "POST", "/mood-entries", {
      id: newId(),
      localDate: "2026-11-12",
      localTime: "10:00",
      tags,
    });
    expect(many.status).toBe(400);
    const twice = await as("admin", "POST", "/mood-entries", {
      id: newId(),
      localDate: "2026-11-12",
      localTime: "10:00",
      tags: ["Work", "work"],
    });
    expect(twice.status).toBe(400);
    const list = await as("admin", "GET", "/mood-entries?from=2026-11-10&to=2026-11-12");
    const entries = MoodEntriesResponse.parse(await list.json()).entries;
    expect(entries.map((e) => e.localDate)).toEqual(
      [...entries.map((e) => e.localDate)].sort().reverse(),
    );
  });
});

describe("mindfulness", () => {
  it("logs a session, refuses one out of range, and lists it on its day", async () => {
    const session = {
      id: newId(),
      localDate: "2026-11-13",
      localTime: "07:15",
      minutes: 12,
      kind: "meditation",
    };
    const made = await as("admin", "POST", "/mindful-sessions", session);
    expect(made.status).toBe(201);
    expect(MindfulSessionResponse.parse(await made.json()).session.minutes).toBe(12);
    const zero = await as("admin", "POST", "/mindful-sessions", {
      ...session,
      id: newId(),
      minutes: 0,
    });
    expect(zero.status).toBe(400);
    const day = await checkIn("admin", "2026-11-13");
    expect(day.mindfulness.map((s) => s.id)).toEqual([session.id]);
    const ahead = await as("admin", "POST", "/mindful-sessions", {
      ...session,
      id: newId(),
      localDate: "2099-01-01",
    });
    expect(await code(ahead)).toBe("day_ahead");
  });
});

describe("sleep", () => {
  const night = (more: Record<string, unknown> = {}) => ({
    id: newId(),
    localDate: "2026-11-15",
    startedAt: "2026-11-14T23:10:00.000Z",
    endedAt: "2026-11-15T06:50:00.000Z",
    ...more,
  });

  it("lists a night on the day it ended", async () => {
    const who = "installOwner";
    const session = night();
    expect((await as(who, "POST", "/sleep-sessions", session)).status).toBe(201);
    const woke = await as(who, "GET", "/sleep-sessions?from=2026-11-15&to=2026-11-15");
    expect(SleepSessionsResponse.parse(await woke.json()).sessions.map((s) => s.id)).toEqual([
      session.id,
    ]);
    const bed = await as(who, "GET", "/sleep-sessions?from=2026-11-14&to=2026-11-14");
    expect(SleepSessionsResponse.parse(await bed.json()).sessions).toEqual([]);
    expect((await checkIn(who, "2026-11-15")).sleep.map((s) => s.id)).toEqual([session.id]);
    expect((await checkIn(who, "2026-11-14")).sleep).toEqual([]);
    // A day the wake time cannot be on, in any time zone, is refused.
    const wrong = await as(who, "POST", "/sleep-sessions", night({ localDate: "2026-11-13" }));
    expect(await code(wrong)).toBe("wrong_day");
    // A nap is its own session, and may overlap: the screen says so.
    const nap = await as(
      who,
      "POST",
      "/sleep-sessions",
      night({ startedAt: "2026-11-15T06:00:00.000Z", endedAt: "2026-11-15T07:30:00.000Z" }),
    );
    expect(nap.status).toBe(201);
  });

  it("refuses summary minutes longer than the session", async () => {
    const who = "installOwner";
    // The session is 7 h 40 min: 460 minutes.
    const long = await as(
      who,
      "POST",
      "/sleep-sessions",
      night({ localDate: "2026-11-15", asleepMinutes: 470 }),
    );
    expect(long.status).toBe(422);
    const body = ErrorBody.parse(await long.json());
    expect(body.error.code).toBe("invalid_sleep");
    expect(body.error.issues?.[0]).toMatchObject({
      path: ["asleepMinutes"],
      code: "summaryTooLong",
    });
    const deep = await as(who, "POST", "/sleep-sessions", night({ deepMinutes: 461 }));
    expect(ErrorBody.parse(await deep.json()).error.issues?.[0]?.path).toEqual(["deepMinutes"]);
    const together = await as(
      who,
      "POST",
      "/sleep-sessions",
      night({ asleepMinutes: 400, awakeMinutes: 70 }),
    );
    expect(ErrorBody.parse(await together.json()).error.issues?.[0]?.code).toBe("stagesTooLong");
    const stages = await as(
      who,
      "POST",
      "/sleep-sessions",
      night({ asleepMinutes: 300, lightMinutes: 200, deepMinutes: 60, remMinutes: 60 }),
    );
    expect(ErrorBody.parse(await stages.json()).error.issues?.[0]?.code).toBe("stagesTooLong");
    const outside = await as(
      who,
      "POST",
      "/sleep-sessions",
      night({
        stages: [{ stage: "light", startedAt: "2026-11-14T22:00:00.000Z", minutes: 30 }],
      }),
    );
    expect(ErrorBody.parse(await outside.json()).error.issues?.[0]?.code).toBe("stageOutside");
    const fits = await as(
      who,
      "POST",
      "/sleep-sessions",
      night({
        localDate: "2026-11-16",
        startedAt: "2026-11-15T23:00:00.000Z",
        endedAt: "2026-11-16T07:00:00.000Z",
        asleepMinutes: 450,
        awakeMinutes: 30,
        lightMinutes: 250,
        deepMinutes: 100,
        remMinutes: 100,
        stages: [
          { stage: "light", startedAt: "2026-11-15T23:00:00.000Z", minutes: 250 },
          { stage: "deep", startedAt: "2026-11-16T03:10:00.000Z", minutes: 100 },
          { stage: "rem", startedAt: "2026-11-16T04:50:00.000Z", minutes: 100 },
          { stage: "awake", startedAt: "2026-11-16T06:30:00.000Z", minutes: 30 },
        ],
      }),
    );
    expect(fits.status).toBe(201);
    const made = SleepSessionResponse.parse(await fits.json()).session;
    expect(made.stages).toHaveLength(4);

    // A new note keeps the stages; a new wake time removes them and the summaries.
    const noted = await as(who, "PATCH", `/sleep-sessions/${made.id}`, {
      version: 1,
      note: "Hot night",
    });
    expect(SleepSessionResponse.parse(await noted.json()).session.stages).toHaveLength(4);
    const retimed = await as(who, "PATCH", `/sleep-sessions/${made.id}`, {
      version: 2,
      endedAt: "2026-11-16T07:30:00.000Z",
    });
    expect(SleepSessionResponse.parse(await retimed.json()).session).toMatchObject({
      stages: null,
      asleepMinutes: null,
      remMinutes: null,
      note: "Hot night",
    });
  });

  it("refuses a wake before the bedtime, a session over 24 hours, and a wake later than now", async () => {
    const who = "installOwner";
    const before = await as(
      who,
      "POST",
      "/sleep-sessions",
      night({ endedAt: "2026-11-14T22:00:00.000Z", localDate: "2026-11-14" }),
    );
    expect(ErrorBody.parse(await before.json()).error.issues?.[0]?.code).toBe("endsBeforeStart");
    const long = await as(
      who,
      "POST",
      "/sleep-sessions",
      night({ startedAt: "2026-11-14T06:00:00.000Z" }),
    );
    expect(ErrorBody.parse(await long.json()).error.issues?.[0]?.code).toBe("tooLong");
    const later = await as(who, "POST", "/sleep-sessions", {
      id: newId(),
      localDate: today(),
      startedAt: hoursAgo(2),
      endedAt: new Date(Date.now() + 3_600_000).toISOString(),
    });
    expect(await code(later)).toBe("in_future");
  });

  it("holds at most ten sessions ending on a day", async () => {
    const who = "installOwner";
    for (let n = 0; n < 10; n += 1) {
      const start = `2026-11-17T${String(n * 2).padStart(2, "0")}:00:00.000Z`;
      const end = `2026-11-17T${String(n * 2).padStart(2, "0")}:30:00.000Z`;
      const made = await as(
        who,
        "POST",
        "/sleep-sessions",
        night({ localDate: "2026-11-17", startedAt: start, endedAt: end }),
      );
      expect(made.status).toBe(201);
    }
    const eleventh = await as(
      who,
      "POST",
      "/sleep-sessions",
      night({
        localDate: "2026-11-17",
        startedAt: "2026-11-17T21:00:00.000Z",
        endedAt: "2026-11-17T21:30:00.000Z",
      }),
    );
    expect(await code(eleventh)).toBe("day_full");
  });
});
