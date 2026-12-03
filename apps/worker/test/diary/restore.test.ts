import {
  DayResponse,
  DiaryEntriesResponse,
  type DiaryEntry,
  DiaryEntryResponse,
  MealTypesResponse,
  newId,
} from "@fitnessflare/schema";
import { beforeAll, describe, expect, it } from "vitest";
import { type Cast, seedCast } from "../matrix/cast";
import { asMember } from "../matrix/request";

// Undo after a delete (T1.15, feature spec §3.5): the entry goes back as it
// was, with its own ID, never read again from the food as it is now.

let cast: Cast;
const as = (email: string, method: string, path: string, body?: unknown) =>
  asMember(email, method, `/profiles/me${path}`, body);
const owner = (method: string, path: string, body?: unknown) =>
  as(cast.owner.email, method, path, body);

const DAY = "2026-11-30";
let breakfast: string;

async function makeFood(email: string, nutrients: Record<string, number>) {
  const id = newId();
  const made = await as(email, "POST", "/foods", {
    id,
    name: "Porridge oats",
    brand: "Mill",
    barcode: null,
    basis: { amount: 100, unit: "g" },
    nutrients,
    portions: [{ id: newId(), name: "bowl", plural: "bowls", size: 45, isDefault: true }],
    note: null,
    visibility: "household",
    source: "custom",
    sourceId: null,
  });
  expect(made.status).toBe(201);
  return id;
}

async function log(foodId: string): Promise<DiaryEntry> {
  const response = await owner("POST", "/diary-entries", {
    id: newId(),
    localDate: DAY,
    mealTypeId: breakfast,
    foodId,
    quantity: 2,
    measure: { kind: "unit", unit: "oz" },
    note: "with milk",
  });
  expect(response.status).toBe(201);
  return DiaryEntryResponse.parse(await response.json()).entry;
}

/** What Undo sends: the entry as the day view gave it. */
function sent(entry: DiaryEntry) {
  return {
    id: entry.id,
    localDate: entry.localDate,
    mealTypeId: entry.mealTypeId,
    sort: entry.sort,
    foodId: entry.foodId,
    mealLogId: entry.mealLogId,
    meal: entry.meal,
    name: entry.name,
    brand: entry.brand,
    quantity: entry.quantity,
    measure: entry.measure,
    snapshot: entry.snapshot,
    note: entry.note,
    loggedAt: entry.loggedAt,
  };
}

async function restore(body: unknown, email = cast.owner.email) {
  return await as(email, "POST", "/diary-entries/restore", body);
}

beforeAll(async () => {
  cast = await seedCast("restore");
  const types = MealTypesResponse.parse(await (await owner("GET", "/meal-types")).json()).mealTypes;
  breakfast = types.find((t) => t.systemKey === "breakfast")?.id ?? "";
});

describe("undoing a delete", () => {
  it("puts the entry back as it was, though its food has since changed and gone", async () => {
    const foodId = await makeFood(cast.owner.email, { energy: 380, protein: 13 });
    const entry = await log(foodId);
    expect((await owner("DELETE", `/diary-entries/${entry.id}`)).status).toBe(204);
    expect((await owner("DELETE", `/foods/${foodId}`)).status).toBe(204);

    const response = await restore({ entries: [sent(entry)] });
    expect(response.status).toBe(200);
    const [back] = DiaryEntriesResponse.parse(await response.json()).entries;
    expect(back).toMatchObject({
      id: entry.id,
      name: "Porridge oats",
      brand: "Mill",
      note: "with milk",
      quantity: 2,
      measure: { kind: "unit", unit: "oz" },
      loggedAt: entry.loggedAt,
      // The food is gone, so it is not linked again.
      foodId: null,
    });
    expect(back?.totals).toEqual(entry.totals);
    expect(back?.snapshot).toEqual(entry.snapshot);

    const day = DayResponse.parse(await (await owner("GET", `/days/${DAY}`)).json());
    expect(day.entries.filter((e) => e.id === entry.id)).toHaveLength(1);
  });

  it("changes nothing when sent again, or for an entry never deleted", async () => {
    const foodId = await makeFood(cast.owner.email, { energy: 100 });
    const entry = await log(foodId);
    await owner("PATCH", `/diary-entries/${entry.id}`, { version: 1, note: "changed" });
    const response = await restore({ entries: [sent(entry)] });
    expect(response.status).toBe(200);
    const [same] = DiaryEntriesResponse.parse(await response.json()).entries;
    expect(same?.note).toBe("changed");
    expect(same?.version).toBe(2);
  });

  it("keeps a logged meal's group and name, and links its food while it is there", async () => {
    const foodId = await makeFood(cast.owner.email, { energy: 200 });
    const entry = await log(foodId);
    await owner("DELETE", `/diary-entries/${entry.id}`);
    const mealLogId = newId();
    const [back] = DiaryEntriesResponse.parse(
      await (
        await restore({
          entries: [
            { ...sent(entry), mealLogId, meal: { id: null, name: "Lunch box", servings: 2 } },
          ],
        })
      ).json(),
    ).entries;
    expect(back?.foodId).toBe(foodId);
    expect(back?.mealLogId).toBe(mealLogId);
    expect(back?.meal).toEqual({ id: null, name: "Lunch box", servings: 2 });
  });

  it("leaves out another member's custom nutrients", async () => {
    const foodId = await makeFood(cast.owner.email, { energy: 100 });
    const entry = await log(foodId);
    await owner("DELETE", `/diary-entries/${entry.id}`);
    const theirs = `custom:${newId()}`;
    const [back] = DiaryEntriesResponse.parse(
      await (
        await restore({
          entries: [
            {
              ...sent(entry),
              snapshot: {
                ...entry.snapshot,
                nutrients: { ...entry.snapshot.nutrients, [theirs]: 50 },
              },
            },
          ],
        })
      ).json(),
    ).entries;
    expect(back?.snapshot.nutrients).toEqual(entry.snapshot.nutrients);
    expect(back?.totals).toEqual(entry.totals);
  });

  it("refuses a meal type that is not the member's", async () => {
    const theirTypes = MealTypesResponse.parse(
      await (await as(cast.otherMember.email, "GET", "/meal-types")).json(),
    ).mealTypes;
    const foodId = await makeFood(cast.owner.email, { energy: 100 });
    const entry = await log(foodId);
    await owner("DELETE", `/diary-entries/${entry.id}`);
    const response = await restore({
      entries: [{ ...sent(entry), mealTypeId: theirTypes[0]?.id }],
    });
    expect(response.status).toBe(422);
    // Nothing was put back.
    const day = DayResponse.parse(await (await owner("GET", `/days/${DAY}`)).json());
    expect(day.entries.some((e) => e.id === entry.id)).toBe(false);
  });

  it("cannot put back an entry another member owns: theirs stays theirs", async () => {
    const foodId = await makeFood(cast.owner.email, { energy: 100 });
    const entry = await log(foodId);
    const otherTypes = MealTypesResponse.parse(
      await (await as(cast.otherMember.email, "GET", "/meal-types")).json(),
    ).mealTypes;
    // Sent by another member with the owner's entry ID: it is not theirs to change.
    const response = await restore(
      { entries: [{ ...sent(entry), mealTypeId: otherTypes[0]?.id, note: "not mine" }] },
      cast.otherMember.email,
    );
    // The ID is taken, so nothing is made, and nothing of the owner's comes back.
    expect(response.status).toBe(200);
    expect(DiaryEntriesResponse.parse(await response.json()).entries).toEqual([]);
    const day = DayResponse.parse(await (await owner("GET", `/days/${DAY}`)).json());
    expect(day.entries.find((e) => e.id === entry.id)?.note).toBe("with milk");
    const theirs = DayResponse.parse(
      await (await as(cast.otherMember.email, "GET", `/days/${DAY}`)).json(),
    );
    expect(theirs.entries.some((e) => e.id === entry.id)).toBe(false);
  });
});
