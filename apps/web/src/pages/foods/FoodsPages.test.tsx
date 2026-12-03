import {
  type CreateFoodRequest,
  type CreateMealRequest,
  DEFAULT_SETTINGS,
  type Food,
  Id,
  type Meal,
  type MealType,
} from "@fitnessflare/schema";
import { alexMe, FIXTURE_TIME, fixtureId } from "@fitnessflare/schema/fixtures";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { markSignedIn } from "../../api/session";
import { strings } from "../../strings";
import { renderAt, type StubAnswer, type StubRequest, stubApi } from "../../test-utils";

// T1.18's checks: a custom food with two portions is created and logged;
// validation shows on its field; a conflict is shown, not overwritten;
// leaving with unsaved changes asks. And meals: made, logged once with a
// key, and a private food in a household meal asks first.

const T = FIXTURE_TIME;
const P = `/profiles/${alexMe.member.id}`;
const ok = (body: unknown): StubAnswer => ({ status: 200, body });
const t = strings.foods;
const kcal = strings.units[DEFAULT_SETTINGS.units.energy];
const BACK = strings.shell.back(t.item.back);

const LUNCH: MealType = {
  id: fixtureId(0x88, 1),
  name: "Lunch",
  systemKey: null,
  defaultTime: "11:00",
  sort: 0,
  hidden: false,
  version: 1,
  createdAt: T,
  updatedAt: T,
};

function food(n: number, name: string, fields: Partial<Food> = {}): Food {
  return {
    id: fixtureId(0x89, n),
    mine: true,
    visibility: "household",
    name,
    brand: null,
    barcode: null,
    source: "custom",
    sourceId: null,
    basis: { amount: 100, unit: "g" },
    nutrients: { energy: 250, protein: 9, carbs: 40, fat: 5 },
    portions: [],
    note: null,
    favourite: false,
    version: 1,
    createdAt: T,
    updatedAt: T,
    ...fields,
  };
}

type Answers = Record<string, StubAnswer | ((r: StubRequest) => StubAnswer)>;
const base = (extra: Answers = {}): Answers => ({
  "GET /me": ok(alexMe),
  [`GET ${P}/settings`]: ok({ settings: DEFAULT_SETTINGS, version: 0 }),
  [`GET ${P}/custom-nutrients`]: ok({ nutrients: [] }),
  [`GET ${P}/meal-types`]: ok({ mealTypes: [LUNCH] }),
  [`GET ${P}/foods`]: ok({ foods: [] }),
  [`GET ${P}/meals`]: ok({ meals: [] }),
  ...extra,
});

afterEach(() => {
  cleanup();
  markSignedIn();
});

const field = (label: string, index = 0) => screen.getAllByLabelText(label)[index] as HTMLElement;
const type = (label: string, value: string, index = 0) =>
  fireEvent.change(field(label, index), { target: { value } });

describe("the food editor on real data", () => {
  it("creates a custom food with two portions, opens it, and logs it by its default portion", async () => {
    let saved: Food | null = null;
    const sent: unknown[] = [];
    const answers: Answers = base({
      [`POST ${P}/foods`]: ({ body }) => {
        const request = body as CreateFoodRequest;
        sent.push(request);
        const { id, source, sourceId, ...rest } = request;
        saved = food(1, rest.name, { ...rest, id, source, sourceId });
        // Saved, it can be opened.
        answers[`GET ${P}/foods/${id}`] = ok({ food: saved, inMyMeals: 0 });
        return { status: 201, body: { food: saved } };
      },
      [`POST ${P}/diary-entries`]: ({ body }) => {
        sent.push(body);
        return { status: 500, body: { error: { code: "internal", message: "Stop here" } } };
      },
    });
    stubApi(answers);
    const { router } = await renderAt("/foods/new?name=%22Seeded%20loaf%22");
    await screen.findByRole("button", { name: t.editor.save });
    // The name searched for in Add food is filled in.
    expect((field(t.editor.name) as HTMLInputElement).value).toBe("Seeded loaf");

    type(t.editor.energy(kcal), "250");
    fireEvent.click(screen.getByRole("button", { name: t.editor.addPortion }));
    fireEvent.click(screen.getByRole("button", { name: t.editor.addPortion }));
    type(t.editor.portionName, "slice", 1);
    type(t.editor.portionSize("g"), "40", 0);
    type(t.editor.portionName, "loaf", 2);
    type(t.editor.portionSize("g"), "800", 1);
    fireEvent.click(screen.getAllByLabelText(t.editor.portionDefault)[0] as HTMLElement);
    fireEvent.click(screen.getByRole("button", { name: t.editor.save }));

    await waitFor(() => expect(saved).not.toBeNull());
    const request = sent[0] as CreateFoodRequest;
    expect(request).toMatchObject({
      name: "Seeded loaf",
      basis: { amount: 100, unit: "g" },
      nutrients: { energy: 250 },
      source: "custom",
      sourceId: null,
      visibility: "household",
      portions: [
        { name: "slice", plural: "slices", size: 40, isDefault: true },
        { name: "loaf", plural: "loaves", size: 800, isDefault: false },
      ],
    });
    // The server's IDs: the food's, and each portion's.
    for (const id of [request.id, ...request.portions.map((p) => p.id)]) {
      expect(Id.safeParse(id).success).toBe(true);
    }

    // Saved, it opens as the food, from where it is logged.
    await waitFor(() => expect(router.state.location.pathname).toBe(`/foods/${request.id}`));
    fireEvent.click(await screen.findByRole("button", { name: t.item.log }));
    const sheet = await screen.findByRole("dialog", { name: "Seeded loaf" });
    fireEvent.click(within(sheet).getByRole("button", { name: strings.log.sheet.log }));
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1]).toMatchObject({
      foodId: request.id,
      mealTypeId: LUNCH.id,
      quantity: 1,
      measure: { kind: "portion", id: request.portions[0]?.id },
    });
  });

  it("shows a problem on its own field and sends nothing", async () => {
    const calls = stubApi(base());
    await renderAt("/foods/new");
    await screen.findByRole("button", { name: t.editor.save });
    type(t.editor.energy(kcal), "-5");
    fireEvent.click(screen.getByRole("button", { name: t.editor.save }));

    const name = field(t.editor.name);
    expect(name.getAttribute("aria-invalid")).toBe("true");
    expect(name.getAttribute("aria-describedby")).toBeTruthy();
    const energy = field(t.editor.energy(kcal));
    expect(energy.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText(t.editor.problems.negative)).toBeTruthy();
    expect(screen.getByText(t.editor.problems.required)).toBeTruthy();
    expect(calls.filter((c) => c.startsWith("POST"))).toEqual([]);
  });

  it("shows a conflict with the food as it now stands, and overwrites nothing", async () => {
    const mine = food(2, "Rye bread", { version: 3 });
    const elsewhere = { ...mine, name: "Dark rye bread", version: 4 };
    const puts: unknown[] = [];
    stubApi(
      base({
        [`GET ${P}/foods/${mine.id}`]: ok({ food: mine, inMyMeals: 0 }),
        [`PUT ${P}/foods/${mine.id}`]: ({ body }) => {
          puts.push(body);
          return {
            status: 409,
            body: { error: { code: "version_conflict", message: "Changed" }, food: elsewhere },
          };
        },
      }),
    );
    await renderAt(`/foods/${mine.id}/edit`);
    await screen.findByRole("button", { name: t.editor.save });
    type(t.editor.name, "Light rye bread");
    fireEvent.click(screen.getByRole("button", { name: t.editor.save }));

    expect(await screen.findByText(t.editor.conflict)).toBeTruthy();
    expect(puts).toEqual([expect.objectContaining({ version: 3, name: "Light rye bread" })]);
    // The editor now holds the food as it stands there, not what was typed.
    expect((field(t.editor.name) as HTMLInputElement).value).toBe("Dark rye bread");
  });

  it("asks before leaving with unsaved changes, and keeps them when asked to", async () => {
    stubApi(base());
    const { router } = await renderAt("/foods/new");
    await screen.findByRole("button", { name: t.editor.save });
    // Nothing typed yet: leaving asks nothing.
    type(t.editor.name, "Crumpets");
    fireEvent.click(screen.getByRole("link", { name: BACK }));
    const ask = await screen.findByRole("dialog", { name: t.editor.discard.title });
    fireEvent.click(within(ask).getByRole("button", { name: t.editor.discard.keep }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: t.editor.discard.title })).toBeNull(),
    );
    expect(router.state.location.pathname).toBe("/foods/new");
    expect((field(t.editor.name) as HTMLInputElement).value).toBe("Crumpets");

    fireEvent.click(screen.getByRole("link", { name: BACK }));
    fireEvent.click(
      within(await screen.findByRole("dialog", { name: t.editor.discard.title })).getByRole(
        "button",
        { name: t.editor.discard.discard },
      ),
    );
    await waitFor(() => expect(router.state.location.pathname).toBe("/foods"));
  });

  it("leaves unasked when nothing was changed", async () => {
    const mine = food(3, "Bagel");
    stubApi(base({ [`GET ${P}/foods/${mine.id}`]: ok({ food: mine, inMyMeals: 0 }) }));
    const { router } = await renderAt(`/foods/${mine.id}/edit`);
    await screen.findByRole("button", { name: t.editor.save });
    fireEvent.click(screen.getByRole("link", { name: BACK }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/foods"));
  });

  it("sends a household food's editor to a copy, saved as the member's own", async () => {
    const theirs = food(4, "Sourdough", {
      mine: false,
      source: "off",
      sourceId: "5000000000001",
    });
    const sent: unknown[] = [];
    stubApi(
      base({
        [`GET ${P}/foods/${theirs.id}`]: ok({ food: theirs, inMyMeals: 0 }),
        [`POST ${P}/foods`]: ({ body }) => {
          sent.push(body);
          return { status: 500, body: { error: { code: "internal", message: "Stop here" } } };
        },
      }),
    );
    const { router } = await renderAt(`/foods/${theirs.id}/edit`);
    await waitFor(() => expect(router.state.location.pathname).toBe(`/foods/${theirs.id}/copy`));
    expect(screen.getByRole("heading", { level: 1, name: t.editor.copyTitle })).toBeTruthy();
    await screen.findByRole("button", { name: t.editor.save });
    fireEvent.click(screen.getByRole("button", { name: t.editor.save }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({ name: "Sourdough", source: "custom", sourceId: null });
    expect((sent[0] as CreateFoodRequest).id).not.toBe(theirs.id);
    expect(await screen.findByText(t.editor.failed)).toBeTruthy();
  });
});

describe("the library and a food on real data", () => {
  it("lists the member's foods and the household's, and opens one", async () => {
    stubApi(
      base({
        [`GET ${P}/foods`]: ok({
          foods: [food(5, "Oatcakes"), food(6, "Banana", { mine: false })],
        }),
      }),
    );
    await renderAt("/foods");
    const row = await screen.findByRole("link", { name: /Oatcakes/ });
    expect(screen.getByRole("link", { name: /Banana/ }).textContent).toContain(
      strings.log.marks.household,
    );
    expect(row.getAttribute("href")).toBe(`/foods/${fixtureId(0x89, 5)}`);
  });

  it("says a food is gone when the server does not have it", async () => {
    stubApi(base());
    await renderAt(`/foods/${fixtureId(0x89, 7)}`);
    expect(await screen.findByText(t.item.gone.title)).toBeTruthy();
  });

  it("deletes a food after asking, and returns to the library", async () => {
    const mine = food(8, "Flapjack");
    const calls = stubApi(
      base({
        [`GET ${P}/foods/${mine.id}`]: ok({ food: mine, inMyMeals: 2 }),
        [`DELETE ${P}/foods/${mine.id}`]: { status: 204 },
      }),
    );
    const { router } = await renderAt(`/foods/${mine.id}`);
    fireEvent.click(await screen.findByRole("button", { name: t.item.delete }));
    const ask = await screen.findByRole("dialog", { name: t.remove.foodTitle("Flapjack") });
    expect(ask.textContent).toContain(t.remove.leavesMeals(2));
    fireEvent.click(within(ask).getByRole("button", { name: t.remove.confirm }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/foods"));
    expect(calls).toContain(`DELETE ${P}/foods/${mine.id}`);
  });
});

function meal(n: number, name: string, fields: Partial<Meal> = {}): Meal {
  return {
    id: fixtureId(0x8a, n),
    mine: true,
    visibility: "household",
    name,
    note: null,
    items: [],
    favourite: false,
    version: 1,
    createdAt: T,
    updatedAt: T,
    ...fields,
  };
}

describe("meals on real data", () => {
  it("makes a meal of a library food, asking first when the food is private", async () => {
    const oatcakes = food(9, "Oatcakes", { visibility: "private" });
    const sent: CreateMealRequest[] = [];
    stubApi(
      base({
        [`GET ${P}/foods`]: ok({ foods: [oatcakes] }),
        [`POST ${P}/meals`]: ({ body }) => {
          sent.push(body as CreateMealRequest);
          return { status: 500, body: { error: { code: "internal", message: "Stop here" } } };
        },
      }),
    );
    await renderAt("/meals/new");
    await screen.findByRole("button", { name: t.mealEditor.save });
    type(t.mealEditor.name, "Snack plate");
    fireEvent.click(screen.getByRole("button", { name: t.mealEditor.addFood }));
    const picker = await screen.findByRole("dialog", { name: t.mealEditor.pickFood.title });
    fireEvent.click(within(picker).getByRole("button", { name: /Oatcakes/ }));
    fireEvent.click(screen.getByRole("button", { name: t.mealEditor.save }));

    const ask = await screen.findByRole("dialog", { name: t.mealEditor.privateFood.title });
    expect(sent).toEqual([]);
    fireEvent.click(within(ask).getByRole("button", { name: t.mealEditor.privateFood.share }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({
      name: "Snack plate",
      visibility: "household",
      items: [{ kind: "food", foodId: oatcakes.id }],
    });
    expect(Id.safeParse(sent[0]?.items[0]?.id).success).toBe(true);
  });

  it("logs a meal with one key, the same when sent again", async () => {
    const bread = food(10, "Rye bread");
    const lunch = meal(1, "Soup and bread", {
      items: [
        {
          id: fixtureId(0x8b, 1),
          kind: "food",
          foodId: bread.id,
          quantity: 50,
          measure: { kind: "unit", unit: "g" },
          name: bread.name,
          food: bread,
        },
      ],
    });
    const keys: (string | null)[] = [];
    const bodies: unknown[] = [];
    stubApi(
      base({
        [`GET ${P}/meals/${lunch.id}`]: ok({ meal: lunch }),
        [`POST ${P}/meals/${lunch.id}/log`]: ({ body, headers }) => {
          keys.push(headers.get("Idempotency-Key"));
          bodies.push(body);
          return { status: 500, body: { error: { code: "internal", message: "Dropped" } } };
        },
      }),
    );
    await renderAt(`/meals/${lunch.id}`);
    expect(await screen.findByRole("heading", { level: 1, name: "Soup and bread" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: t.item.log }));
    const sheet = await screen.findByRole("dialog", { name: "Soup and bread" });
    fireEvent.click(within(sheet).getByRole("button", { name: t.mealLog.log }));
    expect(await within(sheet).findByText(t.mealLog.failed)).toBeTruthy();
    fireEvent.click(within(sheet).getByRole("button", { name: t.mealLog.log }));
    await waitFor(() => expect(keys).toHaveLength(2));
    expect(keys[0]).toBeTruthy();
    expect(keys[1]).toBe(keys[0]);
    expect(bodies[0]).toMatchObject({ mealTypeId: LUNCH.id, servings: 1 });
  });

  it("shows a meal's conflict as it now stands", async () => {
    const mine = meal(2, "Breakfast plate", { version: 2 });
    stubApi(
      base({
        [`GET ${P}/meals/${mine.id}`]: ok({ meal: mine }),
        [`PUT ${P}/meals/${mine.id}`]: {
          status: 409,
          body: {
            error: { code: "version_conflict", message: "Changed" },
            meal: { ...mine, name: "Big breakfast", version: 3 },
          },
        },
      }),
    );
    await renderAt(`/meals/${mine.id}/edit`);
    await screen.findByRole("button", { name: t.mealEditor.save });
    type(t.mealEditor.name, "Small breakfast");
    fireEvent.click(screen.getByRole("button", { name: t.mealEditor.save }));
    expect(await screen.findByText(t.editor.conflict)).toBeTruthy();
    expect((field(t.mealEditor.name) as HTMLInputElement).value).toBe("Big breakfast");
  });
});
