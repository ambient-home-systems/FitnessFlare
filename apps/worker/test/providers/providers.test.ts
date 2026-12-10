import { env } from "cloudflare:workers";
import { ProviderFoodsResponse } from "@fitnessflare/schema";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { mapProduct, plainQuery } from "../../src/providers/openFoodFacts";
import { runtimeFetch, userAgent } from "../../src/providers/shared";
import { mapUsdaFood } from "../../src/providers/usda";
import { setProviderDeps } from "../../src/routes/providers";
import { type Cast, seedCast } from "../matrix/cast";
import { asMember } from "../matrix/request";

// T1.9's acceptance checks, with synthetic answers written by hand for these
// tests (no real provider response is committed): each maps to this app's
// shape, missing nutrients and odd units included; one provider failing does
// not hide the other; a search saves nothing.

let cast: Cast;
const ask = (path: string) => asMember(cast.owner.email, "GET", `/providers/foods${path}`);

beforeAll(async () => {
  cast = await seedCast("providers");
});

afterEach(() => {
  setProviderDeps({});
  vi.unstubAllGlobals();
});

describe("Open Food Facts' products", () => {
  it("map per 100 g, sodium from grams to milligrams, and leave out what is not stated", () => {
    const food = mapProduct({
      code: "5012345678900",
      product_name: "Invented oat bar",
      brands: "Fieldmill, Fieldmill Foods",
      nutriments: {
        "energy-kcal_100g": 412,
        proteins_100g: "8.5",
        sodium_100g: 0.2,
        alcohol_100g: 0,
      },
      serving_quantity: "40",
      serving_quantity_unit: "g",
    });
    expect(food).toMatchObject({
      provider: "off",
      sourceId: "5012345678900",
      name: "Invented oat bar",
      brand: "Fieldmill",
      barcode: "5012345678900",
      basis: { amount: 100, unit: "g" },
      nutrients: { energy: 412, protein: 8.5, sodium: 200 },
    });
    expect(food?.nutrients).not.toHaveProperty("fat");
    expect(food?.nutrients).not.toHaveProperty("alcohol");
    expect(food?.portions).toEqual([
      expect.objectContaining({ name: "serving", plural: "servings", size: 40, isDefault: true }),
    ]);
  });

  it("take energy from kJ when kcal is not stated, and a drink per 100 ml", () => {
    const food = mapProduct({
      code: "4000000000017",
      product_name: "Invented oat drink",
      nutriments: { "energy-kj_100g": 209.2 },
      product_quantity_unit: "ml",
    });
    expect(food?.basis).toEqual({ amount: 100, unit: "ml" });
    expect(food?.nutrients.energy).toBeCloseTo(50);
  });

  it("with no serving size have no portion, and with no name are dropped", () => {
    expect(
      mapProduct({ code: "4000000000024", product_name: "Plain", nutriments: {} })?.portions,
    ).toEqual([]);
    expect(mapProduct({ code: "4000000000031", nutriments: {} })).toBeNull();
    expect(
      mapProduct({
        code: "4000000000048",
        product_name: "Odd",
        nutriments: { proteins_100g: -3, fat_100g: "lots" },
      })?.nutrients,
    ).toEqual({});
  });
});

describe("FoodData Central's foods", () => {
  it("map by nutrient ID, falling back from one energy figure to the next, and drop wrong units", () => {
    const food = mapUsdaFood({
      fdcId: 999001,
      description: "INVENTED CHEDDAR",
      brandName: "Invented Dairy",
      gtinUpc: "000000000017",
      servingSize: 28,
      servingSizeUnit: "g",
      householdServingFullText: "1 slice",
      foodNutrients: [
        { nutrientId: 2047, unitName: "KCAL", value: 400 },
        { nutrientId: 1003, unitName: "G", value: 21.4 },
        { nutrientId: 1093, unitName: "MG", value: 620 },
        { nutrientId: 1087, unitName: "G", value: 1 },
      ],
    });
    expect(food).toMatchObject({
      provider: "usda",
      sourceId: "999001",
      name: "INVENTED CHEDDAR",
      brand: "Invented Dairy",
      basis: { amount: 100, unit: "g" },
      nutrients: { energy: 400, protein: 21.4, sodium: 620 },
      portions: [expect.objectContaining({ name: "1 slice", size: 28 })],
    });
    // Calcium came in grams, not the milligrams expected: not mapped, not guessed.
    expect(food?.nutrients).not.toHaveProperty("calcium");
  });

  it("with no serving size have no portion", () => {
    expect(
      mapUsdaFood({ fdcId: 1, description: "Invented apple", foodNutrients: [] })?.portions,
    ).toEqual([]);
  });
});

/** A fetch that answers each provider's host as a test says. */
function fakeFetch(answers: { off?: () => Response; usda?: () => Response }, calls: string[] = []) {
  return (async (input: RequestInfo | URL) => {
    const url = String(input instanceof Request ? input.url : input);
    calls.push(url);
    const answer = url.includes("openfoodfacts") ? answers.off : answers.usda;
    if (!answer) throw new TypeError("network down");
    return answer();
  }) as typeof fetch;
}

// Search-a-licious' answer: its hits, as written by hand for these tests.
const offSearch = () =>
  Response.json({
    hits: [
      {
        code: "5012345678900",
        product_name: "Invented oat bar",
        brands: ["xx:Fieldmill", "xx:Fieldmill Foods"],
        nutriments: { "energy-kcal_100g": 412 },
      },
    ],
    page: 1,
    page_size: 20,
    count: 1,
  });
const usdaSearch = () =>
  Response.json({
    foods: [
      {
        fdcId: 7,
        description: "Invented oats",
        foodNutrients: [{ nutrientId: 1008, unitName: "KCAL", value: 380 }],
      },
    ],
  });

describe("searching online", () => {
  it("one provider down does not hide the other's results", async () => {
    setProviderDeps({ fetch: fakeFetch({ usda: usdaSearch }), cache: null });
    const off = ProviderFoodsResponse.parse(await (await ask("/search?provider=off&q=oat")).json());
    expect(off).toEqual({ provider: "off", status: "unavailable", foods: [] });

    // USDA has no key in tests: it says so the same way, unavailable.
    const usda = ProviderFoodsResponse.parse(
      await (await ask("/search?provider=usda&q=oat")).json(),
    );
    expect(usda.status).toBe("unavailable");

    setProviderDeps({ fetch: fakeFetch({ off: offSearch }), cache: null });
    const back = ProviderFoodsResponse.parse(
      await (await ask("/search?provider=off&q=oat")).json(),
    );
    expect(back.status).toBe("ok");
    expect(back.foods.map((f) => f.name)).toEqual(["Invented oat bar"]);
  });

  it("an answer that is not a list of foods is the provider being down, not an error", async () => {
    setProviderDeps({
      fetch: fakeFetch({ off: () => new Response("<html>busy</html>", { status: 200 }) }),
      cache: null,
    });
    const off = ProviderFoodsResponse.parse(await (await ask("/search?provider=off&q=oat")).json());
    expect(off.status).toBe("unavailable");
    setProviderDeps({
      fetch: fakeFetch({ off: () => new Response("", { status: 503 }) }),
      cache: null,
    });
    expect(
      ProviderFoodsResponse.parse(await (await ask("/search?provider=off&q=oat")).json()).status,
    ).toBe("unavailable");
  });

  it("saves nothing", async () => {
    const before = await env.DB.prepare("SELECT count(*) AS n FROM foods").first<{ n: number }>();
    setProviderDeps({ fetch: fakeFetch({ off: offSearch }), cache: null });
    await ask("/search?provider=off&q=oat");
    await ask("/barcode/5012345678900");
    const after = await env.DB.prepare("SELECT count(*) AS n FROM foods").first<{ n: number }>();
    expect(after?.n).toBe(before?.n);
  });

  it("asks with the app's name, and the contact only when the install sets one", () => {
    expect(userAgent(undefined)).toBe("FitnessFlare/1.0");
    expect(userAgent(" ops@example.com ")).toBe("FitnessFlare/1.0 (ops@example.com)");
  });

  it("keeps an answer for a day: the same search asks the provider once", async () => {
    const calls: string[] = [];
    const cache = await caches.open(`providers-test-${Date.now()}`);
    setProviderDeps({ fetch: fakeFetch({ off: offSearch }, calls), cache });
    await ask("/search?provider=off&q=Oats");
    // waitUntil puts it in the cache after answering; let it land.
    await new Promise((resolve) => setTimeout(resolve, 50));
    await ask("/search?provider=off&q=oats");
    expect(calls).toHaveLength(1);
  });

  it("refuses a search under two characters, and a barcode that is not one", async () => {
    expect((await ask("/search?provider=off&q=o")).status).toBe(400);
    expect((await ask("/barcode/12345")).status).toBe(400);
  });

  it("looks a barcode up at Open Food Facts, and a missing product is an empty list", async () => {
    setProviderDeps({
      fetch: fakeFetch({
        off: () =>
          Response.json({
            status: 1,
            product: { code: "5012345678900", product_name: "Invented oat bar", nutriments: {} },
          }),
      }),
      cache: null,
    });
    const found = ProviderFoodsResponse.parse(await (await ask("/barcode/5012345678900")).json());
    expect(found.foods.map((f) => f.sourceId)).toEqual(["5012345678900"]);
    setProviderDeps({
      fetch: fakeFetch({ off: () => new Response("", { status: 404 }) }),
      cache: null,
    });
    const none = ProviderFoodsResponse.parse(await (await ask("/barcode/5012345678917")).json());
    expect(none).toEqual({ provider: "off", status: "ok", foods: [] });
  });
});

// On production every search answered "unavailable" at once: Workers refuses
// its global fetch called as a method of another object, and the providers
// call `ctx.fetch(...)`. These run with no fetch handed in, as the Worker does.
describe("the runtime's fetch", () => {
  it("can be called as a method of the provider context", async () => {
    const ctx = { fetch: runtimeFetch };
    const outcome = await ctx.fetch("https://example.invalid/").then(
      () => "answered",
      (error: unknown) => String(error),
    );
    expect(outcome).not.toMatch(/Illegal invocation/);
  });

  it("is what a search uses when no fetch is handed in", async () => {
    // The runtime's rule, imitated: a fetch called with another `this` is refused.
    vi.stubGlobal("fetch", function (this: unknown) {
      if (this !== undefined && this !== globalThis) {
        throw new TypeError("Illegal invocation: function called with incorrect `this` reference");
      }
      return Promise.resolve(offSearch());
    });
    setProviderDeps({ cache: null });
    const off = ProviderFoodsResponse.parse(await (await ask("/search?provider=off&q=oat")).json());
    expect(off.status).toBe("ok");
    expect(off.foods.length).toBeGreaterThan(0);
  });
});

describe("a provider that is down", () => {
  it("is logged with the reason and never the search (T1.24)", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    setProviderDeps({
      fetch: fakeFetch({ off: () => new Response("<html>busy</html>", { status: 503 }) }),
      cache: null,
    });
    await ask("/search?provider=off&q=secretfood");
    setProviderDeps({
      fetch: fakeFetch({
        off: () =>
          new Response("<html>busy</html>", {
            status: 200,
            headers: { "Content-Type": "text/html; charset=utf-8" },
          }),
      }),
      cache: null,
    });
    await ask("/search?provider=off&q=secretfood");
    const lines = warn.mock.calls.map((call) => String(call[0]));
    warn.mockRestore();
    expect(lines).toEqual([
      "food provider unavailable: off search: HTTP 503",
      "food provider unavailable: off search: not JSON (text/html)",
    ]);
    expect(lines.join(" ")).not.toContain("secretfood");
  });
});

describe("a busy provider (T1.24)", () => {
  it("is asked once more, so a 503 then an answer finds foods", async () => {
    const calls: string[] = [];
    let n = 0;
    setProviderDeps({
      fetch: fakeFetch(
        { off: () => (n++ === 0 ? new Response("", { status: 503 }) : offSearch()) },
        calls,
      ),
      cache: null,
    });
    const off = ProviderFoodsResponse.parse(await (await ask("/search?provider=off&q=oat")).json());
    expect(off.status).toBe("ok");
    expect(off.foods.length).toBeGreaterThan(0);
    expect(calls).toHaveLength(2);
  });

  it("is asked only twice, and a wrong request is not asked again", async () => {
    const calls: string[] = [];
    setProviderDeps({
      fetch: fakeFetch({ off: () => new Response("", { status: 503 }) }, calls),
      cache: null,
    });
    const busy = ProviderFoodsResponse.parse(
      await (await ask("/search?provider=off&q=oat")).json(),
    );
    expect(busy.status).toBe("unavailable");
    expect(calls).toHaveLength(2);
    calls.length = 0;
    setProviderDeps({
      fetch: fakeFetch({ off: () => new Response("", { status: 400 }) }, calls),
      cache: null,
    });
    await ask("/search?provider=off&q=oat");
    expect(calls).toHaveLength(1);
  });
});

describe("Open Food Facts' text search (T1.24)", () => {
  it("asks Search-a-licious, not the legacy search, and maps its hits", async () => {
    const calls: string[] = [];
    setProviderDeps({ fetch: fakeFetch({ off: offSearch }, calls), cache: null });
    const off = ProviderFoodsResponse.parse(
      await (await ask("/search?provider=off&q=Oat%20bar")).json(),
    );
    const url = new URL(calls[0] ?? "");
    expect(url.origin + url.pathname).toBe("https://search.openfoodfacts.org/search");
    expect(url.searchParams.get("q")).toBe("oat bar");
    expect(off.foods).toMatchObject([
      { sourceId: "5012345678900", name: "Invented oat bar", brand: "Fieldmill" },
    ]);
  });

  it("reads a name keyed by language", async () => {
    setProviderDeps({
      fetch: fakeFetch({
        off: () =>
          Response.json({
            hits: [{ code: "5012345678917", product_name: { en: "Invented rye bar" } }],
          }),
      }),
      cache: null,
    });
    const off = ProviderFoodsResponse.parse(await (await ask("/search?provider=off&q=rye")).json());
    expect(off.foods.map((f) => f.name)).toEqual(["Invented rye bar"]);
  });

  it("answers unavailable when Search-a-licious answers errors and no hits", async () => {
    setProviderDeps({
      fetch: fakeFetch({
        off: () => Response.json({ errors: [{ title: "Invented error" }], debug: {} }),
      }),
      cache: null,
    });
    const off = ProviderFoodsResponse.parse(await (await ask("/search?provider=off&q=rye")).json());
    expect(off.status).toBe("unavailable");
  });

  it("sends what was typed as plain words, never as a Lucene query", () => {
    expect(plainQuery("Oat milk")).toBe("oat milk");
    // AND, OR and NOT are Lucene's operators in capitals only.
    expect(plainQuery("Bread AND butter")).toBe("bread and butter");
    expect(plainQuery('brands:"x" (a) [b] {c} a+b-c !d ^e ~f *g ?h \\i /j &k |l')).toBe(
      'brands\\:\\"x\\" \\(a\\) \\[b\\] \\{c\\} a\\+b\\-c \\!d \\^e \\~f \\*g \\?h \\\\i \\/j \\&k \\|l',
    );
  });
});
