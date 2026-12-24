import { env } from "cloudflare:workers";
import {
  addDays,
  CalculationDayResponse,
  DayResponse,
  DEFAULT_CALCULATION_SETTINGS,
  EnergyTrendResponse,
  energyTarget,
  MealTypesResponse,
  NEW_MEMBER_GOAL,
  newId,
  WEEKDAYS,
  weekdayOf,
  workoutEnergy,
} from "@fitnessflare/schema";
import { beforeAll, describe, expect, it } from "vitest";
import { type Cast, type MemberActorName, seedCast } from "../matrix/cast";
import { asMember } from "../matrix/request";

// Exercise in the energy target on the server (T3.20; Phase 3 plan §11.2,
// feature spec §73): the day view, the calculation settings route and
// Trends' goals read the day's activities and finished workouts and hand
// them to the shared `energyTarget()`; a past day uses the training it
// holds now; the adaptive figure and earning back are refused together;
// under 18 the shift is refused. The two reads are `scope.query()`s, and
// this is their matrix case: another member's training, on the same days,
// adds nothing to the owner's day, and the owner's nothing to theirs.

let cast: Cast;
const as = (who: MemberActorName, method: string, path: string, body?: unknown) =>
  asMember(cast[who].email, method, `/profiles/me${path}`, body);

/** A Wednesday well before the server's own day: 1 Jan 2026 is a Thursday, and 4 Nov is 307 days on. */
const DAY = "2026-11-04";
const START = addDays(DAY, -10);
const at = (day: string, hhmm: string) => `${day}T${hhmm}:00.000Z`;

/** A man of 36, 180 cm, 80 kg: Mifflin-St Jeor's 1750, mostly sitting 2100. */
async function profile(who: MemberActorName, birthDate = "1990-01-01") {
  const answer = await as(who, "PUT", "/profile", {
    id: newId(),
    effectiveFrom: START,
    birthDate,
    sex: "male",
    heightCm: 180,
    goalWeightKg: null,
  });
  expect(answer.status).toBe(201);
  const weight = await as(who, "POST", "/weight-entries", {
    id: newId(),
    localDate: START,
    weightKg: 80,
  });
  expect(weight.status).toBe(201);
}

async function settings(who: MemberActorName, changes: object, from = START) {
  return await as(who, "PUT", "/calculation-settings", {
    id: newId(),
    effectiveFrom: from,
    settings: { ...DEFAULT_CALCULATION_SETTINGS, ...changes },
  });
}

async function typedActivity(who: MemberActorName, day: string, energyKcal: number | null) {
  const id = newId();
  const answer = await as(who, "POST", "/activities", {
    id,
    sport: "ride",
    localDate: day,
    startedAt: at(day, "07:00"),
    movingS: 3600,
    distanceM: null,
    name: null,
    avgHr: null,
    ascentM: null,
    energyKcal,
    shoeId: null,
    note: null,
  });
  expect(answer.status, await answer.clone().text()).toBe(201);
  return id;
}

/** A workout with no sets, from 17:00 to `end` (open with none), deleted when asked. */
async function workout(
  who: MemberActorName,
  day: string,
  end: string | null,
  deleted = false,
  kind: "strength" | "timed" = "strength",
) {
  const id = newId();
  const answer = await as(who, "PUT", `/workouts/${id}`, {
    workout: {
      id,
      rev: 1,
      deletedAt: deleted ? at(day, "19:00") : null,
      localDate: day,
      startedAt: at(day, "17:00"),
      endedAt: end === null ? null : at(day, end),
      name: "Upper body",
      kind,
      routineId: null,
      result: null,
      note: null,
    },
    exercises: [],
    sets: [],
  });
  expect(answer.status, await answer.clone().text()).toBe(200);
  return id;
}

/** Logs `kcal` of food on each day of a range straight into the table, so Trends has a row each day. */
async function food(who: MemberActorName, from: string, n: number, kcal: number) {
  const types = MealTypesResponse.parse(await (await as(who, "GET", "/meal-types")).json());
  const typeId = types.mealTypes[0]?.id ?? "";
  const now = new Date().toISOString();
  await env.DB.batch(
    Array.from({ length: n }, (_, i) =>
      env.DB.prepare(
        `INSERT INTO diary_entries (id, member_id, local_date, meal_type_id, sort, quantity, unit_label,
           factor, name, basis, energy_kcal, logged_at, version, created_at, updated_at)
         VALUES (?, ?, ?, ?, 0, 1, 'g', 1, 'Seeded', '{"basis":{"amount":1,"unit":"g"},"nutrients":{"energy":0},"portions":[]}', ?, ?, 1, ?, ?)`,
      ).bind(newId(), cast[who].id, addDays(from, i), typeId, kcal, now, now, now),
    ),
  );
}

async function day(who: MemberActorName, date: string) {
  const answer = await as(who, "GET", `/days/${date}`);
  expect(answer.status).toBe(200);
  return DayResponse.parse(await answer.json());
}

async function calculated(who: MemberActorName, date: string) {
  const answer = await day(who, date);
  const calc = answer.goal.energy.calculation;
  if (calc.kind !== "calculated") throw new Error("expected a calculation");
  return { target: answer.goal.energy.target, calc };
}

/** The strength workout's estimate at 80 kg for an hour, from the shared table. */
const HOUR_OF_STRENGTH = workoutEnergy({ kind: "strength", durationS: 3600 }, 80) ?? 0;

let ride: string;
let lifted: string;

beforeAll(async () => {
  cast = await seedCast("exercise-target");
  await profile("owner");
  await profile("otherMember");
  // The owner adds half of each day's exercise from START.
  expect((await settings("owner", { exercise: "half" })).status).toBe(201);
  // On DAY: a 300 kcal ride the member typed, a finished workout, an open one and a deleted one.
  ride = await typedActivity("owner", DAY, 300);
  lifted = await workout("owner", DAY, "18:00");
  await workout("owner", DAY, null);
  await workout("owner", DAY, "18:30", true);
  // The other member's own training on the same day, far from the owner's.
  await typedActivity("otherMember", DAY, 5000);
  await workout("otherMember", DAY, "20:00", false, "timed");
  expect((await settings("otherMember", { exercise: "all" })).status).toBe(201);
});

describe("the day view", () => {
  it("adds half of the day's activities and finished workouts, the member's own alone", async () => {
    const { target, calc } = await calculated("owner", DAY);
    expect(calc.exercise.items.map((item) => [item.id, item.source])).toEqual([
      [ride, "typed"],
      [lifted, "estimate"],
    ]);
    expect(calc.exercise.items[1]?.kcal).toBeCloseTo(HOUR_OF_STRENGTH, 9);
    expect(calc.exercise.totalKcal).toBeCloseTo(300 + HOUR_OF_STRENGTH, 9);
    // 2100 + (300 + the workout's estimate) ÷ 2.
    expect(target).toBeCloseTo(2100 + (300 + HOUR_OF_STRENGTH) / 2, 9);
  });

  it("gives another member's day nothing of the owner's", async () => {
    const { calc } = await calculated("otherMember", DAY);
    expect(calc.exercise.items.map((item) => item.kcal)).toEqual([
      5000,
      workoutEnergy({ kind: "timed", durationS: 3 * 3600 }, 80),
    ]);
    expect(calc.exercise.items.some((item) => item.id === ride || item.id === lifted)).toBe(false);
  });

  it("says nothing is logged on a day with no training", async () => {
    const { target, calc } = await calculated("owner", addDays(DAY, -1));
    expect(calc.exercise).toMatchObject({ setting: "half", items: [], addedKcal: 0 });
    expect(target).toBe(2100);
  });

  it("moves a past day's target when its training changes", async () => {
    const id = await typedActivity("owner", addDays(DAY, -2), 200);
    expect((await calculated("owner", addDays(DAY, -2))).target).toBe(2200);
    expect((await as("owner", "DELETE", `/activities/${id}`)).status).toBe(204);
    expect((await calculated("owner", addDays(DAY, -2))).target).toBe(2100);
  });

  it("does not change a preset's day from the weekly plan", async () => {
    // The admin, alone in this: all of the exercise, and a preset on DAY's weekday.
    await profile("admin");
    expect((await settings("admin", { exercise: "all" })).status).toBe(201);
    await typedActivity("admin", DAY, 400);
    await typedActivity("admin", addDays(DAY, -7), 400);
    const presetId = newId();
    const made = await as("admin", "PUT", `/goal-presets/${presetId}`, {
      versionId: newId(),
      effectiveFrom: DAY,
      name: "Long day",
      values: NEW_MEMBER_GOAL,
    });
    expect(made.status).toBe(201);
    const days = Object.fromEntries(
      WEEKDAYS.map((d) => [d, d === weekdayOf(DAY) ? presetId : null]),
    );
    const plan = await as("admin", "PUT", "/weekly-plan", {
      id: newId(),
      effectiveFrom: DAY,
      startDate: DAY,
      days,
      active: true,
    });
    expect(plan.status).toBe(201);
    const onPreset = await calculated("admin", DAY);
    expect(onPreset.calc.exercise.notApplied).toBe("preset");
    expect(onPreset.target).toBe(2100);
    // The week before, the plan had not started: the usual goal, with the exercise.
    expect((await calculated("admin", addDays(DAY, -7))).target).toBe(2500);
  });
});

describe("calculation settings", () => {
  it("send the day's training, so the phone's breakdown is the day view's", async () => {
    const answer = await as("owner", "GET", `/calculation-settings?date=${DAY}`);
    expect(answer.status).toBe(200);
    const { calculation, inputs } = CalculationDayResponse.parse(await answer.json());
    expect(inputs.exercise.activities.map((a) => a.id)).toEqual([ride]);
    expect(inputs.exercise.workouts.map((w) => w.id)).toEqual([lifted]);
    const phone = energyTarget({
      day: DAY,
      birthDate: "1990-01-01",
      sex: "male",
      heightCm: 180,
      weightKg: 80,
      bodyFatPercent: null,
      settings: calculation?.settings ?? DEFAULT_CALCULATION_SETTINGS,
      adaptive: inputs.window,
      measuredResting: inputs.measuredResting,
      exercise: inputs.exercise,
    });
    expect(phone.target).toBe((await day("owner", DAY)).goal.energy.target);
  });

  it("send another member nothing of the owner's training", async () => {
    const answer = await as("otherMember", "GET", `/calculation-settings?date=${DAY}`);
    const { inputs } = CalculationDayResponse.parse(await answer.json());
    expect(inputs.exercise.activities.map((a) => a.energyKcal)).toEqual([5000]);
    expect(inputs.exercise.workouts.map((w) => w.kind)).toEqual(["timed"]);
  });

  it("refuse earning back with the adaptive figure", async () => {
    const answer = await settings("owner", { exercise: "half", expenditure: "adaptive" }, DAY);
    expect(answer.status).toBe(422);
    expect(await answer.json()).toMatchObject({ error: { code: "exercise_with_adaptive" } });
    // Choosing the adaptive figure sets exercise back in the same save, which is taken.
    const back = await settings(
      "owner",
      { exercise: "none", expenditure: "adaptive" },
      addDays(DAY, 30),
    );
    expect(back.status).toBe(201);
  });

  it("refuse a shift that does not add up to 0", async () => {
    const answer = await settings("owner", { weekdayShift: [10, 0, 0, 0, 0, 0, 0] }, DAY);
    expect(answer.status).toBe(400);
  });

  it("refuse the shift under 18, and take earning back", async () => {
    // The install owner is the member under 18 here.
    await profile("installOwner", "2012-01-01");
    const shift = await settings("installOwner", {
      formula: "oxford",
      weekdayShift: [-5, -5, 10, 0, 0, 0, 0],
    });
    expect(shift.status).toBe(422);
    expect(await shift.json()).toMatchObject({ error: { code: "not_offered" }, fields: ["shift"] });
    const back = await settings("installOwner", { formula: "oxford", exercise: "all" });
    expect(back.status).toBe(201);
  });
});

describe("Trends", () => {
  it("gives each day the day view's own goal, with exercise and a shift", async () => {
    const from = addDays(DAY, -3);
    const to = addDays(DAY, 3);
    // From two days before DAY: half the exercise, and Wednesday 10% higher.
    expect(
      (
        await settings(
          "owner",
          { exercise: "half", weekdayShift: [-5, -5, 10, 0, 0, 0, 0] },
          addDays(DAY, -2),
        )
      ).status,
    ).toBe(201);
    await food("owner", from, 7, 1800);
    await typedActivity("owner", addDays(DAY, 1), 150);
    const answer = await as("owner", "GET", `/trends/energy?from=${from}&to=${to}`);
    expect(answer.status).toBe(200);
    const trend = EnergyTrendResponse.parse(await answer.json());
    expect(trend.days).toHaveLength(7);
    for (const row of trend.days) {
      expect(row.goalKcal, row.date).toBe((await day("owner", row.date)).goal.energy.target);
    }
    // Wednesday: 2100 + 210 + half of its exercise.
    const wednesday = trend.days.find((row) => row.date === DAY);
    expect(wednesday?.goalKcal).toBeCloseTo(2100 + 210 + (300 + HOUR_OF_STRENGTH) / 2, 9);
  });

  it("gives another member's days nothing of the owner's training", async () => {
    await food("otherMember", DAY, 1, 1800);
    const answer = await as("otherMember", "GET", `/trends/energy?from=${DAY}&to=${DAY}`);
    const trend = EnergyTrendResponse.parse(await answer.json());
    const own = 2100 + 5000 + (workoutEnergy({ kind: "timed", durationS: 3 * 3600 }, 80) ?? 0);
    expect(trend.days[0]?.goalKcal).toBeCloseTo(own, 9);
  });
});
