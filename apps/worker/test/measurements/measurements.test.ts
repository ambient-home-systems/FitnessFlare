import { env } from "cloudflare:workers";
import {
  addDays,
  CheckInDayResponse,
  DayResponse,
  DEFAULT_CALCULATION_SETTINGS,
  ErrorBody,
  MeasurementCategoryResponse,
  MeasurementResponse,
  MeasurementsResponse,
  newId,
} from "@fitnessflare/schema";
import { beforeAll, describe, expect, it } from "vitest";
import { appBindings, checkInDay, openProfile } from "../../src/data";
import { type Cast, type MemberActorName, seedCast } from "../matrix/cast";
import { asMember } from "../matrix/request";

// T2.5's acceptance checks (Phase 2 plan §12): a once-a-day kind saved twice
// on a day leaves one; a several-a-day kind keeps both; a pair needs both
// numbers; an archived category's readings stay; Katch-McArdle gives a
// target once a body fat exists and the day before stays as it was. With
// them, the rules of feature spec §18 and §22 the server holds, and the
// matrix case of `lastBefore()`, the one `scope.query()` here. Each test uses
// days of its own.

let cast: Cast;
const as = (
  who: MemberActorName,
  method: string,
  path: string,
  body?: unknown,
  headers?: Record<string, string>,
) => asMember(cast[who].email, method, `/profiles/me${path}`, body, { headers });

const code = async (response: Response) => ErrorBody.parse(await response.json()).error.code;

const reading = (
  localDate: string,
  kind: string,
  more: Record<string, unknown> = {},
): Record<string, unknown> => ({ id: newId(), localDate, kind, value: 80, ...more });

async function log(who: MemberActorName, body: Record<string, unknown>) {
  const answer = await as(who, "POST", "/measurements", body);
  return { status: answer.status, body: (await answer.json()) as unknown };
}

async function history(who: MemberActorName, kind: string, from: string, to = from) {
  const answer = await as(who, "GET", `/measurements?kind=${kind}&from=${from}&to=${to}`);
  expect(answer.status).toBe(200);
  return MeasurementsResponse.parse(await answer.json()).measurements;
}

async function checkIn(who: MemberActorName, date: string) {
  const answer = await as(who, "GET", `/check-in/${date}`);
  expect(answer.status).toBe(200);
  return CheckInDayResponse.parse(await answer.json());
}

async function category(who: MemberActorName, more: Record<string, unknown> = {}) {
  const answer = await as(who, "POST", "/measurement-categories", {
    id: newId(),
    name: "Grip strength",
    unit: "kg",
    valueType: "number",
    perDay: "one",
    sort: 0,
    ...more,
  });
  expect(answer.status).toBe(201);
  return MeasurementCategoryResponse.parse(await answer.json()).category;
}

beforeAll(async () => {
  cast = await seedCast("measurements");
});

describe("readings", () => {
  it("keeps one reading a day of a kind taken once a day, replaced in place", async () => {
    const date = "2026-09-01";
    const first = reading(date, "waist", { value: 90 });
    expect((await log("owner", first)).status).toBe(201);
    const again = await log("owner", reading(date, "waist", { value: 88.5, note: "After a run" }));
    expect(again.status).toBe(200);
    const kept = MeasurementResponse.parse(again.body).measurement;
    expect(kept.id).toBe(first.id);
    expect(kept.value).toBe(88.5);
    expect(kept.note).toBe("After a run");
    expect(await history("owner", "waist", date)).toHaveLength(1);
    // The same ID sent again answers the reading as it is.
    const repeat = await log("owner", first);
    expect(repeat.status).toBe(200);
    expect(MeasurementResponse.parse(repeat.body).measurement.value).toBe(88.5);
  });

  it("keeps every reading of a kind taken several times a day", async () => {
    const date = "2026-09-02";
    for (const [time, value] of [
      ["07:10", 58],
      ["21:40", 64],
    ] as const) {
      const made = await log(
        "owner",
        reading(date, "restingHeartRate", { localTime: time, value }),
      );
      expect(made.status).toBe(201);
    }
    const day = await history("owner", "restingHeartRate", date);
    expect(day.map((m) => m.value)).toEqual([64, 58]);
  });

  it("needs both numbers of a pair, the first above the second", async () => {
    const date = "2026-09-03";
    const one = await log("owner", reading(date, "bloodPressure", { value: 120 }));
    expect(one.status).toBe(422);
    expect(ErrorBody.parse(one.body).error.code).toBe("invalid_reading");
    expect(ErrorBody.parse(one.body).error.issues?.[0]?.code).toBe("value2Needed");
    const upside = await log("owner", reading(date, "bloodPressure", { value: 70, value2: 118 }));
    expect(ErrorBody.parse(upside.body).error.issues?.[0]?.code).toBe("pairOrder");
    const both = await log("owner", reading(date, "bloodPressure", { value: 118, value2: 76 }));
    expect(both.status).toBe(201);
    expect(MeasurementResponse.parse(both.body).measurement.value2).toBe(76);
  });

  it("refuses a number outside its kind's range, and text on a built-in kind", async () => {
    const date = "2026-09-04";
    const wide = await log("owner", reading(date, "waist", { value: 3000 }));
    expect(ErrorBody.parse(wide.body).error.issues?.[0]?.code).toBe("valueOutOfRange");
    const text = await log("owner", reading(date, "waist", { value: 80, text: "loose" }));
    expect(ErrorBody.parse(text.body).error.issues?.[0]?.code).toBe("textNotTaken");
    expect(await history("owner", "waist", date)).toEqual([]);
  });

  it("refuses a day more than one day after the server's UTC date", async () => {
    const tomorrow = addDays(new Date().toISOString().slice(0, 10), 1);
    const later = addDays(tomorrow, 1);
    expect((await log("owner", reading(tomorrow, "steps", { value: 100 }))).status).toBe(201);
    const ahead = await log("owner", reading(later, "steps", { value: 100 }));
    expect(ahead.status).toBe(422);
    expect(ErrorBody.parse(ahead.body).error.code).toBe("day_ahead");
    const weight = await as("owner", "POST", "/weight-entries", {
      id: newId(),
      localDate: later,
      weightKg: 80,
    });
    expect(weight.status).toBe(422);
    expect(await code(weight)).toBe("day_ahead");
  });

  it("puts a deleted reading back when its ID is sent again (Undo)", async () => {
    const date = "2026-09-05";
    const body = reading(date, "chest", { value: 101 });
    expect((await log("owner", body)).status).toBe(201);
    expect((await as("owner", "DELETE", `/measurements/${body.id}`)).status).toBe(204);
    expect(await history("owner", "chest", date)).toEqual([]);
    const back = await log("owner", body);
    expect(back.status).toBe(201);
    expect(MeasurementResponse.parse(back.body).measurement.id).toBe(body.id);
  });

  it("changes a reading's values and moves it only to a day without one of its kind", async () => {
    const date = "2026-09-06";
    const next = addDays(date, 1);
    const a = reading(date, "neck", { value: 38 });
    const b = reading(next, "neck", { value: 37.5 });
    await log("owner", a);
    await log("owner", b);
    const moved = await as("owner", "PATCH", `/measurements/${a.id}`, {
      version: 1,
      localDate: next,
    });
    expect(moved.status).toBe(409);
    expect(await code(moved)).toBe("day_taken");
    const changed = await as("owner", "PATCH", `/measurements/${a.id}`, {
      version: 1,
      values: { value: 38.4 },
      note: "Tape at the collar",
    });
    expect(changed.status).toBe(200);
    const after = MeasurementResponse.parse(await changed.json()).measurement;
    expect([after.value, after.note, after.version]).toEqual([38.4, "Tape at the collar", 2]);
    const stale = await as("owner", "PATCH", `/measurements/${a.id}`, {
      version: 1,
      values: { value: 39 },
    });
    expect(stale.status).toBe(409);
    expect(await code(stale)).toBe("version_conflict");
  });
});

describe("body fat", () => {
  it("is estimated only for an adult with a birth date; typed by anyone", async () => {
    const date = "2026-09-08";
    const estimate = reading(date, "bodyFat", { value: 24, method: "deurenberg" });
    // The other member has no profile yet: no birth date, so no estimate.
    const none = await log("otherMember", estimate);
    expect(ErrorBody.parse(none.body).error.code).toBe("estimate_not_offered");
    await as("otherMember", "PUT", "/profile", {
      id: newId(),
      effectiveFrom: "2026-01-01",
      birthDate: "2010-05-01",
      sex: "female",
      heightCm: 160,
      goalWeightKg: null,
    });
    const young = await log("otherMember", { ...estimate, id: newId() });
    expect(ErrorBody.parse(young.body).error.code).toBe("estimate_not_offered");
    const typed = await log("otherMember", reading(date, "bodyFat", { value: 24 }));
    expect(typed.status).toBe(201);
    // Only body fat carries a method.
    const waist = await log("owner", reading(date, "waist", { method: "deurenberg" }));
    expect(ErrorBody.parse(waist.body).error.issues?.[0]?.code).toBe("methodNotTaken");
  });

  it("reaches Katch-McArdle once a reading exists, and the day before stays as it was", async () => {
    const who = "installOwner";
    const before = "2026-10-01";
    const date = "2026-10-02";
    await as(who, "PUT", "/profile", {
      id: newId(),
      effectiveFrom: "2026-01-01",
      birthDate: "1985-03-01",
      sex: "male",
      heightCm: 180,
      goalWeightKg: null,
    });
    await as(who, "PUT", "/calculation-settings", {
      id: newId(),
      effectiveFrom: "2026-01-01",
      settings: { ...DEFAULT_CALCULATION_SETTINGS, formula: "katch" },
    });
    await as(who, "POST", "/weight-entries", { id: newId(), localDate: before, weightKg: 80 });
    const dayOf = async (d: string) =>
      DayResponse.parse(await (await as(who, "GET", `/days/${d}`)).json()).goal.energy;

    const missing = await dayOf(before);
    expect(missing.calculation).toEqual({
      kind: "missing",
      formula: "katch",
      missing: ["bodyFat"],
    });

    const made = await log(who, reading(date, "bodyFat", { value: 20 }));
    expect(made.status).toBe(201);
    const after = await dayOf(date);
    expect(after.calculation.kind).toBe("calculated");
    if (after.calculation.kind !== "calculated") return;
    // Lean mass 80 × 0.8 = 64 kg; Katch-McArdle 370 + 21.6 × 64 = 1,752.4 kcal.
    expect(after.calculation.resting.leanKg).toBeCloseTo(64, 9);
    expect(after.calculation.resting.kcal).toBeCloseTo(1752.4, 9);
    expect(after.target).not.toBeNull();
    expect(await dayOf(before)).toEqual(missing);
  });
});

describe("categories", () => {
  it("holds numbers or text as made, and an archived one keeps its readings", async () => {
    const date = "2026-09-10";
    const grip = await category("owner");
    expect(grip.kind).toBe(`custom:${grip.id}`);
    const made = await log("owner", reading(date, grip.kind, { value: 41.5 }));
    expect(made.status).toBe(201);
    // A number category takes no text.
    const text = await log(
      "owner",
      reading(addDays(date, 1), grip.kind, { value: null, text: "x" }),
    );
    expect(ErrorBody.parse(text.body).error.code).toBe("invalid_reading");

    const archived = await as("owner", "PATCH", `/measurement-categories/${grip.id}`, {
      version: 1,
      archived: true,
    });
    expect(archived.status).toBe(200);
    expect(await history("owner", grip.kind, date)).toHaveLength(1);
    expect((await checkIn("owner", date)).measurements.map((m) => m.kind)).toContain(grip.kind);
    const refused = await log("owner", reading(addDays(date, 2), grip.kind, { value: 40 }));
    expect(ErrorBody.parse(refused.body).error.code).toBe("category_archived");
    // A reading already there can still be changed.
    const id = MeasurementResponse.parse(made.body).measurement.id;
    const changed = await as("owner", "PATCH", `/measurements/${id}`, {
      version: 1,
      values: { value: 42 },
    });
    expect(changed.status).toBe(200);

    const mood = await category("owner", {
      name: "Journal",
      unit: "",
      valueType: "text",
      perDay: "many",
    });
    const line = await log("owner", reading(date, mood.kind, { value: null, text: "Slept well" }));
    expect(line.status).toBe(201);
  });

  it("leaves a deleted category's readings stored and unread", async () => {
    const date = "2026-09-14";
    const reach = await category("owner", { name: "Reach" });
    await log("owner", reading(date, reach.kind, { value: 30 }));
    const count = await as("owner", "GET", `/measurement-categories/${reach.id}/readings`);
    expect(await count.json()).toEqual({ count: 1 });
    expect((await as("owner", "DELETE", `/measurement-categories/${reach.id}`)).status).toBe(204);
    expect(await history("owner", reach.kind, date)).toEqual([]);
    const day = await checkIn("owner", date);
    expect(day.measurements.map((m) => m.kind)).not.toContain(reach.kind);
    const stored = await env.DB.prepare("SELECT count(*) AS n FROM measurements WHERE kind = ?")
      .bind(reach.kind)
      .first<{ n: number }>();
    expect(stored?.n).toBe(1);
    const refused = await log("owner", reading(date, reach.kind, { value: 31 }));
    expect(ErrorBody.parse(refused.body).error.code).toBe("unknown_category");
  });

  it("refuses another member's category as it refuses one never made", async () => {
    const theirs = await category("otherMember", { name: "Theirs" });
    const date = "2026-09-15";
    const probe = await log("owner", reading(date, theirs.kind, { value: 1 }));
    const nobody = await log("owner", reading(date, `custom:${newId()}`, { value: 1 }));
    expect(probe).toEqual(nobody);
    expect(ErrorBody.parse(probe.body).error.code).toBe("unknown_category");
  });
});

describe("the measurements sheet's Save", () => {
  const key = () => ({ "Idempotency-Key": newId() });

  it("writes every field together, replaces in place and removes, once for a key", async () => {
    const date = "2026-09-20";
    const hips = reading(date, "hips", { value: 100 });
    const thigh = reading(date, "thigh", { value: 55 });
    await log("owner", hips);
    await log("owner", thigh);
    const body = {
      set: [
        { id: newId(), kind: "hips", value: 99 },
        { id: newId(), kind: "waist", value: 84 },
      ],
      remove: [thigh.id],
    };
    const headers = key();
    const saved = await as("owner", "POST", `/measurements/days/${date}`, body, headers);
    expect(saved.status).toBe(200);
    const day = MeasurementsResponse.parse(await saved.json()).measurements;
    expect(day.map((m) => [m.kind, m.value]).sort()).toEqual([
      ["hips", 99],
      ["waist", 84],
    ]);
    expect(day.find((m) => m.kind === "hips")?.id).toBe(hips.id);
    // Sent again with the key: nothing more is written.
    const again = await as("owner", "POST", `/measurements/days/${date}`, body, headers);
    expect(again.status).toBe(200);
    expect(MeasurementsResponse.parse(await again.json()).measurements).toEqual(day);
  });

  it("writes nothing when one field is wrong", async () => {
    const date = "2026-09-21";
    const answer = await as(
      "owner",
      "POST",
      `/measurements/days/${date}`,
      {
        set: [
          { id: newId(), kind: "waist", value: 84 },
          { id: newId(), kind: "bodyWater", value: 500 },
        ],
        remove: [],
      },
      key(),
    );
    expect(answer.status).toBe(422);
    const error = ErrorBody.parse(await answer.json()).error;
    expect(error.issues?.[0]?.path).toEqual(["set", 1, "value"]);
    expect((await checkIn("owner", date)).measurements).toEqual([]);
  });

  it("takes only kinds taken once a day, and needs a key", async () => {
    const date = "2026-09-22";
    const body = { set: [{ id: newId(), kind: "restingHeartRate", value: 60 }], remove: [] };
    const many = await as("owner", "POST", `/measurements/days/${date}`, body, key());
    expect(await code(many)).toBe("not_once_a_day");
    const keyless = await as("owner", "POST", `/measurements/days/${date}`, body);
    expect(await code(keyless)).toBe("idempotency_key_needed");
  });
});

describe("a day of Check-in", () => {
  it("gives the day's weight and readings, and the last of each before it", async () => {
    const who = "admin";
    const date = "2026-11-10";
    const earlier = "2026-11-03";
    await as(who, "POST", "/weight-entries", { id: newId(), localDate: earlier, weightKg: 82.7 });
    await as(who, "POST", "/weight-entries", { id: newId(), localDate: date, weightKg: 82.4 });
    await log(who, reading(earlier, "waist", { value: 87.6 }));
    await log(who, reading("2026-10-20", "waist", { value: 88.9 }));
    await log(who, reading(earlier, "bloodPressure", { value: 121, value2: 79 }));
    await log(who, reading(date, "bloodPressure", { value: 118, value2: 76, localTime: "07:40" }));
    // A reading after the day is not "last".
    await log(who, reading("2026-11-12", "waist", { value: 86 }));

    const day = await checkIn(who, date);
    expect(day.weight?.weightKg).toBe(82.4);
    expect(day.lastWeight).toMatchObject({ localDate: earlier, weightKg: 82.7 });
    expect(day.measurements.map((m) => [m.kind, m.value, m.value2])).toEqual([
      ["bloodPressure", 118, 76],
    ]);
    // Only kinds taken once a day have a "last".
    expect(day.last).toEqual([
      { kind: "waist", localDate: earlier, value: 87.6, value2: null, text: null },
    ]);
  });

  it("reads none of another member's readings into the day or the last (scope.query)", async () => {
    const date = "2026-11-20";
    const before = "2026-11-18";
    await log("owner", reading(before, "thigh", { value: 57 }));
    await log("owner", reading(date, "steps", { value: 9000 }));
    // Straight through the data layer, as the other member's own scope.
    const scope = await openProfile(appBindings(env).database, cast.otherMember.actor, "me");
    const theirs = await checkInDay(scope, date);
    expect(theirs.measurements.filter((m) => m.kind === "steps")).toEqual([]);
    expect(theirs.last.filter((l) => l.kind === "thigh" && l.localDate === before)).toEqual([]);
    const owners = await checkIn("owner", date);
    expect(owners.last.find((l) => l.kind === "thigh")).toMatchObject({ value: 57 });
  });

  it("refuses a day that is not a date", async () => {
    expect((await as("owner", "GET", "/check-in/tomorrow")).status).toBe(404);
  });
});
