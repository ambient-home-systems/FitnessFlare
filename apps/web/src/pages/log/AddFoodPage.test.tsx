import {
  DEFAULT_SETTINGS,
  type Food,
  type Meal,
  type MealType,
  type ProviderFood,
} from "@fitnessflare/schema";
import { alexMe, FIXTURE_TIME, fixtureId } from "@fitnessflare/schema/fixtures";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { markSignedIn } from "../../api/session";
import { strings } from "../../strings";
import { renderAt, type StubAnswer, type StubRequest, stubApi } from "../../test-utils";

// T1.16's checks: a food is found and logged in a few taps; the suggested
// meal follows the time of day; Recent and Favourites work; a provider's
// result is saved only when it is logged (or saved, or starred).

const T = FIXTURE_TIME;
const P = `/profiles/${alexMe.member.id}`;
const ok = (body: unknown): StubAnswer => ({ status: 200, body });

function mealType(n: number, name: string, time: string | null): MealType {
  return {
    id: fixtureId(0x80, n),
    name,
    systemKey: null,
    defaultTime: time as MealType["defaultTime"],
    sort: n,
    hidden: false,
    version: 1,
    createdAt: T,
    updatedAt: T,
  };
}
const BREAKFAST = mealType(1, "Breakfast", "06:00");
const LUNCH = mealType(2, "Lunch", "11:00");
const DINNER = mealType(3, "Dinner", "17:00");
const SNACK = mealType(4, "Snack", null);
const TYPES = [BREAKFAST, LUNCH, DINNER, SNACK];

function food(n: number, name: string, fields: Partial<Food> = {}): Food {
  return {
    id: fixtureId(0x81, n),
    mine: true,
    visibility: "household",
    name,
    brand: null,
    barcode: null,
    source: "custom",
    sourceId: null,
    basis: { amount: 100, unit: "g" },
    nutrients: { energy: 100 },
    portions: [],
    note: null,
    favourite: false,
    version: 1,
    createdAt: T,
    updatedAt: T,
    ...fields,
  };
}
const OATS = food(1, "Porridge oats", { nutrients: { energy: 380, protein: 13 } });
const YOGHURT = food(2, "Greek yoghurt", { mine: false, favourite: true });
const APPLE = food(3, "Apple", { favourite: true });

const STIR_FRY: Meal = {
  id: fixtureId(0x82, 1),
  mine: true,
  visibility: "household",
  name: "Stir fry",
  note: null,
  items: [
    {
      id: fixtureId(0x83, 1),
      kind: "food",
      foodId: OATS.id,
      quantity: 50,
      measure: { kind: "unit", unit: "g" },
      name: OATS.name,
      food: OATS,
    },
  ],
  favourite: true,
  version: 1,
  createdAt: T,
  updatedAt: T,
};

const BARISTA: ProviderFood = {
  provider: "off",
  sourceId: "5012345678900",
  name: "Barista oat drink",
  brand: "Glen Farm",
  barcode: "5012345678900",
  basis: { amount: 100, unit: "ml" },
  nutrients: { energy: 59 },
  portions: [
    { id: fixtureId(0x84, 1), name: "glass", plural: "glasses", size: 250, isDefault: true },
  ],
};

/** The server's answer to a logged entry: the entry as sent, with what the server adds. */
function logged(body: unknown): StubAnswer {
  const sent = body as Record<string, unknown>;
  return {
    status: 201,
    body: {
      entry: {
        ...sent,
        sort: 0,
        mealLogId: null,
        meal: null,
        name: "Logged",
        brand: null,
        factor: 1,
        snapshot: { basis: { amount: 100, unit: "g" }, nutrients: { energy: 100 }, portions: [] },
        totals: { energy: 100 },
        loggedAt: T,
        version: 1,
        createdAt: T,
        updatedAt: T,
      },
    },
  };
}

/** The answers for Alex's Add food, with what each test changes. */
function answers(extra: Record<string, StubAnswer | ((r: StubRequest) => StubAnswer)> = {}) {
  return {
    "GET /me": ok(alexMe),
    [`GET ${P}/settings`]: ok({ settings: DEFAULT_SETTINGS, version: 0 }),
    [`GET ${P}/meal-types`]: ok({ mealTypes: TYPES }),
    [`GET ${P}/foods/recent`]: ok({
      foods: [
        {
          food: OATS,
          last: {
            quantity: 45,
            measure: { kind: "unit", unit: "g" },
            loggedAt: "2026-11-29T08:00:00.000Z",
          },
        },
      ],
    }),
    [`GET ${P}/meals/recent`]: ok({
      meals: [{ meal: STIR_FRY, last: { servings: 1, loggedAt: "2026-11-30T18:00:00.000Z" } }],
    }),
    [`GET ${P}/foods`]: ({ url }: StubRequest) =>
      url.searchParams.get("whose") === "favourites"
        ? ok({ foods: [YOGHURT, APPLE] })
        : ok({ foods: url.searchParams.get("q") === "oat" ? [OATS] : [] }),
    [`GET ${P}/meals`]: ({ url }: StubRequest) =>
      ok({ meals: url.searchParams.get("whose") === "favourites" ? [STIR_FRY] : [STIR_FRY] }),
    "GET /providers/foods/search": ({ url }: StubRequest) =>
      url.searchParams.get("provider") === "off"
        ? ok({ provider: "off", status: "ok", foods: [BARISTA] })
        : ok({ provider: "usda", status: "unavailable", foods: [] }),
    ...extra,
  };
}

beforeEach(() => {
  // Half past twelve on the phone: lunch is suggested.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 1, 12, 30));
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  markSignedIn();
});

/** The meal Add food will log to, as its picker shows it. */
const targetMeal = () =>
  (screen.getAllByLabelText(strings.log.target.meal)[0] as HTMLSelectElement).value;

describe("Log for a member who does not track food (T3.12)", () => {
  it("lists no food and says where to turn it on", async () => {
    stubApi(
      answers({
        [`GET ${P}/settings`]: ok({ settings: { ...DEFAULT_SETTINGS, food: false }, version: 0 }),
      }),
    );
    await renderAt("/log");
    const turnOn = await screen.findByRole("link", { name: strings.training.log.foodOff.turnOn });
    expect(turnOn.getAttribute("href")).toBe("/more/food-and-training");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(strings.shell.logNoFood);
    expect(screen.queryByText(OATS.name)).toBeNull();
  });
});

describe("Add food on real data", () => {
  it("lists recent foods and meals, most recent first, and logs one in two taps", async () => {
    const sent: unknown[] = [];
    const calls = stubApi(
      answers({
        [`POST ${P}/diary-entries`]: ({ body }) => {
          sent.push(body);
          return logged(body);
        },
      }),
    );
    const { router } = await renderAt("/log");

    const rows = await screen.findAllByRole("button", { name: /Porridge oats|Stir fry/ });
    expect(rows.length).toBeGreaterThan(0);
    const names = screen
      .getAllByRole("listitem")
      .map((li) => li.textContent ?? "")
      .filter((text) => /Porridge oats|Stir fry/.test(text));
    // The meal was logged last, so it comes first.
    expect(names[0]).toMatch(/Stir fry/);
    expect(names[1]).toMatch(/Porridge oats/);
    // The suggested meal follows the phone's time: lunch at half past twelve.
    expect(targetMeal()).toBe(LUNCH.id);

    fireEvent.click(screen.getByRole("button", { name: /Porridge oats/ }));
    // The sheet opens with the amount last logged.
    expect(
      ((await screen.findByLabelText(strings.log.sheet.amount)) as HTMLInputElement).value,
    ).toBe("45");
    fireEvent.click(screen.getByRole("button", { name: strings.log.sheet.log }));

    await waitFor(() => expect(router.state.location.pathname).toBe("/today"));
    expect(sent).toEqual([
      expect.objectContaining({
        localDate: "2026-12-01",
        mealTypeId: LUNCH.id,
        foodId: OATS.id,
        quantity: 45,
        measure: { kind: "unit", unit: "g" },
        note: null,
      }),
    ]);
    // Nothing was saved to the library on the way.
    expect(calls.filter((call) => call === `POST ${P}/foods`)).toEqual([]);
  });

  it("suggests breakfast in the morning, and takes the meal and day Today's + names", async () => {
    vi.setSystemTime(new Date(2026, 11, 1, 7, 15));
    stubApi(answers());
    const first = await renderAt("/log");
    await screen.findAllByRole("button", { name: /Porridge oats/ });
    expect(targetMeal()).toBe(BREAKFAST.id);
    first.unmount();

    await renderAt(`/log?date=2026-11-28&meal=${SNACK.id}`);
    await screen.findAllByRole("button", { name: /Porridge oats/ });
    expect(targetMeal()).toBe(SNACK.id);
    expect((screen.getByLabelText(strings.log.target.day) as HTMLInputElement).value).toBe(
      "2026-11-28",
    );
    // Scan logs to the same meal and day.
    const scan = screen.getByRole("link", { name: strings.log.search.scanLabel });
    expect(scan.getAttribute("href")).toBe(`/log/scan?date=2026-11-28&meal=${SNACK.id}`);
  });

  it("lists favourite foods and meals by name", async () => {
    stubApi(answers());
    await renderAt("/log");
    fireEvent.click(await screen.findByRole("radio", { name: strings.log.lists.favourites }));
    await screen.findByRole("button", { name: /Greek yoghurt/ });
    // A food opens the log sheet; a meal leads to its own screen.
    const names = screen
      .getAllByRole("listitem")
      .map((li) => li.textContent ?? "")
      .filter((text) => /Apple|Greek yoghurt|Stir fry/.test(text));
    expect(names.map((n) => n.match(/Apple|Greek yoghurt|Stir fry/)?.[0])).toEqual([
      "Apple",
      "Greek yoghurt",
      "Stir fry",
    ]);
  });

  it("saves a provider's food only when it is logged, then logs the saved food", async () => {
    const savedId = fixtureId(0x85, 1);
    const order: string[] = [];
    const sentFood: unknown[] = [];
    const sentEntry: unknown[] = [];
    const calls = stubApi(
      answers({
        [`POST ${P}/foods`]: ({ body }) => {
          order.push("save");
          sentFood.push(body);
          const b = body as { portions: Food["portions"] };
          return {
            status: 201,
            body: {
              food: food(9, BARISTA.name, {
                id: savedId,
                brand: BARISTA.brand,
                source: "off",
                sourceId: BARISTA.sourceId,
                basis: BARISTA.basis,
                nutrients: BARISTA.nutrients,
                portions: b.portions,
              }),
            },
          };
        },
        [`POST ${P}/diary-entries`]: ({ body }) => {
          order.push("log");
          sentEntry.push(body);
          return logged(body);
        },
      }),
    );
    const { router } = await renderAt("/log");
    fireEvent.change(await screen.findByLabelText(strings.log.search.label), {
      target: { value: "oat" },
    });
    await screen.findByRole("button", { name: /Porridge oats/ });
    fireEvent.click(screen.getByRole("button", { name: strings.log.results.online("oat") }));

    // Open Food Facts answers; USDA did not, and says so alone.
    const barista = await screen.findByRole("button", { name: /Barista oat drink/ });
    expect(screen.getByText(strings.log.results.providerDown(strings.log.marks.usda))).toBeTruthy();
    fireEvent.click(barista);
    await screen.findByLabelText(strings.log.sheet.amount);
    // Looking saves nothing.
    expect(calls.filter((call) => call === `POST ${P}/foods`)).toEqual([]);

    fireEvent.click(screen.getByRole("button", { name: strings.log.sheet.log }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/today"));
    expect(order).toEqual(["save", "log"]);
    expect(sentFood).toEqual([
      expect.objectContaining({
        name: "Barista oat drink",
        source: "off",
        sourceId: BARISTA.sourceId,
        visibility: "household",
      }),
    ]);
    expect(sentEntry).toEqual([
      expect.objectContaining({
        foodId: savedId,
        quantity: 1,
        measure: { kind: "portion", id: BARISTA.portions[0]?.id },
      }),
    ]);
  });

  it("keeps the sheet open with what was typed when logging fails", async () => {
    stubApi(
      answers({
        [`POST ${P}/diary-entries`]: {
          status: 500,
          body: { error: { code: "internal", message: "No" } },
        },
      }),
    );
    await renderAt("/log");
    fireEvent.click(await screen.findByRole("button", { name: /Porridge oats/ }));
    const amount = await screen.findByLabelText(strings.log.sheet.amount);
    fireEvent.change(amount, { target: { value: "60" } });
    fireEvent.click(screen.getByRole("button", { name: strings.log.sheet.log }));
    expect(await screen.findByText(strings.log.sheet.failed)).toBeTruthy();
    expect((screen.getByLabelText(strings.log.sheet.amount) as HTMLInputElement).value).toBe("60");
  });

  it("stars a provider's food by saving it first", async () => {
    const savedId = fixtureId(0x85, 2);
    const order: string[] = [];
    stubApi(
      answers({
        [`POST ${P}/foods`]: () => {
          order.push("save");
          return {
            status: 201,
            body: { food: food(10, BARISTA.name, { id: savedId, source: "off", sourceId: "x" }) },
          };
        },
        [`PUT ${P}/favorites/${savedId}`]: () => {
          order.push("star");
          return { status: 204 };
        },
      }),
    );
    await renderAt("/log");
    fireEvent.change(await screen.findByLabelText(strings.log.search.label), {
      target: { value: "oat" },
    });
    fireEvent.click(await screen.findByRole("button", { name: strings.log.results.online("oat") }));
    fireEvent.click(await screen.findByRole("button", { name: /Barista oat drink/ }));
    fireEvent.click(
      await screen.findByRole("button", { name: strings.log.sheet.star("Barista oat drink") }),
    );
    await waitFor(() => expect(order).toEqual(["save", "star"]));
    expect(
      await screen.findByRole("button", {
        name: strings.log.sheet.unstar("Barista oat drink"),
      }),
    ).toBeTruthy();
  });
});
