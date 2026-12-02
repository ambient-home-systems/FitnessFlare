import { env } from "cloudflare:workers";
import {
  ErrorBody,
  FoodResponse,
  FoodsResponse,
  LIMITS,
  NUTRIENTS,
  newId,
} from "@fitnessflare/schema";
import { beforeAll, describe, expect, it } from "vitest";
import { ftsQuery } from "../../src/data";
import { type Cast, MEMBER_ACTORS, type MemberActorName, seedCast } from "../matrix/cast";
import { asMember } from "../matrix/request";

// T1.8's acceptance checks: a food saved then loaded is equal, at the size
// caps and at the minimum; search finds by name and brand, the member's own
// first, and hostile input never errors; a new food is the household's and
// only its maker changes it; a private food is seen by its maker alone, the
// owner of the install and admins included; a provider's product saved twice
// is one food. The tests share one cast and run in order.

let cast: Cast;
const as = (who: MemberActorName, method: string, path: string, body?: unknown) =>
  asMember(cast[who].email, method, `/profiles/me${path}`, body);

const others = MEMBER_ACTORS.filter((name) => name !== "owner" && name !== "readOnlyOwner");

function food(fields: Record<string, unknown> = {}) {
  return {
    id: newId(),
    name: "Porridge oats",
    brand: "Hillside",
    barcode: "5012345678917",
    basis: { amount: 100, unit: "g" },
    nutrients: { energy: 379, protein: 13, carbs: 60, fat: 6.5, fiber: 10 },
    portions: [{ id: newId(), name: "bowl", plural: "bowls", size: 45, isDefault: true }],
    note: "Rolled, not instant.",
    visibility: "household",
    source: "custom",
    sourceId: null,
    ...fields,
  };
}

beforeAll(async () => {
  cast = await seedCast("foods");
});

describe("saving and loading", () => {
  it("gives back an equal food at the minimum", async () => {
    const body = food({
      name: "x",
      brand: null,
      barcode: null,
      basis: { amount: 0.001, unit: "count", label: "x", plural: "xs" },
      nutrients: { energy: 0 },
      portions: [],
      note: null,
    });
    const made = await as("owner", "POST", "/foods", body);
    expect(made.status).toBe(201);
    const loaded = FoodResponse.parse(
      await (await as("owner", "GET", `/foods/${body.id}`)).json(),
    ).food;
    expect(loaded).toMatchObject({
      name: "x",
      brand: null,
      barcode: null,
      basis: body.basis,
      nutrients: { energy: 0 },
      portions: [],
      note: null,
      mine: true,
    });
    // Protein, carbs and fat were not stated: unknown, not zero.
    expect(loaded.nutrients).not.toHaveProperty("protein");
  });

  it("gives back an equal food at the size caps", async () => {
    const nutrients = Object.fromEntries(NUTRIENTS.map((n) => [n.key, LIMITS.nutrientAmount]));
    const body = food({
      name: "n".repeat(LIMITS.nameLength),
      brand: "b".repeat(LIMITS.nameLength),
      barcode: "1".repeat(LIMITS.barcodeDigits),
      basis: { amount: LIMITS.basisAmount, unit: "ml" },
      nutrients,
      portions: Array.from({ length: LIMITS.portionsPerFood }, (_, i) => ({
        id: newId(),
        name: `p${i}`.padEnd(LIMITS.nameLength, "p"),
        plural: `q${i}`.padEnd(LIMITS.nameLength, "q"),
        size: LIMITS.basisAmount,
        isDefault: i === 0,
      })),
      note: "n".repeat(LIMITS.noteLength),
    });
    expect((await as("owner", "POST", "/foods", body)).status).toBe(201);
    const loaded = FoodResponse.parse(
      await (await as("owner", "GET", `/foods/${body.id}`)).json(),
    ).food;
    expect(loaded).toMatchObject({
      name: body.name,
      brand: body.brand,
      barcode: body.barcode,
      basis: body.basis,
      nutrients,
      portions: body.portions,
      note: body.note,
    });
  });

  it("reads a food saved before plurals with the guess, and keeps a plural the member typed", async () => {
    const body = food({
      basis: { amount: 1, unit: "count", label: "medium", plural: "medium" },
      portions: [{ id: newId(), name: "bag", plural: "bags", size: 6, isDefault: false }],
    });
    expect((await as("owner", "POST", "/foods", body)).status).toBe(201);
    const typed = FoodResponse.parse(
      await (await as("owner", "GET", `/foods/${body.id}`)).json(),
    ).food;
    expect(typed.basis).toEqual(body.basis);

    // As a food saved before T1.6 was stored: no plural anywhere.
    await env.DB.prepare(
      "UPDATE foods SET basis_label = 'loaf', basis_plural = NULL, portions = ? WHERE id = ?",
    )
      .bind(JSON.stringify([{ id: newId(), name: "slice", size: 0.1, isDefault: true }]), body.id)
      .run();
    const old = FoodResponse.parse(
      await (await as("owner", "GET", `/foods/${body.id}`)).json(),
    ).food;
    expect(old.basis).toMatchObject({ label: "loaf", plural: "loaves" });
    expect(old.portions[0]).toMatchObject({ name: "slice", plural: "slices" });
  });

  it("refuses one portion past the cap, and a food with no energy", async () => {
    const tooMany = food({
      portions: Array.from({ length: LIMITS.portionsPerFood + 1 }, () => ({
        id: newId(),
        name: "p",
        plural: "ps",
        size: 1,
        isDefault: false,
      })),
    });
    expect((await as("owner", "POST", "/foods", tooMany)).status).toBe(400);
    expect((await as("owner", "POST", "/foods", food({ nutrients: { protein: 1 } }))).status).toBe(
      400,
    );
  });
});

describe("who sees a food and who changes it", () => {
  const shared = food({ name: "Lentil dal", brand: "Kitchen" });
  const secret = food({ name: "Lentil soup", visibility: "private" });

  beforeAll(async () => {
    expect((await as("owner", "POST", "/foods", shared)).status).toBe(201);
    expect((await as("owner", "POST", "/foods", secret)).status).toBe(201);
  });

  it.each(others)(
    "%s sees a new food, marked as not theirs, and cannot change or delete it",
    async (who) => {
      const seen = await as(who, "GET", `/foods/${shared.id}`);
      expect(seen.status).toBe(200);
      expect(FoodResponse.parse(await seen.json()).food.mine).toBe(false);

      const changed = await as(who, "PUT", `/foods/${shared.id}`, {
        version: 1,
        ...food({ name: "Changed" }),
        id: undefined,
        source: undefined,
        sourceId: undefined,
      });
      expect([403, 400]).toContain(changed.status);
      await as(who, "DELETE", `/foods/${shared.id}`);
      const still = FoodResponse.parse(
        await (await as("owner", "GET", `/foods/${shared.id}`)).json(),
      ).food;
      expect(still.name).toBe("Lentil dal");
      expect(still.version).toBe(1);
    },
  );

  it("a member who did not make it is told they cannot change it, not that it is missing", async () => {
    const { id: _id, source: _s, sourceId: _i, ...fields } = food({ name: "Changed" });
    const response = await as("otherMember", "PUT", `/foods/${shared.id}`, {
      version: 1,
      ...fields,
    });
    expect(response.status).toBe(403);
    expect(ErrorBody.parse(await response.json()).error.code).toBe("not_yours");
  });

  it.each(others)("%s never sees a private food, by ID, list, search or barcode", async (who) => {
    expect((await as(who, "GET", `/foods/${secret.id}`)).status).toBe(404);
    const ids = async (path: string) =>
      FoodsResponse.parse(await (await as(who, "GET", path)).json()).foods.map((f) => f.id);
    expect(await ids("/foods")).not.toContain(secret.id);
    expect(await ids("/foods?q=lentil")).not.toContain(secret.id);
    expect(await ids("/foods?q=lentil")).toContain(shared.id);
    expect(await ids(`/foods/by-barcode/${secret.barcode}`)).not.toContain(secret.id);
  });

  it("no answer names who made a food", async () => {
    const text = await (await as("otherMember", "GET", `/foods/${shared.id}`)).text();
    expect(text).not.toContain(cast.ownerId);
    expect(text).not.toContain(cast.owner.email);
  });

  it("the maker changes it, for everyone from then on", async () => {
    const { id: _id, source: _s, sourceId: _i, ...fields } = shared;
    const response = await as("owner", "PUT", `/foods/${shared.id}`, {
      version: 1,
      ...fields,
      name: "Red lentil dal",
    });
    expect(response.status).toBe(200);
    const seen = FoodResponse.parse(
      await (await as("admin", "GET", `/foods/${shared.id}`)).json(),
    ).food;
    expect(seen.name).toBe("Red lentil dal");
  });
});

describe("search", () => {
  beforeAll(async () => {
    await as("owner", "POST", "/foods", food({ name: "Oat milk", brand: "Glen Farm" }));
    await as("otherMember", "POST", "/foods", food({ name: "Oat bar", brand: "Glen Farm" }));
  });

  const names = async (who: MemberActorName, q: string) =>
    FoodsResponse.parse(
      await (await as(who, "GET", `/foods?q=${encodeURIComponent(q)}`)).json(),
    ).foods.map((f) => f.name);

  it("finds by name and by brand, from the start of a word", async () => {
    expect(await names("owner", "oat")).toEqual(expect.arrayContaining(["Oat milk", "Oat bar"]));
    expect(await names("owner", "glen")).toEqual(expect.arrayContaining(["Oat milk", "Oat bar"]));
    expect(await names("owner", "mil")).toContain("Oat milk");
  });

  it("puts the member's own foods before the household's", async () => {
    const found = await names("owner", "glen farm");
    expect(found.indexOf("Oat milk")).toBeLessThan(found.indexOf("Oat bar"));
    const theirs = await names("otherMember", "glen farm");
    expect(theirs.indexOf("Oat bar")).toBeLessThan(theirs.indexOf("Oat milk"));
  });

  it.each([
    '"',
    'oat"',
    "oat OR milk",
    "NEAR(oat milk)",
    "name:oat",
    "oat*",
    "^oat",
    "-oat",
    "(oat",
    "''; DROP TABLE foods; --",
    "🥣 oat",
    "   ",
    "%_\\",
    "a".repeat(LIMITS.searchLength),
  ])("never errors, whatever is typed: %s", async (q) => {
    const response = await as("owner", "GET", `/foods?q=${encodeURIComponent(q)}`);
    expect(response.status).toBe(200);
    FoodsResponse.parse(await response.json());
  });

  it("quotes every word, so nothing typed becomes an operator", () => {
    expect(ftsQuery('oat "milk" OR name:x')).toBe('"oat"* """milk"""* "OR"* "name:x"*');
    expect(ftsQuery("  --  ")).toBeNull();
  });
});

describe("a provider's product", () => {
  it("saved twice, by the same member or another, is one food", async () => {
    const product = food({ name: "Oat drink barista", source: "off", sourceId: "5012345678900" });
    const first = await as("owner", "POST", "/foods", product);
    const again = await as("owner", "POST", "/foods", { ...product, id: newId() });
    const theirs = await as("otherMember", "POST", "/foods", { ...product, id: newId() });
    expect(first.status).toBe(201);
    expect(again.status).toBe(200);
    expect(theirs.status).toBe(200);
    const ids = await Promise.all(
      [first, again, theirs].map(async (r) => FoodResponse.parse(await r.json()).food.id),
    );
    expect(new Set(ids).size).toBe(1);
    const { results } = await env.DB.prepare(
      "SELECT id FROM foods WHERE source = 'off' AND source_id = '5012345678900'",
    ).all();
    expect(results).toHaveLength(1);
  });
});

describe("favourites", () => {
  it("stars a household food, and the food says so to that member only", async () => {
    const shared = food({ name: "Banana" });
    await as("owner", "POST", "/foods", shared);
    expect((await as("otherMember", "PUT", `/favorites/${shared.id}`)).status).toBe(204);
    expect((await as("otherMember", "PUT", `/favorites/${shared.id}`)).status).toBe(204);
    const read = async (who: MemberActorName) =>
      FoodResponse.parse(await (await as(who, "GET", `/foods/${shared.id}`)).json()).food.favourite;
    expect(await read("otherMember")).toBe(true);
    expect(await read("owner")).toBe(false);
  });

  it("cannot star a food the member cannot see", async () => {
    const secret = food({ visibility: "private" });
    await as("owner", "POST", "/foods", secret);
    expect((await as("otherMember", "PUT", `/favorites/${secret.id}`)).status).toBe(404);
  });
});
