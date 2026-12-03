import { env } from "cloudflare:workers";
import {
  CopyDayResponse,
  DayResponse,
  DiaryEntryResponse,
  ErrorBody,
  MealTypesResponse,
  newId,
} from "@fitnessflare/schema";
import { beforeAll, describe, expect, it } from "vitest";
import { appBindings, dayView, openProfile } from "../../src/data";
import { type Cast, seedCast } from "../matrix/cast";
import { asMember } from "../matrix/request";

// T1.10's acceptance checks: an entry keeps its totals when its food is
// edited or deleted; changing the quantity recomputes from the entry's own
// snapshot; the day view is at most two batches; copying a day is one batch
// and safe to repeat; deleting a meal type that is in use. The tests share
// one cast and run in order.

let cast: Cast;
const as = (method: string, path: string, body?: unknown, headers?: Record<string, string>) =>
  asMember(cast.owner.email, method, `/profiles/me${path}`, body, { headers });

const DAY = "2026-11-30";
const foodId = newId();
/** The food `log()` logs; the meal type tests make one of their own, since an earlier test deletes this one. */
let logging = foodId;
let breakfast: string;
let lunch: string;

async function log(fields: Record<string, unknown> = {}) {
  const response = await as("POST", "/diary-entries", {
    id: newId(),
    localDate: DAY,
    mealTypeId: breakfast,
    foodId: logging,
    quantity: 60,
    measure: { kind: "unit", unit: "g" },
    ...fields,
  });
  expect(response.status).toBe(201);
  return DiaryEntryResponse.parse(await response.json()).entry;
}

async function makeFood(id: string) {
  const made = await as("POST", "/foods", {
    id,
    name: "Porridge oats",
    brand: null,
    barcode: null,
    basis: { amount: 100, unit: "g" },
    nutrients: { energy: 380, protein: 13, fiber: 10 },
    portions: [{ id: newId(), name: "bowl", plural: "bowls", size: 45, isDefault: true }],
    note: null,
    visibility: "household",
    source: "custom",
    sourceId: null,
  });
  expect(made.status).toBe(201);
}

beforeAll(async () => {
  cast = await seedCast("diary");
  await makeFood(foodId);
  const types = MealTypesResponse.parse(await (await as("GET", "/meal-types")).json()).mealTypes;
  breakfast = types.find((t) => t.systemKey === "breakfast")?.id ?? "";
  lunch = types.find((t) => t.systemKey === "lunch")?.id ?? "";
});

describe("meal types", () => {
  it("are the four built-in ones for a new member, made once", async () => {
    const again = MealTypesResponse.parse(await (await as("GET", "/meal-types")).json()).mealTypes;
    expect(again.map((t) => [t.name, t.defaultTime])).toEqual([
      ["Breakfast", "06:00"],
      ["Lunch", "11:00"],
      ["Dinner", "17:00"],
      ["Snack", null],
    ]);
  });

  it("a built-in one cannot be renamed or deleted", async () => {
    expect(
      (await as("PATCH", `/meal-types/${breakfast}`, { version: 1, name: "Brekkie" })).status,
    ).toBe(409);
    expect((await as("DELETE", `/meal-types/${breakfast}`)).status).toBe(409);
    expect(
      (await as("PATCH", `/meal-types/${breakfast}`, { version: 1, hidden: true })).status,
    ).toBe(200);
  });
});

describe("an entry", () => {
  it("is a snapshot: editing or deleting its food changes nothing logged", async () => {
    const entry = await log();
    expect(entry.totals).toEqual({ energy: 228, protein: 7.8, fiber: 6 });

    const { food } = (await (await as("GET", `/foods/${foodId}`)).json()) as {
      food: { version: number };
    };
    const edited = await as("PUT", `/foods/${foodId}`, {
      version: food.version,
      name: "Porridge oats, jumbo",
      brand: null,
      barcode: null,
      basis: { amount: 100, unit: "g" },
      nutrients: { energy: 999, protein: 1 },
      portions: [],
      note: null,
      visibility: "household",
    });
    expect(edited.status).toBe(200);

    const after = DiaryEntryResponse.parse(
      await (
        await as("PATCH", `/diary-entries/${entry.id}`, {
          version: 1,
          note: "after the food changed",
        })
      ).json(),
    ).entry;
    expect(after.name).toBe("Porridge oats");
    expect(after.totals).toEqual(entry.totals);
  });

  it("keeps each portion's plural in its snapshot, and one logged before plurals reads with the guess", async () => {
    // A day of its own, so the day tests below see none of this.
    // A food of its own too: the test above took this one's portions away.
    const fresh = newId();
    await makeFood(fresh);
    const entry = await log({ localDate: "2026-11-01", foodId: fresh });
    expect(entry.snapshot.portions[0]).toMatchObject({ name: "bowl", plural: "bowls" });
    // As an entry logged before T1.6 was stored: no plural anywhere.
    await env.DB.prepare("UPDATE diary_entries SET basis = ? WHERE id = ?")
      .bind(
        JSON.stringify({
          basis: { amount: 1, unit: "count", label: "oatcake" },
          nutrients: { energy: 45 },
          portions: [{ id: newId(), name: "packet", size: 10, isDefault: false }],
        }),
        entry.id,
      )
      .run();
    const read = JSON.stringify(await (await as("GET", "/days/2026-11-01")).json());
    expect(read).toContain('"plural":"oatcakes"');
    expect(read).toContain('"plural":"packets"');
  });

  it("recomputes from its own snapshot when the quantity or the measure changes", async () => {
    const entry = await log();
    const doubled = DiaryEntryResponse.parse(
      await (await as("PATCH", `/diary-entries/${entry.id}`, { version: 1, quantity: 120 })).json(),
    ).entry;
    // From the entry's own snapshot, whatever the food says now.
    const perGram = (entry.snapshot.nutrients.energy ?? 0) / 100;
    expect(doubled.totals.energy).toBeCloseTo(120 * perGram);
    const ounce = DiaryEntryResponse.parse(
      await (
        await as("PATCH", `/diary-entries/${entry.id}`, {
          version: 2,
          quantity: 1,
          measure: { kind: "unit", unit: "oz" },
        })
      ).json(),
    ).entry;
    expect(ounce.totals.energy).toBeCloseTo(28.349523125 * perGram);
  });

  it("refuses a measure that does not fit the food: mass never becomes volume", async () => {
    const response = await as("POST", "/diary-entries", {
      id: newId(),
      localDate: DAY,
      mealTypeId: breakfast,
      foodId,
      quantity: 1,
      measure: { kind: "unit", unit: "cup" },
    });
    expect(response.status).toBe(422);
    expect(ErrorBody.parse(await response.json()).error.code).toBe("bad_measure");
  });

  it("keeps its totals when its food is deleted", async () => {
    const entry = await log();
    expect((await as("DELETE", `/foods/${foodId}`)).status).toBe(204);
    const day = DayResponse.parse(await (await as("GET", `/days/${DAY}`)).json());
    const kept = day.entries.find((e) => e.id === entry.id);
    expect(kept?.foodId).toBeNull();
    expect(kept?.totals).toEqual(entry.totals);
  });
});

describe("the day", () => {
  it("is read in at most two batches", async () => {
    let roundTrips = 0;
    const counted = new Proxy(env.DB, {
      get(target, key, receiver) {
        const value = Reflect.get(target, key, receiver);
        if (key === "batch") {
          return (...args: unknown[]) => {
            roundTrips += 1;
            return (value as (...a: unknown[]) => unknown).apply(target, args);
          };
        }
        if (key === "prepare") {
          return (query: string) => {
            const statement = target.prepare(query);
            return new Proxy(statement, {
              get(s, k, r) {
                const v = Reflect.get(s, k, r);
                if (typeof v !== "function") return v;
                return (...a: unknown[]) => {
                  const result = (v as (...x: unknown[]) => unknown).apply(s, a);
                  if (["all", "raw", "first", "run"].includes(String(k))) roundTrips += 1;
                  return result;
                };
              },
            });
          };
        }
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    const database = appBindings({ ...env, DB: counted } as typeof env).database;
    // A member reading a day for the first time: the four meal types are made too.
    const fresh = await seedCast("day_batches");
    const scope = await openProfile(database, fresh.owner.actor, "me");
    roundTrips = 0;
    const day = await dayView(scope, DAY);
    expect(day.mealTypes).toHaveLength(4);
    expect(roundTrips).toBeLessThanOrEqual(2);
    roundTrips = 0;
    await dayView(scope, DAY);
    expect(roundTrips).toBe(1);
  });

  it("totals every nutrient the entries state, and the water", async () => {
    const day = DayResponse.parse(await (await as("GET", `/days/${DAY}`)).json());
    const energy = day.entries.reduce((sum, e) => sum + (e.totals.energy ?? 0), 0);
    expect(day.totals.energy).toBeCloseTo(energy);
    expect(day.water).toEqual({ entries: [], totalMl: 0, containers: [] });
  });
});

describe("copying a day", () => {
  it("adds the entries, with their notes, once however often it is sent", async () => {
    const before = DayResponse.parse(await (await as("GET", `/days/${DAY}`)).json()).entries;
    const key = newId();
    const copy = () =>
      as("POST", "/days/2026-12-01/copy", { from: DAY }, { "Idempotency-Key": key });
    const first = CopyDayResponse.parse(await (await copy()).json()).entries;
    const again = CopyDayResponse.parse(await (await copy()).json()).entries;

    expect(first).toHaveLength(before.length);
    expect(again.map((e) => e.id)).toEqual(first.map((e) => e.id));
    expect(first.map((e) => e.note)).toEqual(before.map((e) => e.note));
    const next = DayResponse.parse(await (await as("GET", "/days/2026-12-01")).json()).entries;
    expect(next).toHaveLength(before.length);
  });

  it("copies only the meals asked for, and needs an Idempotency-Key", async () => {
    const response = await as(
      "POST",
      "/days/2026-12-02/copy",
      { from: DAY, mealTypeIds: [lunch] },
      {
        "Idempotency-Key": newId(),
      },
    );
    expect(CopyDayResponse.parse(await response.json()).entries).toEqual([]);
    expect((await as("POST", "/days/2026-12-02/copy", { from: DAY })).status).toBe(400);
  });
});

describe("deleting a meal type that is in use", () => {
  beforeAll(async () => {
    logging = newId();
    await makeFood(logging);
  });

  it("says how many entries it has, then moves them, keeping every entry and its numbers", async () => {
    const id = newId();
    await as("POST", "/meal-types", { id, name: "Pre-workout", defaultTime: "16:00", sort: 5 });
    const before = await as("GET", `/meal-types/${id}/entries`);
    expect(await before.json()).toEqual({ entries: 0 });
    const entry = await log({ mealTypeId: id });
    // Asked before the question is drawn, so it can say how many.
    expect(await (await as("GET", `/meal-types/${id}/entries`)).json()).toEqual({ entries: 1 });
    expect((await as("GET", `/meal-types/${newId()}/entries`)).status).toBe(404);

    const refused = await as("DELETE", `/meal-types/${id}`);
    expect(refused.status).toBe(409);
    expect(await refused.json()).toMatchObject({ error: { code: "in_use" }, entries: 1 });

    expect((await as("DELETE", `/meal-types/${id}?entries=move&to=${lunch}`)).status).toBe(204);
    const day = DayResponse.parse(await (await as("GET", `/days/${DAY}`)).json());
    const moved = day.entries.find((e) => e.id === entry.id);
    expect(moved?.mealTypeId).toBe(lunch);
    expect(moved?.totals).toEqual(entry.totals);
    expect(day.mealTypes.map((t) => t.id)).not.toContain(id);
  });

  it("or deletes them too", async () => {
    const id = newId();
    await as("POST", "/meal-types", { id, name: "Supper", defaultTime: null, sort: 6 });
    const entry = await log({ mealTypeId: id });
    expect((await as("DELETE", `/meal-types/${id}?entries=delete`)).status).toBe(204);
    const day = DayResponse.parse(await (await as("GET", `/days/${DAY}`)).json());
    expect(day.entries.map((e) => e.id)).not.toContain(entry.id);
  });
});
