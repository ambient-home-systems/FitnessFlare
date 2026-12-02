import {
  addDays,
  DayResponse,
  DEFAULT_CALCULATION_SETTINGS,
  ErrorBody,
  FoodResponse,
  GoalPresetResponse,
  GoalPresetsResponse,
  type GoalValues,
  LIMITS,
  MealTypesResponse,
  NEW_MEMBER_GOAL,
  newId,
  WEEKDAYS,
  weekdayOf,
} from "@fitnessflare/schema";
import { beforeAll, describe, expect, it } from "vitest";
import { type Cast, type MemberActorName, seedCast } from "../matrix/cast";
import { asMember } from "../matrix/request";

// T1.14's acceptance checks: the goal for a day follows the order of
// implementation plan §6.2 (a day's own goal, then the weekly plan's preset,
// then the usual goal in force); a settings change today leaves yesterday's
// target as it was; a custom nutrient can be given a goal and appears in
// totals. The matrix covers who may reach which row. The tests share a cast,
// and each uses days of its own.

let cast: Cast;
const as = (
  who: MemberActorName,
  method: string,
  path: string,
  body?: unknown,
  options: { readOnly?: boolean } = {},
) => asMember(cast[who].email, method, `/profiles/me${path}`, body, options);

const code = async (response: Response) => ErrorBody.parse(await response.json()).error.code;

async function day(who: MemberActorName, date: string) {
  const answer = await as(who, "GET", `/days/${date}`);
  expect(answer.status).toBe(200);
  return DayResponse.parse(await answer.json());
}

const typed = (kcal: number, more: Partial<GoalValues> = {}): GoalValues => ({
  ...NEW_MEMBER_GOAL,
  energy: { kind: "typed", kcal },
  ...more,
});

async function usual(who: MemberActorName, from: string, values: GoalValues, presetId = null) {
  const answer = await as(who, "PUT", "/goal", {
    id: newId(),
    effectiveFrom: from,
    presetId,
    values,
  });
  expect(answer.status).toBe(201);
}

async function preset(who: MemberActorName, from: string, name: string, values: GoalValues) {
  const id = newId();
  const answer = await as(who, "PUT", `/goal-presets/${id}`, {
    versionId: newId(),
    effectiveFrom: from,
    name,
    values,
  });
  expect(answer.status).toBe(201);
  return GoalPresetResponse.parse(await answer.json()).preset;
}

/** A plan from `from` giving `presetId` to the weekday of `on`, and the usual goal to the rest. */
async function plan(
  who: MemberActorName,
  from: string,
  on: string,
  presetId: string,
  active = true,
) {
  const days = Object.fromEntries(WEEKDAYS.map((d) => [d, d === weekdayOf(on) ? presetId : null]));
  const answer = await as(who, "PUT", "/weekly-plan", {
    id: newId(),
    effectiveFrom: from,
    startDate: from,
    days,
    active,
  });
  expect(answer.status).toBe(201);
}

beforeAll(async () => {
  cast = await seedCast("goals");
});

describe("the goal for a day", () => {
  const start = "2026-03-02";

  it("is a new member's until one is saved: Calculated, 20 / 50 / 30, no water", async () => {
    // Before anything is saved: the admin's first goal is from `start`.
    const today = await day("admin", addDays(start, -30));
    expect(today.goal.values).toEqual(NEW_MEMBER_GOAL);
    expect(today.goal.source).toEqual({ kind: "usual", since: null });
    // No profile: no target, and the missing inputs named.
    expect(today.goal.energy.target).toBeNull();
    expect(today.goal.energy.calculation).toMatchObject({ kind: "missing" });
    expect(today.goal.macros).toBeNull();
  });

  it("is the day's own goal, then the plan's preset, then the usual goal in force", async () => {
    const who = "admin";
    await usual(who, start, typed(2000));
    const training = await preset(who, start, "Training day", typed(2600));
    const planned = addDays(start, 8);
    await plan(who, addDays(start, 7), planned, training.id);

    // Before the plan starts, and on a weekday it leaves to the usual goal.
    expect((await day(who, addDays(start, 1))).goal.source).toEqual({
      kind: "usual",
      since: start,
    });
    expect((await day(who, addDays(planned, 1))).goal.energy.target).toBe(2000);

    // The plan's day.
    const weekly = await day(who, planned);
    expect(weekly.goal.source).toEqual({
      kind: "weekly",
      presetId: training.id,
      name: "Training day",
    });
    expect(weekly.goal.energy.target).toBe(2600);
    expect(weekly.goal.energy.setBy).toBe("typed");

    // A goal for that one day wins.
    const own = await as(who, "PUT", `/day-goals/${planned}`, { id: newId(), values: typed(1800) });
    expect(own.status).toBe(201);
    const set = await day(who, planned);
    expect(set.goal.source).toEqual({ kind: "day" });
    expect(set.goal.energy.target).toBe(1800);
    // A second one for the same day is answered with the one there.
    const second = await as(who, "PUT", `/day-goals/${planned}`, {
      id: newId(),
      values: typed(1700),
    });
    expect(second.status).toBe(409);

    // Removing it gives the day back to the plan.
    expect((await as(who, "DELETE", `/day-goals/${planned}`)).status).toBe(204);
    expect((await day(who, planned)).goal.energy.target).toBe(2600);
  });

  it("keeps earlier days when a preset is edited or deleted, or the plan turned off", async () => {
    const who = "installOwner";
    const from = "2026-04-06";
    await usual(who, from, typed(2100));
    const long = await preset(who, from, "Long run", typed(2900));
    const first = addDays(from, 2);
    await plan(who, from, first, long.id);
    const second = addDays(first, 7);
    const third = addDays(second, 7);
    const fourth = addDays(third, 7);

    // Edited from the second week: the first keeps the old numbers.
    const edited = await as(who, "PUT", `/goal-presets/${long.id}`, {
      versionId: newId(),
      effectiveFrom: second,
      name: "Long run",
      values: typed(3100),
    });
    expect(edited.status).toBe(201);
    expect((await day(who, first)).goal.energy.target).toBe(2900);
    expect((await day(who, second)).goal.energy.target).toBe(3100);

    // Deleted from the third week: that weekday goes back to the usual goal.
    expect((await as(who, "DELETE", `/goal-presets/${long.id}?date=${third}`)).status).toBe(204);
    expect((await day(who, third)).goal.source).toEqual({ kind: "usual", since: from });
    expect((await day(who, second)).goal.energy.target).toBe(3100);
    const presets = await as(who, "GET", `/goal-presets?date=${third}`);
    expect(GoalPresetsResponse.parse(await presets.json()).presets).toEqual([]);

    // A plan turned off from the fourth week leaves the weeks before as they were.
    const other = await preset(who, from, "Rest day", typed(1900));
    await plan(who, from, first, other.id);
    await plan(who, fourth, first, other.id, false);
    expect((await day(who, first)).goal.energy.target).toBe(1900);
    expect((await day(who, fourth)).goal.energy.target).toBe(2100);
  });

  it("refuses a plan day naming a preset the member does not have", async () => {
    const theirs = await preset("otherMember", "2026-05-04", "Theirs", typed(2000));
    const days = Object.fromEntries(WEEKDAYS.map((d) => [d, d === "monday" ? theirs.id : null]));
    const answer = await as("owner", "PUT", "/weekly-plan", {
      id: newId(),
      effectiveFrom: "2026-05-04",
      startDate: "2026-05-04",
      days,
      active: true,
    });
    expect(answer.status).toBe(422);
    expect(await code(answer)).toBe("no_preset");
  });
});

describe("the energy target, dated", () => {
  it("leaves yesterday's target as it was when settings change today", async () => {
    const who = "owner";
    const yesterday = "2026-06-09";
    const today = "2026-06-10";
    // A man of 30, 80 kg, 180 cm: Mifflin-St Jeor 1,780; mostly sitting, 2,136.
    expect(
      (
        await as(who, "PUT", "/profile", {
          id: newId(),
          effectiveFrom: yesterday,
          birthDate: "1996-01-15",
          sex: "male",
          heightCm: 180,
          goalWeightKg: null,
        })
      ).status,
    ).toBe(201);
    await as(who, "POST", "/weight-entries", { id: newId(), localDate: yesterday, weightKg: 80 });
    const before = await day(who, yesterday);
    expect(before.goal.energy.target).toBe(2136);
    expect(before.goal.energy.setBy).toBe("goal");
    // 20 / 50 / 30 of 2,136 at 4, 4 and 9 kcal a gram.
    expect(before.goal.macros?.protein).toBeCloseTo((2136 * 0.2) / 4, 9);
    expect(before.goal.macros?.carbs).toBeCloseTo((2136 * 0.5) / 4, 9);
    expect(before.goal.macros?.fat).toBeCloseTo((2136 * 0.3) / 9, 9);

    const saved = await as(who, "PUT", "/calculation-settings", {
      id: newId(),
      effectiveFrom: today,
      settings: { ...DEFAULT_CALCULATION_SETTINGS, activity: "active", mode: "loseGently" },
    });
    expect(saved.status).toBe(201);
    // A new weight today too: yesterday keeps its own.
    await as(who, "POST", "/weight-entries", { id: newId(), localDate: today, weightKg: 70 });

    expect((await day(who, yesterday)).goal.energy.target).toBe(2136);
    // 10 × 70 + 1125 − 150 + 5 = 1680; × 1.55 = 2604; less 10% = 2343.6.
    expect((await day(who, today)).goal.energy.target).toBeCloseTo(2343.6, 9);
  });

  it("refuses settings not offered on a day the member is under 18", async () => {
    // A read-only credential writes nothing.
    const readOnly = await as(
      "installOwner",
      "PUT",
      "/calculation-settings",
      { id: newId(), effectiveFrom: "2026-07-01", settings: DEFAULT_CALCULATION_SETTINGS },
      { readOnly: true },
    );
    expect(readOnly.status).toBe(403);

    const young = "otherMember";
    await as(young, "PUT", "/profile", {
      id: newId(),
      effectiveFrom: "2026-07-01",
      birthDate: "2010-01-01",
      sex: "female",
      heightCm: 160,
      goalWeightKg: null,
    });
    const refused = await as(young, "PUT", "/calculation-settings", {
      id: newId(),
      effectiveFrom: "2026-07-01",
      settings: { ...DEFAULT_CALCULATION_SETTINGS, mode: "loseGently" },
    });
    expect(refused.status).toBe(422);
    const body = (await refused.json()) as { error: { code: string }; fields: string[] };
    expect(body.error.code).toBe("not_offered");
    expect(body.fields).toEqual(["formula", "mode"]);
    const allowed = await as(young, "PUT", "/calculation-settings", {
      id: newId(),
      effectiveFrom: "2026-07-01",
      settings: { ...DEFAULT_CALCULATION_SETTINGS, formula: "oxford", mode: "gainGently" },
    });
    expect(allowed.status).toBe(201);
  });
});

describe("custom nutrients", () => {
  it("can be given a goal, appear in totals, and are the member's alone", async () => {
    const who = "owner";
    const date = "2026-08-03";
    const made = await as(who, "POST", "/custom-nutrients", {
      id: newId(),
      name: "Choline",
      unit: "mg",
      sort: 0,
    });
    expect(made.status).toBe(201);
    const key = `custom:${((await made.json()) as { nutrient: { id: string } }).nutrient.id}`;

    // A household food stating it.
    const foodId = newId();
    const food = await as(who, "POST", "/foods", {
      id: foodId,
      name: "Eggs",
      brand: null,
      barcode: null,
      basis: { amount: 100, unit: "g" },
      nutrients: { energy: 143, protein: 12.6, [key]: 294 },
      portions: [],
      note: null,
      visibility: "household",
      source: "custom",
      sourceId: null,
    });
    expect(food.status).toBe(201);

    const types = MealTypesResponse.parse(
      await (await as(who, "GET", "/meal-types")).json(),
    ).mealTypes;
    const logged = await as(who, "POST", "/diary-entries", {
      id: newId(),
      localDate: date,
      mealTypeId: types[0]?.id,
      foodId,
      quantity: 50,
      measure: { kind: "unit", unit: "g" },
      note: null,
    });
    expect(logged.status).toBe(201);

    await usual(who, date, { ...NEW_MEMBER_GOAL, others: [{ key: key as never, amount: 425 }] });
    const today = await day(who, date);
    expect(today.totals[key as keyof typeof today.totals]).toBe(147);
    expect(today.goal.values.others).toEqual([{ key, amount: 425 }]);
    expect(today.customNutrients.map((n) => n.key)).toEqual([key]);

    // Another member sees the food without it, logs none of it, and cannot set a goal for it.
    const seen = FoodResponse.parse(
      await (await as("otherMember", "GET", `/foods/${foodId}`)).json(),
    );
    expect(Object.keys(seen.food.nutrients)).not.toContain(key);
    const theirTypes = MealTypesResponse.parse(
      await (await as("otherMember", "GET", "/meal-types")).json(),
    ).mealTypes;
    await as("otherMember", "POST", "/diary-entries", {
      id: newId(),
      localDate: date,
      mealTypeId: theirTypes[0]?.id,
      foodId,
      quantity: 50,
      measure: { kind: "unit", unit: "g" },
      note: null,
    });
    const theirs = await day("otherMember", date);
    expect(Object.keys(theirs.totals)).not.toContain(key);
    const refused = await as("otherMember", "PUT", "/goal", {
      id: newId(),
      effectiveFrom: date,
      presetId: null,
      values: { ...NEW_MEMBER_GOAL, others: [{ key, amount: 1 }] },
    });
    expect(refused.status).toBe(422);
    expect(await code(refused)).toBe("unknown_nutrient");
    const foreignFood = await as("otherMember", "POST", "/foods", {
      id: newId(),
      name: "Not theirs",
      brand: null,
      barcode: null,
      basis: { amount: 100, unit: "g" },
      nutrients: { energy: 1, [key]: 1 },
      portions: [],
      note: null,
      visibility: "private",
      source: "custom",
      sourceId: null,
    });
    expect(await code(foreignFood)).toBe("unknown_nutrient");

    // Deleted, it leaves Today and the goal; nothing stored is rewritten.
    const id = key.slice("custom:".length);
    expect((await as(who, "DELETE", `/custom-nutrients/${id}`)).status).toBe(204);
    const after = await day(who, date);
    expect(Object.keys(after.totals)).not.toContain(key);
    expect(after.goal.values.others).toEqual([]);
    expect(after.entries[0]?.totals.protein).toBeCloseTo(6.3, 9);
  });

  it("keeps at most 20 a member", async () => {
    const who = "installOwner";
    for (let i = 0; i < LIMITS.customNutrients; i++) {
      const made = await as(who, "POST", "/custom-nutrients", {
        id: newId(),
        name: `Nutrient ${i}`,
        unit: "ug",
        sort: i,
      });
      expect(made.status).toBe(201);
    }
    const over = await as(who, "POST", "/custom-nutrients", {
      id: newId(),
      name: "One more",
      unit: "g",
      sort: 99,
    });
    expect(over.status).toBe(422);
    expect(await code(over)).toBe("too_many");
  });
});

describe("goal checks", () => {
  it("refuses percentages that do not add to 100, and a preset past 20", async () => {
    const bad = await as("owner", "PUT", "/goal", {
      id: newId(),
      effectiveFrom: "2026-09-01",
      presetId: null,
      values: { ...NEW_MEMBER_GOAL, macros: { protein: 30, carbs: 50, fat: 30 } },
    });
    expect(bad.status).toBe(400);

    const who = "otherMember";
    const from = "2026-09-07";
    const have = (
      (await (await as(who, "GET", `/goal-presets?date=${from}`)).json()) as { presets: unknown[] }
    ).presets.length;
    for (let i = have; i < LIMITS.goalPresets; i++)
      await preset(who, from, `Preset ${i}`, NEW_MEMBER_GOAL);
    const over = await as(who, "PUT", `/goal-presets/${newId()}`, {
      versionId: newId(),
      effectiveFrom: from,
      name: "One more",
      values: NEW_MEMBER_GOAL,
    });
    expect(over.status).toBe(422);
    expect(await code(over)).toBe("too_many");
  });
});
