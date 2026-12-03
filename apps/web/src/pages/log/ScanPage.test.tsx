import {
  DEFAULT_SETTINGS,
  type Food,
  type MealType,
  type ProviderFood,
} from "@fitnessflare/schema";
import { alexMe, FIXTURE_TIME, fixtureId } from "@fitnessflare/schema/fixtures";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { markSignedIn } from "../../api/session";
import { strings } from "../../strings";
import { renderAt, type StubAnswer, type StubRequest, stubApi } from "../../test-utils";

// T1.17's checks with no camera (as here, and as on an iPhone that refused
// it): typing the number works; a match lands in the log sheet; several are
// listed; Open Food Facts is asked only when the library has nothing; other
// providers' matches can be compared; looking saves nothing.

const T = FIXTURE_TIME;
const P = `/profiles/${alexMe.member.id}`;
const ok = (body: unknown): StubAnswer => ({ status: 200, body });
const t = strings.log.scan;
const CODE = "5012345678900";

const LUNCH: MealType = {
  id: fixtureId(0x86, 1),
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
    id: fixtureId(0x87, n),
    mine: true,
    visibility: "household",
    name,
    brand: "Glen Farm",
    barcode: CODE,
    source: "custom",
    sourceId: null,
    basis: { amount: 100, unit: "ml" },
    nutrients: { energy: 46, protein: 1 },
    portions: [],
    note: null,
    favourite: false,
    version: 1,
    createdAt: T,
    updatedAt: T,
    ...fields,
  };
}

const BARISTA: ProviderFood = {
  provider: "off",
  sourceId: CODE,
  name: "Barista oat drink",
  brand: "Glen Farm",
  barcode: CODE,
  basis: { amount: 100, unit: "ml" },
  nutrients: { energy: 59 },
  portions: [],
};

type Answers = Record<string, StubAnswer | ((r: StubRequest) => StubAnswer)>;

function answers(library: Food[], extra: Answers = {}): Answers {
  return {
    "GET /me": ok(alexMe),
    [`GET ${P}/settings`]: ok({ settings: DEFAULT_SETTINGS, version: 0 }),
    [`GET ${P}/meal-types`]: ok({ mealTypes: [LUNCH] }),
    [`GET ${P}/foods/by-barcode/${CODE}`]: ok({ foods: library }),
    [`GET /providers/foods/barcode/${CODE}`]: ({ url }) =>
      url.searchParams.get("provider") === "usda"
        ? ok({ provider: "usda", status: "unavailable", foods: [] })
        : ok({ provider: "off", status: "ok", foods: [BARISTA] }),
    ...extra,
  };
}

afterEach(() => {
  cleanup();
  markSignedIn();
});

async function typeCode(code: string) {
  fireEvent.change(await screen.findByLabelText(t.typeNumber), { target: { value: code } });
  fireEvent.click(screen.getByRole("button", { name: t.lookUp }));
}

describe("scanning on real data", () => {
  it("says how to allow the camera, and a typed number opens the member's food", async () => {
    const calls = stubApi(answers([food(1, "Oat milk")]));
    await renderAt("/log/scan");
    expect(await screen.findByText(t.refused)).toBeTruthy();

    await typeCode("5 012345 678900");
    expect(await screen.findByRole("dialog", { name: "Oat milk" })).toBeTruthy();
    // The library had it, so Open Food Facts was not asked.
    expect(calls.filter((c) => c.startsWith("GET /providers"))).toEqual([]);
  });

  it("lists several of the library's matches to choose from", async () => {
    stubApi(answers([food(1, "Oat milk"), food(2, "Oat milk, barista", { mine: false })]));
    await renderAt("/log/scan");
    await typeCode(CODE);
    expect(await screen.findByText(t.several("5 012345 678900"))).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Oat milk, barista/ }));
    expect(await screen.findByRole("dialog", { name: "Oat milk, barista" })).toBeTruthy();
  });

  it("asks Open Food Facts when the library has nothing, and saves only on Log", async () => {
    const saved = food(9, BARISTA.name, { source: "off", sourceId: CODE });
    const order: string[] = [];
    const calls = stubApi(
      answers([], {
        [`POST ${P}/foods`]: ({ body }) => {
          order.push("save");
          expect(body).toMatchObject({ source: "off", sourceId: CODE, barcode: CODE });
          return { status: 201, body: { food: saved } };
        },
        [`POST ${P}/diary-entries`]: ({ body }) => {
          order.push("log");
          expect(body).toMatchObject({ foodId: saved.id, mealTypeId: LUNCH.id });
          return { status: 500, body: { error: { code: "internal", message: "No" } } };
        },
      }),
    );
    await renderAt("/log/scan");
    await typeCode(CODE);
    const sheet = await screen.findByRole("dialog", { name: "Barista oat drink" });
    expect(sheet.textContent).toContain(strings.log.marks.openFoodFacts);
    expect(calls.filter((c) => c === `POST ${P}/foods`)).toEqual([]);

    fireEvent.click(screen.getByRole("button", { name: strings.log.sheet.log }));
    await waitFor(() => expect(order).toEqual(["save", "log"]));
  });

  it("compares every source's match, with one that did not answer", async () => {
    stubApi(answers([food(1, "Oat milk", { mine: false })]));
    await renderAt("/log/scan");
    await typeCode(CODE);
    await screen.findByRole("dialog", { name: "Oat milk" });
    fireEvent.click(screen.getByRole("button", { name: strings.log.sheet.otherSources }));

    const compare = await screen.findByRole("dialog", { name: strings.log.sources.title });
    expect(compare.textContent).toContain(strings.log.marks.household);
    expect(compare.textContent).toContain("Barista oat drink");
    expect(compare.textContent).toContain(strings.log.sources.down(strings.log.marks.usda));
  });

  it("says when nothing has the number, with the ways on", async () => {
    stubApi(
      answers([], {
        [`GET /providers/foods/barcode/${CODE}`]: ok({ provider: "off", status: "ok", foods: [] }),
      }),
    );
    await renderAt("/log/scan");
    await typeCode(CODE);
    expect(await screen.findByText(t.notFound("5 012345 678900"))).toBeTruthy();
    expect(screen.getByRole("link", { name: t.searchByName })).toBeTruthy();
  });

  it("tries a typed 8-digit number again as a UPC-E when nothing has it", async () => {
    const calls = stubApi({
      ...answers([]),
      [`GET ${P}/foods/by-barcode/04252614`]: ok({ foods: [] }),
      "GET /providers/foods/barcode/04252614": ok({ provider: "off", status: "ok", foods: [] }),
      [`GET ${P}/foods/by-barcode/042100005264`]: ok({
        foods: [food(3, "Crispbread", { barcode: "042100005264" })],
      }),
    });
    await renderAt("/log/scan");
    await typeCode("04252614");
    expect(await screen.findByRole("dialog", { name: "Crispbread" })).toBeTruthy();
    expect(calls).toContain(`GET ${P}/foods/by-barcode/042100005264`);
  });
});
