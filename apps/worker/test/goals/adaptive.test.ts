import { env } from "cloudflare:workers";
import {
  addDays,
  CalculationDayResponse,
  DayResponse,
  DEFAULT_CALCULATION_SETTINGS,
  EnergyTrendResponse,
  ErrorBody,
  MealTypesResponse,
  newId,
} from "@fitnessflare/schema";
import { beforeAll, describe, expect, it } from "vitest";
import { type Cast, type MemberActorName, seedCast } from "../matrix/cast";
import { asMember } from "../matrix/request";

// The adaptive target on the server (T2.16, Phase 2 plan §9): the day view
// reads the 28 days before a day in its batch and hands them to
// `energyTarget()`; a past day's figure does not move when a later day is
// logged; Trends gives each day the same goal as the day view; under 18 it
// is refused; and the aggregate it reads is the member's own (its matrix
// case: another member's entries are not counted).

let cast: Cast;
const as = (who: MemberActorName, method: string, path: string, body?: unknown) =>
  asMember(cast[who].email, method, `/profiles/me${path}`, body);

async function day(who: MemberActorName, date: string) {
  const answer = await as(who, "GET", `/days/${date}`);
  expect(answer.status).toBe(200);
  return DayResponse.parse(await answer.json());
}

function calculated(answer: DayResponse) {
  const calc = answer.goal.energy.calculation;
  if (calc.kind !== "calculated") throw new Error("expected a calculation");
  return calc;
}

/** Logs `kcal` on each of `n` days from `from`, and a weight every other day, straight into the tables. */
async function seedHistory(
  who: MemberActorName,
  from: string,
  n: number,
  kcal: number,
  kg: (i: number) => number,
) {
  const types = MealTypesResponse.parse(await (await as(who, "GET", "/meal-types")).json());
  const typeId = types.mealTypes[0]?.id ?? "";
  const at = new Date().toISOString();
  const statements: D1PreparedStatement[] = [];
  for (let i = 0; i < n; i++) {
    const date = addDays(from, i);
    statements.push(
      env.DB.prepare(
        `INSERT INTO diary_entries (id, member_id, local_date, meal_type_id, sort, quantity, unit_label,
           factor, name, basis, energy_kcal, logged_at, version, created_at, updated_at)
         VALUES (?, ?, ?, ?, 0, 1, 'g', 1, 'Seeded', '{"basis":{"amount":1,"unit":"g"},"nutrients":{"energy":0},"portions":[]}', ?, ?, 1, ?, ?)`,
      ).bind(newId(), cast[who].id, date, typeId, kcal, at, at, at),
    );
    if (i % 2 === 0) {
      statements.push(
        env.DB.prepare(
          `INSERT INTO weight_entries (id, member_id, local_date, weight_kg, logged_at, version, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
        ).bind(newId(), cast[who].id, date, kg(i), at, at, at),
      );
    }
  }
  await env.DB.batch(statements);
}

async function profile(who: MemberActorName, from: string, birthDate: string) {
  const answer = await as(who, "PUT", "/profile", {
    id: newId(),
    effectiveFrom: from,
    birthDate,
    sex: "male",
    heightCm: 180,
    goalWeightKg: null,
  });
  expect(answer.status).toBe(201);
}

async function chooseAdaptive(who: MemberActorName, from: string) {
  return await as(who, "PUT", "/calculation-settings", {
    id: newId(),
    effectiveFrom: from,
    settings: { ...DEFAULT_CALCULATION_SETTINGS, expenditure: "adaptive" },
  });
}

const START = "2026-03-01";
/** The day after 28 days of history. */
const DAY = addDays(START, 28);

beforeAll(async () => {
  cast = await seedCast("adaptive");
  await profile("owner", START, "1990-01-01");
  // A steady loss of 0.1 kg a day on 2,000 kcal: the estimate is 2,770.
  await seedHistory("owner", START, 28, 2000, (i) => 85 - 0.1 * i);
  // The other member's own history, far from the owner's, on the same days.
  await profile("otherMember", START, "1990-01-01");
  await seedHistory("otherMember", START, 28, 5000, () => 60);
  expect((await chooseAdaptive("owner", START)).status).toBe(201);
});

describe("calculation settings send the day's inputs (T2.21)", () => {
  it("gives the 28 days before the day, the member's own alone, so the phone's breakdown is the day view's", async () => {
    const answer = await as("owner", "GET", `/calculation-settings?date=${DAY}`);
    expect(answer.status).toBe(200);
    const { calculation, inputs } = CalculationDayResponse.parse(await answer.json());
    expect(calculation?.settings.expenditure).toBe("adaptive");
    expect(inputs.window.days).toHaveLength(28);
    expect(inputs.window.days.every((d) => d.kcal === 2000)).toBe(true);
    expect(inputs.window.weights).toHaveLength(14);
    expect(inputs.window.weights.every((w) => w.kg > 60)).toBe(true);
    expect(inputs.measuredResting).toBeNull();
    // The same figure as the day view's, from the same inputs.
    const calc = calculated(await day("owner", DAY));
    const adaptive = calc.adaptive;
    if (adaptive?.kind !== "estimate") throw new Error("expected an estimate");
    const mean = inputs.window.days.reduce((sum, d) => sum + d.kcal, 0) / inputs.window.days.length;
    expect(mean).toBe(adaptive.meanKcal);
  });

  it("gives another member's day nothing of the owner's", async () => {
    const answer = await as("otherMember", "GET", `/calculation-settings?date=${DAY}`);
    const { inputs } = CalculationDayResponse.parse(await answer.json());
    expect(inputs.window.days.every((d) => d.kcal === 5000)).toBe(true);
    expect(inputs.window.weights.every((w) => w.kg === 60)).toBe(true);
  });
});

describe("the adaptive target in the day view", () => {
  it("reads the 28 days before the day, the member's own alone", async () => {
    const calc = calculated(await day("owner", DAY));
    const adaptive = calc.adaptive;
    if (adaptive?.kind !== "estimate") throw new Error("expected an estimate");
    expect(adaptive.have).toEqual({ days: 28, weights: 14, spanDays: 26 });
    // Only the owner's 2,000 a day: the other member's 5,000 is not counted.
    expect(adaptive.meanKcal).toBe(2000);
    expect(adaptive.kgPerWeek).toBeCloseTo(-0.7, 9);
    expect(adaptive.estimateKcal).toBeCloseTo(2770, 6);
    expect(calc.expenditure).toBe(adaptive.usedKcal);
  });

  it("says there is not enough to go on early in the history", async () => {
    const calc = calculated(await day("owner", addDays(START, 10)));
    expect(calc.adaptive?.kind).toBe("notEnough");
    expect(calc.expenditure).toBe(calc.activity.kcal);
  });

  it("does not move a past day's figure when a later day is logged", async () => {
    const before = (await day("owner", DAY)).goal.energy.target;
    const types = MealTypesResponse.parse(await (await as("owner", "GET", "/meal-types")).json());
    const food = newId();
    expect(
      (
        await as("owner", "POST", "/foods", {
          id: food,
          name: "Feast",
          brand: null,
          barcode: null,
          basis: { amount: 100, unit: "g" },
          nutrients: { energy: 1000 },
          portions: [],
          note: null,
          visibility: "private",
          source: "custom",
          sourceId: null,
        })
      ).status,
    ).toBe(201);
    for (const date of [DAY, addDays(DAY, 1)]) {
      const logged = await as("owner", "POST", "/diary-entries", {
        id: newId(),
        localDate: date,
        mealTypeId: types.mealTypes[0]?.id,
        foodId: food,
        quantity: 900,
        measure: { kind: "unit", unit: "g" },
      });
      expect(logged.status).toBe(201);
    }
    expect((await day("owner", DAY)).goal.energy.target).toBe(before);
  });

  it("gives each day of Trends the day view's own goal", async () => {
    const from = addDays(START, 20);
    const to = addDays(DAY, 1);
    const answer = await as("owner", "GET", `/trends/energy?from=${from}&to=${to}`);
    expect(answer.status).toBe(200);
    const trend = EnergyTrendResponse.parse(await answer.json());
    for (const row of trend.days) {
      expect(row.goalKcal, row.date).toBe((await day("owner", row.date)).goal.energy.target);
    }
  });

  it("is refused on a day the member is under 18", async () => {
    await profile("admin", START, "2012-01-01");
    const refused = await chooseAdaptive("admin", START);
    expect(refused.status).toBe(422);
    const body = (await refused.json()) as { fields: string[] };
    expect(ErrorBody.parse(body).error.code).toBe("not_offered");
    expect(body.fields).toContain("expenditure");
  });
});
