import { env } from "cloudflare:workers";
import { newId } from "@fitnessflare/schema";
import { beforeAll, describe, expect, it } from "vitest";
import { type Cast, seedCast } from "./cast";
import { asMember } from "./request";

// T1.23 (issue #66): another member's row IDs, sent through the caller's own
// profile. Over HTTP, `routes.test.ts` calls every route on the owner's
// profile, where everyone else is refused by `openProfile()` before any
// handler runs; here the other member calls `/profiles/me/...` with the
// owner's IDs in the path, the body and the query, and must get exactly what
// an ID that does not exist gets, with the owner's rows unchanged.

const DATE = "2026-11-20";
const ENERGY = { kind: "typed", kcal: 2000 } as const;
const VALUES = {
  energy: ENERGY,
  macroMode: "percent",
  macros: { protein: 20, carbs: 50, fat: 30 },
  others: [],
  waterMl: 2000,
} as const;

let cast: Cast;
/** The owner's rows, each private to them. */
const own = {
  food: "",
  barcode: "4006381333931",
  meal: "",
  mealType: "",
  entry: "",
  weight: "",
  container: "",
  water: "",
  nutrient: "",
  preset: "",
  job: "",
  category: "",
  measurement: "",
};

const as = (
  who: "owner" | "otherMember",
  method: string,
  path: string,
  body?: unknown,
  headers?: Record<string, string>,
) => asMember(cast[who].email, method, `/profiles/me${path}`, body, { headers });

async function made(response: Promise<Response>): Promise<void> {
  const answer = await response;
  expect(answer.status, await answer.clone().text()).toBeLessThan(300);
}

/** An answer with every ID and time made the same, so two can be compared. */
async function shape(response: Response): Promise<{ status: number; body: string }> {
  const text = await response.text();
  return {
    status: response.status,
    body: text
      .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, "ID")
      .replace(/\d{4}-\d{2}-\d{2}T[\d:.]+Z/g, "TIME"),
  };
}

beforeAll(async () => {
  cast = await seedCast("cross");
  own.food = newId();
  await made(
    as("owner", "POST", "/foods", {
      id: own.food,
      name: "Owner's porridge",
      brand: null,
      barcode: own.barcode,
      basis: { amount: 100, unit: "g" },
      nutrients: { energy: 380 },
      portions: [],
      note: null,
      visibility: "private",
      source: "custom",
      sourceId: null,
    }),
  );
  own.meal = newId();
  await made(
    as("owner", "POST", "/meals", {
      id: own.meal,
      name: "Owner's bowl",
      note: null,
      visibility: "private",
      items: [
        {
          id: newId(),
          kind: "food",
          foodId: own.food,
          quantity: 40,
          measure: { kind: "unit", unit: "g" },
        },
      ],
    }),
  );
  own.mealType = newId();
  await made(
    as("owner", "POST", "/meal-types", {
      id: own.mealType,
      name: "Owner's supper",
      defaultTime: null,
      sort: 9,
    }),
  );
  own.entry = newId();
  await made(
    as("owner", "POST", "/diary-entries", {
      id: own.entry,
      localDate: DATE,
      mealTypeId: own.mealType,
      foodId: own.food,
      quantity: 40,
      measure: { kind: "unit", unit: "g" },
    }),
  );
  own.weight = newId();
  await made(
    as("owner", "POST", "/weight-entries", { id: own.weight, localDate: DATE, weightKg: 70 }),
  );
  own.container = newId();
  await made(
    as("owner", "POST", "/water-containers", {
      id: own.container,
      name: "Owner's flask",
      volumeMl: 500,
      sort: 0,
    }),
  );
  own.water = newId();
  await made(
    as("owner", "POST", "/water-entries", {
      id: own.water,
      localDate: DATE,
      containerId: own.container,
    }),
  );
  own.nutrient = newId();
  await made(
    as("owner", "POST", "/custom-nutrients", {
      id: own.nutrient,
      name: "Owner's nutrient",
      unit: "mg",
      sort: 0,
    }),
  );
  own.preset = newId();
  await made(
    as("owner", "PUT", `/goal-presets/${own.preset}`, {
      versionId: newId(),
      effectiveFrom: DATE,
      name: "Owner's preset",
      values: VALUES,
    }),
  );
  own.category = newId();
  await made(
    as("owner", "POST", "/measurement-categories", {
      id: own.category,
      name: "Owner's grip",
      unit: "kg",
      valueType: "number",
      perDay: "one",
      sort: 0,
    }),
  );
  own.measurement = newId();
  await made(
    as("owner", "POST", "/measurements", {
      id: own.measurement,
      localDate: DATE,
      kind: "waist",
      value: 86,
      note: "Owner's waist",
    }),
  );
  // Jobs are made by the routes of their kinds (from T2.14): seeded here.
  own.job = newId();
  const at = new Date().toISOString();
  await env.DB.prepare(
    `INSERT INTO jobs (id, member_id, kind, status, stage, input, work, attempts, version, created_at, updated_at)
     VALUES (?, ?, 'export', 'running', 'write', 'null', '{"cursor":null,"steps":0,"data":null}', 1, 1, ?, ?)`,
  )
    .bind(own.job, cast.owner.id, at, at)
    .run();
});

/** What the owner can read of their own rows: the same before the probes and after. */
async function ownersRows(): Promise<string[]> {
  const reads = [
    `/days/${DATE}`,
    `/foods/${own.food}`,
    `/meals/${own.meal}`,
    "/meal-types",
    "/weight-entries",
    "/water-containers",
    "/custom-nutrients",
    `/goal-presets?date=${DATE}`,
    "/foods/recent",
    "/meals/recent",
    `/jobs/${own.job}`,
    "/measurement-categories",
    `/check-in/${DATE}`,
  ];
  return await Promise.all(
    reads.map(async (path) => await (await as("owner", "GET", path)).text()),
  );
}

const day = (n: number) => `2026-11-${String(n).padStart(2, "0")}`;

/**
 * Each probe makes a request from an ID: the owner's, or one that does not
 * exist. Anything else it sends is new each time, so neither call is a
 * repeat of the other.
 */
const PROBES: { name: string; ref: () => string; request: (id: string) => Promise<Response> }[] = [
  {
    name: "GET a food",
    ref: () => own.food,
    request: (id) => as("otherMember", "GET", `/foods/${id}`),
  },
  {
    name: "PUT a food",
    ref: () => own.food,
    request: (id) =>
      as("otherMember", "PUT", `/foods/${id}`, {
        version: 1,
        name: "Changed",
        brand: null,
        barcode: null,
        basis: { amount: 100, unit: "g" },
        nutrients: { energy: 1 },
        portions: [],
        note: null,
        visibility: "private",
      }),
  },
  {
    name: "DELETE a food",
    ref: () => own.food,
    request: (id) => as("otherMember", "DELETE", `/foods/${id}`),
  },
  {
    name: "star a food",
    ref: () => own.food,
    request: (id) => as("otherMember", "PUT", `/favorites/${id}`),
  },
  {
    name: "unstar a food",
    ref: () => own.food,
    request: (id) => as("otherMember", "DELETE", `/favorites/${id}`),
  },
  {
    name: "a barcode",
    ref: () => own.barcode,
    request: (code) => as("otherMember", "GET", `/foods/by-barcode/${code}`),
  },
  {
    name: "log a food",
    ref: () => own.food,
    request: async (id) => {
      const types = (await (await as("otherMember", "GET", "/meal-types")).json()) as {
        mealTypes: { id: string }[];
      };
      return as("otherMember", "POST", "/diary-entries", {
        id: newId(),
        localDate: day(21),
        mealTypeId: types.mealTypes[0]?.id,
        foodId: id,
        quantity: 10,
        measure: { kind: "unit", unit: "g" },
      });
    },
  },
  {
    name: "log into a meal type",
    ref: () => own.mealType,
    request: (id) =>
      as("otherMember", "POST", "/diary-entries", {
        id: newId(),
        localDate: day(21),
        mealTypeId: id,
        foodId: newId(),
        quantity: 10,
        measure: { kind: "unit", unit: "g" },
      }),
  },
  {
    name: "a meal type's entries",
    ref: () => own.mealType,
    request: (id) => as("otherMember", "GET", `/meal-types/${id}/entries`),
  },
  {
    name: "PATCH a meal type",
    ref: () => own.mealType,
    request: (id) =>
      as("otherMember", "PATCH", `/meal-types/${id}`, { version: 1, name: "Changed" }),
  },
  {
    name: "DELETE a meal type",
    ref: () => own.mealType,
    request: (id) => as("otherMember", "DELETE", `/meal-types/${id}?entries=delete`),
  },
  {
    name: "copy a day's meal types",
    ref: () => own.mealType,
    request: (id) =>
      as(
        "otherMember",
        "POST",
        `/days/${day(22)}/copy`,
        { from: DATE, mealTypeIds: [id] },
        { "Idempotency-Key": newId() },
      ),
  },
  {
    name: "PATCH an entry",
    ref: () => own.entry,
    request: (id) =>
      as("otherMember", "PATCH", `/diary-entries/${id}`, { version: 1, quantity: 1 }),
  },
  {
    name: "DELETE an entry",
    ref: () => own.entry,
    request: (id) => as("otherMember", "DELETE", `/diary-entries/${id}`),
  },
  {
    name: "GET a meal",
    ref: () => own.meal,
    request: (id) => as("otherMember", "GET", `/meals/${id}`),
  },
  {
    name: "PUT a meal",
    ref: () => own.meal,
    request: (id) =>
      as("otherMember", "PUT", `/meals/${id}`, {
        version: 1,
        name: "Changed",
        note: null,
        visibility: "private",
        items: [],
      }),
  },
  {
    name: "DELETE a meal",
    ref: () => own.meal,
    request: (id) => as("otherMember", "DELETE", `/meals/${id}`),
  },
  {
    name: "log a meal",
    ref: () => own.meal,
    request: async (id) => {
      const types = (await (await as("otherMember", "GET", "/meal-types")).json()) as {
        mealTypes: { id: string }[];
      };
      return as(
        "otherMember",
        "POST",
        `/meals/${id}/log`,
        { localDate: day(23), mealTypeId: types.mealTypes[0]?.id, servings: 1 },
        { "Idempotency-Key": newId() },
      );
    },
  },
  {
    name: "a meal in a meal",
    ref: () => own.meal,
    request: (id) =>
      as("otherMember", "POST", "/meals", {
        id: newId(),
        name: "Theirs",
        note: null,
        visibility: "private",
        items: [{ id: newId(), kind: "meal", mealId: id, quantity: 1 }],
      }),
  },
  {
    name: "star a meal",
    ref: () => own.meal,
    request: (id) => as("otherMember", "PUT", `/meal-favorites/${id}`),
  },
  {
    name: "unstar a meal",
    ref: () => own.meal,
    request: (id) => as("otherMember", "DELETE", `/meal-favorites/${id}`),
  },
  {
    name: "PATCH a weight",
    ref: () => own.weight,
    request: (id) =>
      as("otherMember", "PATCH", `/weight-entries/${id}`, { version: 1, weightKg: 99 }),
  },
  {
    name: "DELETE a weight",
    ref: () => own.weight,
    request: (id) => as("otherMember", "DELETE", `/weight-entries/${id}`),
  },
  {
    name: "water from a container",
    ref: () => own.container,
    request: (id) =>
      as("otherMember", "POST", "/water-entries", {
        id: newId(),
        localDate: day(24),
        containerId: id,
      }),
  },
  {
    name: "PATCH a container",
    ref: () => own.container,
    request: (id) =>
      as("otherMember", "PATCH", `/water-containers/${id}`, { version: 1, name: "Changed" }),
  },
  {
    name: "DELETE a container",
    ref: () => own.container,
    request: (id) => as("otherMember", "DELETE", `/water-containers/${id}`),
  },
  {
    name: "PATCH water",
    ref: () => own.water,
    request: (id) =>
      as("otherMember", "PATCH", `/water-entries/${id}`, { version: 1, amountMl: 1 }),
  },
  {
    name: "DELETE water",
    ref: () => own.water,
    request: (id) => as("otherMember", "DELETE", `/water-entries/${id}`),
  },
  {
    name: "PATCH a custom nutrient",
    ref: () => own.nutrient,
    request: (id) =>
      as("otherMember", "PATCH", `/custom-nutrients/${id}`, { version: 1, name: "Changed" }),
  },
  {
    name: "DELETE a custom nutrient",
    ref: () => own.nutrient,
    request: (id) => as("otherMember", "DELETE", `/custom-nutrients/${id}`),
  },
  {
    name: "a goal naming a preset",
    ref: () => own.preset,
    request: (id) =>
      as("otherMember", "PUT", "/goal", {
        id: newId(),
        effectiveFrom: day(25),
        presetId: id,
        values: VALUES,
      }),
  },
  {
    name: "a plan naming a preset",
    ref: () => own.preset,
    request: (id) =>
      as("otherMember", "PUT", "/weekly-plan", {
        id: newId(),
        effectiveFrom: day(25),
        startDate: day(25),
        days: {
          monday: id,
          tuesday: null,
          wednesday: null,
          thursday: null,
          friday: null,
          saturday: null,
          sunday: null,
        },
        active: true,
      }),
  },
  {
    name: "DELETE a preset",
    ref: () => own.preset,
    request: (id) => as("otherMember", "DELETE", `/goal-presets/${id}?date=${day(26)}`),
  },
  {
    name: "GET a job",
    ref: () => own.job,
    request: (id) => as("otherMember", "GET", `/jobs/${id}`),
  },
  {
    name: "cancel a job",
    ref: () => own.job,
    request: (id) => as("otherMember", "POST", `/jobs/${id}/cancel`),
  },
  {
    name: "PATCH a measurement category",
    ref: () => own.category,
    request: (id) =>
      as("otherMember", "PATCH", `/measurement-categories/${id}`, { version: 1, archived: true }),
  },
  {
    name: "DELETE a measurement category",
    ref: () => own.category,
    request: (id) => as("otherMember", "DELETE", `/measurement-categories/${id}`),
  },
  {
    name: "a category's readings",
    ref: () => own.category,
    request: (id) => as("otherMember", "GET", `/measurement-categories/${id}/readings`),
  },
  {
    name: "log into a category",
    ref: () => own.category,
    request: (id) =>
      as("otherMember", "POST", "/measurements", {
        id: newId(),
        localDate: day(27),
        kind: `custom:${id}`,
        value: 40,
      }),
  },
  {
    name: "a category's history",
    ref: () => own.category,
    request: (id) =>
      as("otherMember", "GET", `/measurements?kind=custom:${id}&from=2026-01-01&to=2026-12-31`),
  },
  {
    name: "PATCH a measurement",
    ref: () => own.measurement,
    request: (id) =>
      as("otherMember", "PATCH", `/measurements/${id}`, { version: 1, values: { value: 99 } }),
  },
  {
    name: "DELETE a measurement",
    ref: () => own.measurement,
    request: (id) => as("otherMember", "DELETE", `/measurements/${id}`),
  },
  {
    name: "remove a measurement from a day",
    ref: () => own.measurement,
    request: (id) =>
      as(
        "otherMember",
        "POST",
        `/measurements/days/${DATE}`,
        { set: [], remove: [id] },
        { "Idempotency-Key": newId() },
      ),
  },
];

describe("another member's row IDs, through the caller's own profile (T1.23)", () => {
  let before: string[];

  beforeAll(async () => {
    before = await ownersRows();
  });

  it.each(PROBES.map((probe) => [probe.name, probe] as const))(
    "%s answers as for an ID that does not exist",
    async (_name, probe) => {
      const theirs = await shape(await probe.request(probe.ref()));
      const nobodys = await shape(
        await probe.request(probe.ref() === own.barcode ? "4006381333948" : newId()),
      );
      expect(theirs).toEqual(nobodys);
      // A well-formed request: the handler, not validation, gave this answer.
      expect(nobodys.status, nobodys.body).not.toBe(400);
    },
  );

  it("leaves the owner's rows as they were", async () => {
    expect(await ownersRows()).toEqual(before);
  });

  it("finds nothing of the owner's in the other member's lists", async () => {
    const reads = [
      "/foods",
      "/foods?q=porridge",
      "/foods/recent",
      "/meals",
      "/meals/recent",
      "/meal-types",
      `/days/${DATE}`,
      "/weight-entries",
      "/water-containers",
      "/custom-nutrients",
      `/goal-presets?date=${DATE}`,
      "/jobs",
      "/measurement-categories",
      `/check-in/${DATE}`,
      `/check-in/${day(28)}`,
      `/measurements?kind=waist&from=2026-01-01&to=2026-12-31`,
    ];
    for (const path of reads) {
      const text = await (await as("otherMember", "GET", path)).text();
      for (const id of Object.values(own)) expect(text, path).not.toContain(id);
      expect(text, path).not.toContain("Owner's");
    }
  });
});
