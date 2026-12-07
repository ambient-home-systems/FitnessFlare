import { env } from "cloudflare:workers";
import {
  DayResponse,
  ErrorBody,
  FoodResponse,
  LogMealResponse,
  type Meal,
  MealResponse,
  MealsResponse,
  MealTypesResponse,
  newId,
  RecentMealsResponse,
} from "@fitnessflare/schema";
import { beforeAll, describe, expect, it } from "vitest";
import { type Cast, type MemberActorName, seedCast } from "../matrix/cast";
import { asMember } from "../matrix/request";

// T1.11's acceptance checks: a meal inside a meal logs every leaf once; a
// cycle and a fourth level are refused; logging is one batch with an
// idempotency key; editing a meal leaves logged entries alone; and the
// household rule for meals, as for foods. The matrix covers who may reach
// which row. The tests share one cast.

let cast: Cast;
const as = (
  who: MemberActorName,
  method: string,
  path: string,
  body?: unknown,
  headers?: Record<string, string>,
) => asMember(cast[who].email, method, `/profiles/me${path}`, body, { headers });

let breakfast: string;
let dinner: string;

async function food(
  who: MemberActorName,
  name: string,
  energy: number,
  visibility: "household" | "private" = "household",
) {
  const id = newId();
  const made = await as(who, "POST", "/foods", {
    id,
    name,
    brand: null,
    barcode: null,
    basis: { amount: 100, unit: "g" },
    nutrients: { energy, protein: 10 },
    portions: [{ id: newId(), name: "bowl", plural: "bowls", size: 50, isDefault: true }],
    note: null,
    visibility,
    source: "custom",
    sourceId: null,
  });
  expect(made.status).toBe(201);
  return id;
}

const foodItem = (foodId: string, grams: number) => ({
  id: newId(),
  kind: "food" as const,
  foodId,
  quantity: grams,
  measure: { kind: "unit" as const, unit: "g" as const },
});
const mealItem = (mealId: string, servings = 1) => ({
  id: newId(),
  kind: "meal" as const,
  mealId,
  quantity: servings,
});

async function meal(
  who: MemberActorName,
  name: string,
  items: unknown[],
  visibility: "household" | "private" = "household",
): Promise<Meal> {
  const made = await as(who, "POST", "/meals", {
    id: newId(),
    name,
    note: null,
    visibility,
    items,
  });
  expect(made.status).toBe(201);
  return MealResponse.parse(await made.json()).meal;
}

async function save(who: MemberActorName, current: Meal, change: Partial<Record<string, unknown>>) {
  return await as(who, "PUT", `/meals/${current.id}`, {
    version: current.version,
    name: current.name,
    note: current.note,
    visibility: current.visibility,
    items: current.items.map(({ id, kind, quantity, ...rest }) =>
      kind === "food"
        ? {
            id,
            kind,
            quantity,
            foodId: (rest as { foodId: string }).foodId,
            measure: (rest as { measure: unknown }).measure,
          }
        : { id, kind, quantity, mealId: (rest as { mealId: string }).mealId },
    ),
    ...change,
  });
}

async function log(
  who: MemberActorName,
  mealId: string,
  localDate: string,
  servings = 1,
  key: string | null = newId(),
) {
  return await as(
    who,
    "POST",
    `/meals/${mealId}/log`,
    { localDate, mealTypeId: who === "owner" ? dinner : breakfast, servings },
    key === null ? {} : { "Idempotency-Key": key },
  );
}

async function day(who: MemberActorName, date: string) {
  return DayResponse.parse(await (await as(who, "GET", `/days/${date}`)).json());
}

const code = async (response: Response) => ErrorBody.parse(await response.json()).error.code;

beforeAll(async () => {
  cast = await seedCast("meals");
  const types = MealTypesResponse.parse(
    await (await as("owner", "GET", "/meal-types")).json(),
  ).mealTypes;
  dinner = types.find((t) => t.systemKey === "dinner")?.id ?? "";
  const theirs = MealTypesResponse.parse(
    await (await as("otherMember", "GET", "/meal-types")).json(),
  ).mealTypes;
  breakfast = theirs.find((t) => t.systemKey === "breakfast")?.id ?? "";
});

describe("a meal inside a meal", () => {
  it("logs every food once, inner meals' included, each at its amount times the servings", async () => {
    const [rice, beans, salsa] = await Promise.all([
      food("owner", "Rice", 130),
      food("owner", "Black beans", 132),
      food("owner", "Salsa", 36),
    ]);
    const topping = await meal("owner", "Beans and salsa", [
      foodItem(beans, 80),
      foodItem(salsa, 30),
    ]);
    const bowl = await meal("owner", "Burrito bowl", [
      foodItem(rice, 150),
      mealItem(topping.id, 2),
    ]);
    expect(bowl.items[1]).toMatchObject({ kind: "meal", meal: { name: "Beans and salsa" } });

    const logged = await log("owner", bowl.id, "2026-11-20", 0.5);
    expect(logged.status).toBe(201);
    const { entries } = LogMealResponse.parse(await logged.json());
    expect(entries.map((e) => [e.name, e.quantity])).toEqual([
      ["Rice", 75],
      ["Black beans", 80],
      ["Salsa", 30],
    ]);
    expect(new Set(entries.map((e) => e.mealLogId)).size).toBe(1);
    expect(entries.every((e) => e.meal?.name === "Burrito bowl" && e.meal.servings === 0.5)).toBe(
      true,
    );
    expect(entries[0]?.totals.energy).toBeCloseTo(97.5);
    expect((await day("owner", "2026-11-20")).entries).toHaveLength(3);
  });
});

describe("copying a day", () => {
  it("keeps a logged meal one group, with a group of its own each time it is copied", async () => {
    const yogurt = await food("owner", "Yogurt", 60);
    const berries = await food("owner", "Berries", 50);
    const pot = await meal("owner", "Yogurt pot", [foodItem(yogurt, 150), foodItem(berries, 50)]);
    await log("owner", pot.id, "2026-11-10");
    for (const key of [newId(), newId()]) {
      const copied = await as(
        "owner",
        "POST",
        "/days/2026-11-11/copy",
        { from: "2026-11-10" },
        { "Idempotency-Key": key },
      );
      expect(copied.status).toBe(200);
    }
    const entries = (await day("owner", "2026-11-11")).entries;
    expect(entries).toHaveLength(4);
    expect(new Set(entries.map((e) => e.mealLogId)).size).toBe(2);
    expect(entries.every((e) => e.meal?.name === "Yogurt pot")).toBe(true);
    const source = (await day("owner", "2026-11-10")).entries[0]?.mealLogId;
    expect(entries.some((e) => e.mealLogId === source)).toBe(false);
  });
});

describe("the rules a meal keeps", () => {
  it("never holds itself, directly or through another meal", async () => {
    const oats = await food("owner", "Oats", 380);
    const inner = await meal("owner", "Inner", [foodItem(oats, 40)]);
    const outer = await meal("owner", "Outer", [mealItem(inner.id)]);

    const direct = await save("owner", outer, { items: [mealItem(outer.id)] });
    expect(direct.status).toBe(422);
    expect(await code(direct)).toBe("itself");
    const through = await save("owner", inner, { items: [mealItem(outer.id)] });
    expect(through.status).toBe(422);
    expect(await code(through)).toBe("itself");
  });

  it("refuses a fourth level, from below and from above", async () => {
    const oats = await food("owner", "Oats again", 380);
    const one = await meal("owner", "Level one", [foodItem(oats, 40)]);
    const two = await meal("owner", "Level two", [mealItem(one.id)]);
    const three = await meal("owner", "Level three", [mealItem(two.id)]);

    const four = await as("owner", "POST", "/meals", {
      id: newId(),
      name: "Level four",
      note: null,
      visibility: "household",
      items: [mealItem(three.id)],
    });
    expect(four.status).toBe(422);
    expect(await code(four)).toBe("depth");

    // Giving the innermost meal an inner meal of its own would make "Level three" four deep.
    const other = await meal("owner", "Side", [foodItem(oats, 10)]);
    const below = await save("owner", one, { items: [mealItem(other.id)] });
    expect(below.status).toBe(422);
    expect(await code(below)).toBe("depth");
  });

  it("refuses an item the member cannot see, and a measure that does not fit its food", async () => {
    const hidden = await food("otherMember", "Their private oats", 380, "private");
    const unseen = await as("owner", "POST", "/meals", {
      id: newId(),
      name: "Unseen",
      note: null,
      visibility: "household",
      items: [foodItem(hidden, 40)],
    });
    expect(await code(unseen)).toBe("no_item");

    const oats = await food("owner", "Oats by volume", 380);
    const volume = await as("owner", "POST", "/meals", {
      id: newId(),
      name: "Cup of oats",
      note: null,
      visibility: "household",
      items: [{ ...foodItem(oats, 1), measure: { kind: "unit", unit: "cup" } }],
    });
    expect(await code(volume)).toBe("bad_measure");
  });
});

describe("logging a meal", () => {
  it("is one batch with an idempotency key: sent twice, it logs once", async () => {
    const toast = await food("owner", "Toast", 260);
    const breakfastMeal = await meal("owner", "Toast and more toast", [
      foodItem(toast, 40),
      foodItem(toast, 40),
    ]);
    const key = newId();
    const first = LogMealResponse.parse(
      await (await log("owner", breakfastMeal.id, "2026-11-21", 1, key)).json(),
    );
    const again = await log("owner", breakfastMeal.id, "2026-11-21", 1, key);
    expect(again.status).toBe(201);
    expect(LogMealResponse.parse(await again.json()).entries.map((e) => e.id)).toEqual(
      first.entries.map((e) => e.id),
    );
    // The same food twice is two entries: one per item.
    expect((await day("owner", "2026-11-21")).entries).toHaveLength(2);

    const noKey = await log("owner", breakfastMeal.id, "2026-11-21", 1, null);
    expect(noKey.status).toBe(400);
    expect(await code(noKey)).toBe("idempotency_key_needed");
  });

  it("logs all or nothing: past the day's cap, no entry is added", async () => {
    const tea = await food("owner", "Tea", 2);
    const pot = await meal("owner", "Pot of tea", [foodItem(tea, 200), foodItem(tea, 200)]);
    const date = "2026-11-22";
    // 199 entries already: one more fits, two do not.
    for (let n = 0; n < 199; n++) {
      await env.DB.prepare(
        `INSERT INTO diary_entries (id, member_id, local_date, meal_type_id, sort, quantity, unit_label, factor, name, basis, energy_kcal, logged_at, version, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 1, 'g', 0.01, 'Filler', '{"basis":{"amount":100,"unit":"g"},"nutrients":{"energy":1},"portions":[]}', 0.01, ?, 1, ?, ?)`,
      )
        .bind(
          newId(),
          cast.ownerId,
          date,
          dinner,
          n,
          new Date().toISOString(),
          new Date().toISOString(),
          new Date().toISOString(),
        )
        .run();
    }
    const full = await log("owner", pot.id, date);
    expect(full.status).toBe(422);
    expect(await code(full)).toBe("day_full");
    expect((await day("owner", date)).entries).toHaveLength(199);
  });

  it("skips an item no longer available, and refuses a meal with nothing left", async () => {
    const theirs = await food("otherMember", "Their granola", 450);
    const mine = await food("owner", "Milk", 64);
    const cereal = await meal("owner", "Cereal", [foodItem(theirs, 50), foodItem(mine, 200)]);

    // The other member makes their food private: in the owner's meal it is no longer available.
    const current = FoodResponse.parse(
      await (await as("otherMember", "GET", `/foods/${theirs}`)).json(),
    ).food;
    expect(
      (
        await as("otherMember", "PUT", `/foods/${theirs}`, {
          version: current.version,
          name: current.name,
          brand: null,
          barcode: null,
          basis: current.basis,
          nutrients: current.nutrients,
          portions: current.portions,
          note: null,
          visibility: "private",
        })
      ).status,
    ).toBe(200);
    const read = MealResponse.parse(
      await (await as("owner", "GET", `/meals/${cereal.id}`)).json(),
    ).meal;
    expect(read.items[0]).toMatchObject({ name: "Their granola", food: null });

    const logged = LogMealResponse.parse(
      await (await log("owner", cereal.id, "2026-11-23")).json(),
    );
    expect(logged.entries.map((e) => e.name)).toEqual(["Milk"]);

    // Saving the meal as it is keeps the item it can no longer see; it is not refused.
    expect((await save("owner", read, {})).status).toBe(200);

    const empty = await meal("owner", "Only theirs", []);
    const nothing = await log("owner", empty.id, "2026-11-23");
    expect(await code(nothing)).toBe("nothing_to_log");
  });
});

describe("editing and deleting", () => {
  it("editing a meal leaves entries already logged as they were", async () => {
    const soup = await food("owner", "Soup", 50);
    const lunch = await meal("owner", "Soup lunch", [foodItem(soup, 300)]);
    const before = LogMealResponse.parse(
      await (await log("owner", lunch.id, "2026-11-24")).json(),
    ).entries;

    const edited = await save("owner", lunch, {
      name: "Big soup lunch",
      items: [foodItem(soup, 600)],
    });
    expect(edited.status).toBe(200);
    const after = (await day("owner", "2026-11-24")).entries;
    expect(after.map((e) => [e.quantity, e.totals.energy, e.meal?.name])).toEqual(
      before.map((e) => [e.quantity, e.totals.energy, "Soup lunch"]),
    );
  });

  it("deleting a food takes it out of the member's own meals; another member's keeps it as unavailable", async () => {
    const jam = await food("owner", "Jam", 250);
    const bread = await food("owner", "Bread", 260);
    const mine = await meal("owner", "Jam toast", [foodItem(bread, 40), foodItem(jam, 15)]);
    const theirs = await meal("otherMember", "Their jam toast", [foodItem(jam, 20)]);
    const asked = FoodResponse.parse(await (await as("owner", "GET", `/foods/${jam}`)).json());
    expect(asked.inMyMeals).toBe(1);

    expect((await as("owner", "DELETE", `/foods/${jam}`)).status).toBe(204);
    const kept = MealResponse.parse(
      await (await as("owner", "GET", `/meals/${mine.id}`)).json(),
    ).meal;
    expect(kept.items.map((item) => item.name)).toEqual(["Bread"]);
    expect(kept.version).toBe(2);
    const other = MealResponse.parse(
      await (await as("otherMember", "GET", `/meals/${theirs.id}`)).json(),
    ).meal;
    expect(other.items).toEqual([expect.objectContaining({ name: "Jam", food: null })]);
  });

  it("deleting a meal takes it out of the member's own meals; logged entries keep its name", async () => {
    const egg = await food("owner", "Egg", 155);
    const eggs = await meal("owner", "Two eggs", [foodItem(egg, 100)]);
    const brunch = await meal("owner", "Brunch", [mealItem(eggs.id)]);
    await log("owner", eggs.id, "2026-11-25");

    expect((await as("owner", "DELETE", `/meals/${eggs.id}`)).status).toBe(204);
    const left = MealResponse.parse(
      await (await as("owner", "GET", `/meals/${brunch.id}`)).json(),
    ).meal;
    expect(left.items).toEqual([]);
    const entries = (await day("owner", "2026-11-25")).entries;
    expect(entries[0]?.meal).toEqual({ id: null, name: "Two eggs", servings: 1 });
  });
});

describe("the household's meals", () => {
  it("are read by every member and changed by their maker alone; a private one by nobody else", async () => {
    const oats = await food("owner", "Shared oats", 380);
    const shared = await meal("owner", "Shared porridge", [foodItem(oats, 40)]);
    const secret = await meal("owner", "Secret porridge", [foodItem(oats, 40)], "private");

    const seen = MealsResponse.parse(await (await as("otherMember", "GET", "/meals")).json()).meals;
    expect(seen.map((m) => m.name)).toContain("Shared porridge");
    expect(seen.map((m) => m.name)).not.toContain("Secret porridge");
    expect(seen.find((m) => m.id === shared.id)?.mine).toBe(false);
    expect((await as("admin", "GET", `/meals/${secret.id}`)).status).toBe(404);

    const change = await save("otherMember", { ...shared, version: 1 }, { name: "Mine now" });
    expect(change.status).toBe(403);
    expect(await code(change)).toBe("not_yours");
    expect((await as("otherMember", "DELETE", `/meals/${shared.id}`)).status).toBe(204);
    expect((await as("owner", "GET", `/meals/${shared.id}`)).status).toBe(200);

    // Another member may log the household's meal into their own diary.
    const logged = await log("otherMember", shared.id, "2026-11-26");
    expect(logged.status).toBe(201);
    expect((await day("owner", "2026-11-26")).entries).toHaveLength(0);
  });

  it("can be starred, and logged ones come back as recent with the servings last logged", async () => {
    const pear = await food("owner", "Pear", 57);
    const snack = await meal("owner", "Pear snack", [foodItem(pear, 170)]);
    expect((await as("otherMember", "PUT", `/meal-favorites/${snack.id}`)).status).toBe(204);
    const starred = MealsResponse.parse(
      await (await as("otherMember", "GET", "/meals?whose=favourites")).json(),
    ).meals;
    expect(starred.map((m) => [m.name, m.favourite])).toEqual([["Pear snack", true]]);

    await log("otherMember", snack.id, "2026-11-27", 2);
    const recent = RecentMealsResponse.parse(
      await (await as("otherMember", "GET", "/meals/recent?today=2026-11-28")).json(),
    ).meals;
    expect(recent[0]).toMatchObject({ meal: { id: snack.id }, last: { servings: 2 } });
    expect(Number.isNaN(Date.parse(recent[0]?.last.loggedAt ?? ""))).toBe(false);

    const hidden = await meal("owner", "Private snack", [foodItem(pear, 100)], "private");
    expect((await as("otherMember", "PUT", `/meal-favorites/${hidden.id}`)).status).toBe(404);
  });
});

describe("one idempotency key sent twice at once (T1.23)", () => {
  it("logs the meal once, and both sends answer the same entries", async () => {
    const oats = await food("owner", "Racing oats", 380);
    const bowl = await meal("owner", "Racing bowl", [foodItem(oats, 40), foodItem(oats, 10)]);
    const date = "2026-11-26";
    const key = newId();
    const [first, second] = await Promise.all([
      log("owner", bowl.id, date, 1, key),
      log("owner", bowl.id, date, 1, key),
    ]);
    expect([first.status, second.status]).toEqual([201, 201]);
    const ids = async (response: Response) =>
      LogMealResponse.parse(await response.json())
        .entries.map((entry) => entry.id)
        .sort();
    expect(await ids(first)).toEqual(await ids(second));
    expect((await day("owner", date)).entries).toHaveLength(2);
  });

  it("copies a day once", async () => {
    const oats = await food("owner", "Copied oats", 380);
    const bowl = await meal("owner", "Copied bowl", [foodItem(oats, 40)]);
    expect((await log("owner", bowl.id, "2026-11-27")).status).toBe(201);
    const key = newId();
    const copy = () =>
      as(
        "owner",
        "POST",
        "/days/2026-11-28/copy",
        { from: "2026-11-27" },
        { "Idempotency-Key": key },
      );
    const [first, second] = await Promise.all([copy(), copy()]);
    expect([first.status, second.status]).toEqual([200, 200]);
    expect((await day("owner", "2026-11-28")).entries).toHaveLength(1);
  });
});

// T1.23's review: what another member's meal and a member's own diary say
// about a food that member cannot open.
describe("a food another member cannot open (T1.23)", () => {
  async function makePrivate(who: MemberActorName, foodId: string) {
    const current = FoodResponse.parse(
      await (await as(who, "GET", `/foods/${foodId}`)).json(),
    ).food;
    const changed = await as(who, "PUT", `/foods/${foodId}`, {
      version: current.version,
      name: current.name,
      brand: null,
      barcode: null,
      basis: current.basis,
      nutrients: current.nutrients,
      portions: current.portions,
      note: null,
      visibility: "private",
    });
    expect(changed.status).toBe(200);
  }

  it("is not named in the maker's household meal, also when made private later", async () => {
    const secret = await food("owner", "Zanzibar shake", 300, "private");
    const later = await food("owner", "Quillwort tea", 5);
    const hiddenMeal = await meal("owner", "Velvet pudding", [foodItem(secret, 20)], "private");
    const shared = await meal("owner", "Morning tray", [
      foodItem(secret, 100),
      foodItem(later, 250),
      mealItem(hiddenMeal.id),
    ]);

    const read = async () => {
      const one = await (await as("otherMember", "GET", `/meals/${shared.id}`)).text();
      const all = await (await as("otherMember", "GET", "/meals")).text();
      return { one, all, meal: MealResponse.parse(JSON.parse(one)).meal };
    };
    let seen = await read();
    expect(seen.meal.items[0]).toMatchObject({ foodId: null, name: null, food: null });
    expect(seen.meal.items[1]).toMatchObject({ foodId: later, name: "Quillwort tea" });
    expect(seen.meal.items[2]).toMatchObject({ mealId: null, name: null, meal: null });
    for (const text of [seen.one, seen.all]) {
      for (const leak of ["Zanzibar", secret, "Velvet", hiddenMeal.id]) {
        expect(text).not.toContain(leak);
      }
    }

    // A household food made private after it went into the meal goes the same way.
    await makePrivate("owner", later);
    seen = await read();
    expect(seen.meal.items[1]).toMatchObject({ foodId: null, name: null, food: null });
    for (const text of [seen.one, seen.all]) {
      expect(text).not.toContain("Quillwort");
      expect(text).not.toContain(later);
    }

    // Its maker still sees every item by name.
    const own = MealResponse.parse(
      await (await as("owner", "GET", `/meals/${shared.id}`)).json(),
    ).meal;
    expect(own.items.map((item) => item.name)).toEqual([
      "Zanzibar shake",
      "Quillwort tea",
      "Velvet pudding",
    ]);
  });

  it("is not linked from the diary once made private, so its ID says nothing", async () => {
    const date = "2026-11-24";
    const oats = await food("owner", "Bramble oats", 380);
    const tray = await meal("owner", "Bramble tray", [foodItem(oats, 40)]);
    const theirs = MealTypesResponse.parse(
      await (await as("otherMember", "GET", "/meal-types")).json(),
    ).mealTypes[0]?.id;
    const entryId = newId();
    expect(
      (
        await as("otherMember", "POST", "/diary-entries", {
          id: entryId,
          localDate: date,
          mealTypeId: theirs,
          foodId: oats,
          quantity: 40,
          measure: { kind: "unit", unit: "g" },
        })
      ).status,
    ).toBe(201);
    expect((await log("otherMember", tray.id, date)).status).toBe(201);
    let entries = (await day("otherMember", date)).entries;
    expect(entries.map((entry) => entry.foodId)).toEqual([oats, oats]);
    expect(entries[1]?.meal?.id).toBe(tray.id);

    // The owner makes both private: the entries stay, linked to nothing.
    await makePrivate("owner", oats);
    const current = MealResponse.parse(
      await (await as("owner", "GET", `/meals/${tray.id}`)).json(),
    ).meal;
    expect((await save("owner", current, { visibility: "private" })).status).toBe(200);

    entries = (await day("otherMember", date)).entries;
    expect(entries.map((entry) => entry.name)).toEqual(["Bramble oats", "Bramble oats"]);
    expect(entries.map((entry) => entry.foodId)).toEqual([null, null]);
    expect(entries[1]?.meal).toMatchObject({ id: null, name: "Bramble tray" });
    const one = await (await as("otherMember", "GET", `/diary-entries/${entryId}`)).text();
    expect(one).not.toContain(oats);

    // Copying the day gives copies that link to nothing either.
    const copied = await as(
      "otherMember",
      "POST",
      `/days/2026-11-25/copy`,
      { from: date },
      { "Idempotency-Key": newId() },
    );
    expect(copied.status).toBe(200);
    const text = await copied.text();
    expect(text).not.toContain(oats);
    expect(text).not.toContain(tray.id);
  });
});
