import { MealTypesResponse, newId, RecentFoodsResponse } from "@fitnessflare/schema";
import { beforeAll, describe, expect, it } from "vitest";
import { type Cast, seedCast } from "../matrix/cast";
import { asMember } from "../matrix/request";

// Recent foods (T1.8, with the logged time added for Add food's Recent list
// in T1.16): the foods a member logged in the 30 days to the client's today,
// most recent first, each with the amount last logged and when.

let cast: Cast;
const owner = (method: string, path: string, body?: unknown) =>
  asMember(cast.owner.email, method, `/profiles/me${path}`, body);

let breakfast: string;

async function makeFood(name: string) {
  const id = newId();
  const made = await owner("POST", "/foods", {
    id,
    name,
    brand: null,
    barcode: null,
    basis: { amount: 100, unit: "g" },
    nutrients: { energy: 100 },
    portions: [],
    note: null,
    visibility: "private",
    source: "custom",
    sourceId: null,
  });
  expect(made.status).toBe(201);
  return id;
}

async function log(foodId: string, localDate: string, quantity: number) {
  const response = await owner("POST", "/diary-entries", {
    id: newId(),
    localDate,
    mealTypeId: breakfast,
    foodId,
    quantity,
    measure: { kind: "unit", unit: "g" },
  });
  expect(response.status).toBe(201);
  return ((await response.json()) as { entry: { loggedAt: string } }).entry.loggedAt;
}

beforeAll(async () => {
  cast = await seedCast("recent-foods");
  const types = MealTypesResponse.parse(await (await owner("GET", "/meal-types")).json()).mealTypes;
  breakfast = types.find((t) => t.systemKey === "breakfast")?.id ?? "";
});

describe("recent foods", () => {
  it("lists the foods logged in 30 days, newest first, with the amount last logged and when", async () => {
    const rice = await makeFood("Rice");
    const apple = await makeFood("Apple");
    const old = await makeFood("Old cracker");
    await log(old, "2026-10-01", 30);
    await log(rice, "2026-11-20", 150);
    const riceAt = await log(rice, "2026-11-21", 200);
    const appleAt = await log(apple, "2026-11-22", 120);

    const recent = RecentFoodsResponse.parse(
      await (await owner("GET", "/foods/recent?today=2026-11-28")).json(),
    ).foods;
    expect(recent.map((r) => r.food.name)).toEqual(["Apple", "Rice"]);
    expect(recent[0]?.last).toEqual({
      quantity: 120,
      measure: { kind: "unit", unit: "g" },
      loggedAt: appleAt,
    });
    expect(recent[1]?.last).toMatchObject({ quantity: 200, loggedAt: riceAt });
  });
});
