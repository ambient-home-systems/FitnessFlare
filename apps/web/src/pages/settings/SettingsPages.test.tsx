import {
  type CreateMealTypeRequest,
  type CreateWaterContainerRequest,
  type DayResponse,
  DEFAULT_SETTINGS,
  type MealType,
  NEW_MEMBER_GOAL,
  type PutSettingsRequest,
  type Settings,
  type WaterContainer,
} from "@fitnessflare/schema";
import { alexMe, FIXTURE_TIME, fixtureId } from "@fitnessflare/schema/fixtures";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { markSignedIn } from "../../api/session";
import { strings } from "../../strings";
import { renderAt, type StubAnswer, type StubRequest, stubApi } from "../../test-utils";
import { energyNumber, nutrientName } from "../today/format";

// T1.20's checks: switching kilocalories to kilojoules changes every screen
// and no stored value; a nutrient set to "maximum" reads as a limit on Today.
// And the rest of the Food and units settings on real data.

afterEach(() => {
  cleanup();
  markSignedIn();
});

const T = FIXTURE_TIME;
const P = `/profiles/${alexMe.member.id}`;
const DATE = "2026-11-30";
const s = strings.settings;
const ok = (body: unknown): StubAnswer => ({ status: 200, body });

type Answers = Record<string, StubAnswer | ((r: StubRequest) => StubAnswer)>;

/** Every request but a read: what a screen wrote. */
function writes(calls: string[]) {
  return calls.filter((call) => !call.startsWith("GET "));
}

function mealType(n: number, name: string, fields: Partial<MealType> = {}): MealType {
  return {
    id: fixtureId(0x60, n),
    name,
    systemKey: null,
    defaultTime: null,
    sort: n,
    hidden: false,
    version: 1,
    createdAt: T,
    updatedAt: T,
    ...fields,
  };
}
const BREAKFAST = mealType(0, "Breakfast", { systemKey: "breakfast", defaultTime: "06:00" });
const SUPPER = mealType(1, "Supper", { defaultTime: "20:00" });

/** A day with 2,000 kcal typed as the goal, 10 g of fibre eaten and 30 g its goal. */
function day(): DayResponse {
  return {
    date: DATE,
    mealTypes: [BREAKFAST],
    entries: [
      {
        id: fixtureId(0x62, 1),
        localDate: DATE,
        mealTypeId: BREAKFAST.id,
        sort: 0,
        foodId: null,
        mealLogId: null,
        meal: null,
        name: "Oat porridge",
        brand: null,
        quantity: 100,
        measure: { kind: "unit", unit: "g" },
        factor: 1,
        snapshot: {
          basis: { amount: 100, unit: "g" },
          nutrients: { energy: 1500, fiber: 10 },
          portions: [],
        },
        totals: { energy: 1500, fiber: 10 },
        note: null,
        loggedAt: T,
        version: 1,
        createdAt: T,
        updatedAt: T,
      },
    ],
    water: { entries: [], totalMl: 0, containers: [] },
    totals: { energy: 1500, fiber: 10 },
    goal: {
      values: {
        ...NEW_MEMBER_GOAL,
        energy: { kind: "typed", kcal: 2000 },
        others: [{ key: "fiber", amount: 30 }],
      },
      source: { kind: "usual", since: null },
      energy: {
        age: null,
        under18: false,
        held: [],
        standardFloor: { kcal: 1200, by: "minimum" },
        calculation: { kind: "missing", formula: "mifflin", missing: ["weight"] },
        typed: { kcal: 2000, underFloor: false, raisedTo: null },
        target: 2000,
        setBy: "typed",
      },
      macros: { protein: 100, carbs: 250, fat: 66.7 },
    },
    customNutrients: [],
  };
}

const today = (settings: Settings): Answers => ({
  "GET /me": ok(alexMe),
  [`GET ${P}/days/${DATE}`]: ok(day()),
  [`GET ${P}/settings`]: ok({ settings, version: 2 }),
  [`GET ${P}/foods/recent`]: ok({ foods: [] }),
});

describe("units", () => {
  it("switching to kilojoules saves only the unit, and Today then shows kilojoules", async () => {
    const sent: PutSettingsRequest[] = [];
    const calls = stubApi({
      "GET /me": ok(alexMe),
      [`GET ${P}/settings`]: ok({ settings: DEFAULT_SETTINGS, version: 2 }),
      [`PUT ${P}/settings`]: ({ body }) => {
        sent.push(body as PutSettingsRequest);
        return ok({ settings: (body as PutSettingsRequest).settings, version: 3 });
      },
    });
    await renderAt("/more/units");
    fireEvent.change(await screen.findByLabelText(s.units.energy), { target: { value: "kj" } });
    fireEvent.click(screen.getByRole("button", { name: s.save }));
    await waitFor(() => expect(sent).toHaveLength(1));
    // The whole settings as read, but the energy unit: nothing stored in a unit is sent.
    expect(sent[0]).toEqual({
      version: 2,
      settings: { ...DEFAULT_SETTINGS, units: { ...DEFAULT_SETTINGS.units, energy: "kj" } },
    });
    expect(writes(calls)).toEqual([`PUT ${P}/settings`]);
    expect(await screen.findByRole("button", { name: s.saved })).toBeTruthy();
    cleanup();

    // Today, from the same stored kilocalories, in kilojoules.
    const kj = { ...DEFAULT_SETTINGS, units: { ...DEFAULT_SETTINGS.units, energy: "kj" as const } };
    stubApi(today(kj));
    await renderAt(`/today?date=${DATE}`);
    expect((await screen.findAllByText(energyNumber(2000, "kj"))).length).toBeGreaterThan(0);
    expect(screen.queryByText(energyNumber(2000, "kcal"))).toBeNull();
  });
});

describe("the tab bar (T3.12)", () => {
  it("saves Foods as the member's choice and nothing else", async () => {
    const sent: PutSettingsRequest[] = [];
    const calls = stubApi({
      "GET /me": ok(alexMe),
      [`GET ${P}/settings`]: ok({ settings: DEFAULT_SETTINGS, version: 2 }),
      [`PUT ${P}/settings`]: ({ body }) => {
        sent.push(body as PutSettingsRequest);
        return ok({ settings: (body as PutSettingsRequest).settings, version: 3 });
      },
    });
    await renderAt("/more/food-and-training");
    const training = await screen.findByRole("radio", {
      name: new RegExp(`^${s.foodAndTraining.choices.training.label}`),
    });
    expect((training as HTMLInputElement).checked).toBe(true);
    fireEvent.click(
      screen.getByRole("radio", { name: new RegExp(`^${s.foodAndTraining.choices.foods.label}`) }),
    );
    fireEvent.click(screen.getByRole("button", { name: s.save }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toEqual({ version: 2, settings: { ...DEFAULT_SETTINGS, tab: "foods" } });
    expect(writes(calls)).toEqual([`PUT ${P}/settings`]);
  });
});

describe("Track food (T3.12)", () => {
  it("turning it off saves Training in the tab bar with food off", async () => {
    const sent: PutSettingsRequest[] = [];
    stubApi({
      "GET /me": ok(alexMe),
      [`GET ${P}/settings`]: ok({ settings: { ...DEFAULT_SETTINGS, tab: "foods" }, version: 2 }),
      [`PUT ${P}/settings`]: ({ body }) => {
        sent.push(body as PutSettingsRequest);
        return ok({ settings: (body as PutSettingsRequest).settings, version: 3 });
      },
    });
    await renderAt("/more/food-and-training");
    fireEvent.click(await screen.findByRole("switch", { name: s.foodAndTraining.food }));
    fireEvent.click(screen.getByRole("button", { name: s.save }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toEqual({
      version: 2,
      settings: { ...DEFAULT_SETTINGS, tab: "training", food: false },
    });
  });
});

describe("nutrients", () => {
  it("a nutrient set to maximum is saved as the member's direction, and reads as a limit on Today", async () => {
    const sent: PutSettingsRequest[] = [];
    const shown = { ...DEFAULT_SETTINGS, shown: ["fiber" as const] };
    stubApi({
      "GET /me": ok(alexMe),
      [`GET ${P}/settings`]: ok({ settings: shown, version: 4 }),
      [`GET ${P}/custom-nutrients`]: ok({ nutrients: [] }),
      [`PUT ${P}/settings`]: ({ body }) => {
        sent.push(body as PutSettingsRequest);
        return ok({ settings: (body as PutSettingsRequest).settings, version: 5 });
      },
    });
    await renderAt("/more/nutrients");
    const fibre = nutrientName({ key: "fiber" });
    fireEvent.change(await screen.findByRole("combobox", { name: fibre }), {
      target: { value: "maximum" },
    });
    fireEvent.click(screen.getByRole("button", { name: s.save }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toEqual({
      version: 4,
      settings: { ...shown, directions: { fiber: "maximum" } },
    });
    cleanup();

    // Without the change, 10 g of a 30 g goal is something to reach; with it, a limit.
    stubApi(today(shown));
    await renderAt(`/today?date=${DATE}`);
    expect(await screen.findByText(strings.today.reading.toGo("20 g"))).toBeTruthy();
    cleanup();
    stubApi(today({ ...shown, directions: { fiber: "maximum" } }));
    await renderAt(`/today?date=${DATE}`);
    expect(await screen.findByText(strings.today.reading.underLimit("20 g"))).toBeTruthy();
  });

  it("makes a nutrient of the member's own, and shows it on Today by its new key", async () => {
    const created: unknown[] = [];
    const saves: PutSettingsRequest[] = [];
    stubApi({
      "GET /me": ok(alexMe),
      [`GET ${P}/settings`]: ok({ settings: DEFAULT_SETTINGS, version: 1 }),
      [`GET ${P}/custom-nutrients`]: ok({ nutrients: [] }),
      [`POST ${P}/custom-nutrients`]: ({ body }) => {
        created.push(body);
        const { id, name, unit, sort } = body as {
          id: string;
          name: string;
          unit: string;
          sort: number;
        };
        return {
          status: 201,
          body: {
            nutrient: {
              id,
              key: `custom:${id}`,
              name,
              unit,
              sort,
              version: 1,
              createdAt: T,
              updatedAt: T,
            },
          },
        };
      },
      [`PUT ${P}/settings`]: ({ body }) => {
        saves.push(body as PutSettingsRequest);
        return ok({ settings: (body as PutSettingsRequest).settings, version: 2 });
      },
    });
    await renderAt("/more/nutrients");
    fireEvent.change(await screen.findByLabelText(s.nutrients.customName), {
      target: { value: "Omega-3" },
    });
    fireEvent.click(screen.getByRole("button", { name: s.nutrients.addCustom }));
    fireEvent.click(screen.getByRole("switch", { name: "Omega-3" }));
    fireEvent.click(screen.getByRole("button", { name: s.save }));
    await waitFor(() => expect(saves).toHaveLength(1));
    const saved = saves[0];
    expect(created).toHaveLength(1);
    const id = (created[0] as { id: string }).id;
    expect(created[0]).toMatchObject({ name: "Omega-3", unit: "mg" });
    expect(saved?.settings.shown).toContain(`custom:${id}`);
    expect(saved?.settings.shown.some((key) => key.includes("new-"))).toBe(false);
  });
});

describe("meal types", () => {
  it("asks how many entries one has before its delete question, then moves them", async () => {
    const deleted: string[] = [];
    stubApi({
      "GET /me": ok(alexMe),
      [`GET ${P}/meal-types`]: ok({ mealTypes: [BREAKFAST, SUPPER] }),
      [`GET ${P}/meal-types/${SUPPER.id}/entries`]: ok({ entries: 3 }),
      [`DELETE ${P}/meal-types/${SUPPER.id}`]: ({ url }) => {
        deleted.push(url.search);
        return { status: 204 };
      },
    });
    await renderAt("/more/meal-types");
    fireEvent.click(await screen.findByRole("button", { name: s.mealTypes.delete("Supper") }));
    const sheet = await screen.findByRole("dialog", { name: s.mealTypes.deleteTitle("Supper") });
    expect(within(sheet).getByText(s.mealTypes.entries(3))).toBeTruthy();
    fireEvent.click(within(sheet).getByRole("button", { name: s.mealTypes.moveAndDelete }));
    await waitFor(() =>
      expect(deleted).toEqual([`?entries=move&to=${encodeURIComponent(BREAKFAST.id)}`]),
    );
  });

  it("adds one and saves a changed time, in order", async () => {
    const created: CreateMealTypeRequest[] = [];
    const patched: unknown[] = [];
    stubApi({
      "GET /me": ok(alexMe),
      [`GET ${P}/meal-types`]: ok({ mealTypes: [BREAKFAST, SUPPER] }),
      [`POST ${P}/meal-types`]: ({ body }) => {
        created.push(body as CreateMealTypeRequest);
        return { status: 201, body: { mealType: mealType(2, "Pre-workout") } };
      },
      [`PATCH ${P}/meal-types/${SUPPER.id}`]: ({ body }) => {
        patched.push(body);
        return ok({ mealType: SUPPER });
      },
    });
    await renderAt("/more/meal-types");
    const times = await screen.findAllByLabelText(s.mealTypes.time);
    fireEvent.change(times[1] as HTMLElement, { target: { value: "19:30" } });
    const names = screen.getAllByLabelText(s.mealTypes.newName);
    fireEvent.change(names[names.length - 1] as HTMLElement, { target: { value: "Pre-workout" } });
    fireEvent.click(screen.getByRole("button", { name: s.mealTypes.create }));
    fireEvent.click(screen.getByRole("button", { name: s.save }));
    await waitFor(() => expect(created).toHaveLength(1));
    expect(created[0]).toMatchObject({ name: "Pre-workout", defaultTime: null, sort: 2 });
    expect(patched).toEqual([{ version: 1, defaultTime: "19:30" }]);
  });
});

describe("water containers", () => {
  it("adds one and saves the new order", async () => {
    const glass: WaterContainer = {
      id: fixtureId(0x61, 1),
      name: "Glass",
      volumeMl: 250,
      hydrationFactor: 1,
      sort: 0,
      version: 1,
      createdAt: T,
      updatedAt: T,
    };
    const created: CreateWaterContainerRequest[] = [];
    stubApi({
      "GET /me": ok(alexMe),
      [`GET ${P}/settings`]: ok({
        settings: { ...DEFAULT_SETTINGS, units: { ...DEFAULT_SETTINGS.units, water: "ml" } },
        version: 1,
      }),
      [`GET ${P}/water-containers`]: ok({ containers: [glass] }),
      [`POST ${P}/water-containers`]: ({ body }) => {
        created.push(body as CreateWaterContainerRequest);
        return { status: 201, body: { container: { ...glass, ...(body as object) } } };
      },
    });
    await renderAt("/more/containers");
    fireEvent.change(await screen.findByLabelText(s.containers.name), {
      target: { value: "Bottle" },
    });
    fireEvent.change(screen.getByLabelText(s.containers.size(strings.units.ml)), {
      target: { value: "750" },
    });
    fireEvent.click(screen.getByRole("button", { name: s.containers.create }));
    fireEvent.click(screen.getByRole("button", { name: s.save }));
    await waitFor(() => expect(created).toHaveLength(1));
    expect(created[0]).toMatchObject({
      name: "Bottle",
      volumeMl: 750,
      hydrationFactor: 1,
      sort: 1,
    });
  });
});

describe("profile", () => {
  it("saves a changed time zone to the member's own row, and the profile untouched", async () => {
    const calls = stubApi({
      "GET /me": ok(alexMe),
      [`GET ${P}/settings`]: ok({ settings: DEFAULT_SETTINGS, version: 1 }),
      [`GET ${P}/profile`]: ok({ profile: null }),
      "PATCH /me": ({ body }) => ok({ member: { ...alexMe.member, ...(body as object) } }),
    });
    await renderAt("/more/profile");
    const zone = alexMe.member.timeZone === "Asia/Tokyo" ? "Europe/Paris" : "Asia/Tokyo";
    fireEvent.change(await screen.findByLabelText(s.profile.timeZone), {
      target: { value: zone },
    });
    fireEvent.click(screen.getByRole("button", { name: s.save }));
    await waitFor(() => expect(writes(calls)).toEqual(["PATCH /me"]));
  });
});
