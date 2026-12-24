import { addDays, DEFAULT_SETTINGS, localDateOf } from "@fitnessflare/schema";
import { alexMe } from "@fitnessflare/schema/fixtures";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { markSignedIn } from "../../api/session";
import { strings } from "../../strings";
import { renderAt, type StubAnswer, type StubRequest, stubApi } from "../../test-utils";
import { forgetTrendsState } from "./state";

// T2.20's checks on real data: Trends in the tab bar, each section read from
// its route over the range on screen, a range change that keeps the cards,
// a section that fails alone, a picker, a table and its CSV, and Goals under
// More. The iPhone's download is the owner's check; these drive the pages
// against a stubbed API.

const t = strings.trends;
const P = `/profiles/${alexMe.member.id}`;
const TODAY = localDateOf(new Date());
const ok = (body: unknown): StubAnswer => ({ status: 200, body });
type Answers = Record<string, StubAnswer | ((r: StubRequest) => StubAnswer)>;

beforeEach(() => forgetTrendsState());
afterEach(() => {
  cleanup();
  markSignedIn();
  vi.unstubAllGlobals();
});

const empty = ok({ days: [] });

/** Every section empty but energy and weight, which have two days in any range. */
function trends(more: Answers = {}, asked: URL[] = []): Answers {
  const days = (url: URL) => {
    asked.push(url);
    const to = url.searchParams.get("to") as string;
    return [addDays(to as never, -1), to];
  };
  return {
    "GET /me": ok(alexMe),
    [`GET ${P}/settings`]: ok({ settings: DEFAULT_SETTINGS, version: 1 }),
    [`GET ${P}/custom-nutrients`]: ok({ nutrients: [] }),
    [`GET ${P}/measurement-categories`]: ok({ categories: [] }),
    [`GET ${P}/trends/energy`]: ({ url }) =>
      ok({
        days: days(url).map((date) => ({
          date,
          kcal: 2000,
          protein: 120,
          carbs: 200,
          fat: 70,
          goalKcal: 2200,
          macroGoals: { protein: 130, carbs: 250, fat: 70 },
        })),
      }),
    [`GET ${P}/trends/nutrients`]: ({ url }) => {
      asked.push(url);
      return ok({ nutrient: url.searchParams.get("nutrient"), days: [] });
    },
    [`GET ${P}/trends/water`]: empty,
    [`GET ${P}/trends/weight`]: ({ url }) =>
      ok({
        days: days(url).map((date, i) => ({ date, kg: 80 - i })),
        leadIn: [],
        goalKg: null,
      }),
    [`GET ${P}/trends/measurements`]: ({ url }) => {
      asked.push(url);
      return ok({ kinds: [], kind: null, rows: null });
    },
    [`GET ${P}/trends/sleep`]: empty,
    [`GET ${P}/trends/mood`]: empty,
    [`GET ${P}/trends/fasting`]: empty,
    [`GET ${P}/trends/mindfulness`]: empty,
    [`GET ${P}/trends/training-days`]: empty,
    [`GET ${P}/trends/strength`]: ok({ exercises: [], exercise: null, days: [] }),
    [`GET ${P}/trends/distance`]: ok({ sports: [], sport: null, rows: [] }),
    [`GET ${P}/trends/zones`]: empty,
    ...more,
  };
}

/** A section's card once its rows have come: its "Show as table" link (a loading card has none). */
const section = (name: string) => screen.findByRole("link", { name: t.showTableLabel(name) });

describe("Trends on real data", () => {
  it("puts Trends in the tab bar in Goals' place, and opens on 30 days of the member's own rows", async () => {
    const asked: URL[] = [];
    stubApi(trends({}, asked));
    await renderAt("/trends");
    await section(t.sections.energy);
    await section(t.sections.weight);
    const nav = screen.getByRole("navigation", { name: strings.shell.mainNavigation });
    const names = within(nav)
      .getAllByRole("link")
      .map((link) => link.textContent || link.getAttribute("aria-label"));
    // Training in Foods' place, a new member's tab bar since T3.12.
    expect(names).toEqual(["Today", "Training", "Log food", "Trends", "More"]);
    expect(within(nav).getByRole("link", { name: "Trends" }).getAttribute("aria-current")).toBe(
      "page",
    );
    const energy = asked.find((url) => url.pathname.endsWith("/trends/energy")) as URL;
    expect(energy.searchParams.get("to")).toBe(TODAY);
    expect(energy.searchParams.get("from")).toBe(addDays(TODAY, -29));
    // Nothing logged is not drawn: water has no card.
    expect(screen.queryByRole("heading", { level: 2, name: t.sections.water })).toBeNull();
    // Energy's headline is the average a day over the days logged.
    expect(screen.getAllByText("2,000").length).toBeGreaterThan(0);
  });

  it("asks for the new range and keeps the cards on screen until it comes", async () => {
    const asked: URL[] = [];
    let release: () => void = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    stubApi(trends({}, asked));
    const real = globalThis.fetch;
    // The 7-day energy answer waits until the test lets it go.
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), "http://localhost");
      if (
        url.pathname.endsWith("/trends/energy") &&
        url.searchParams.get("from") === addDays(TODAY, -6)
      ) {
        await held;
      }
      return real(input, init);
    });
    await renderAt("/trends");
    await section(t.sections.energy);
    fireEvent.click(screen.getByRole("radio", { name: t.ranges["7"]?.[1] }));
    // The old range's cards stay, dimmed, while the new one is on its way.
    const card = () => screen.getByRole("link", { name: t.showTableLabel(t.sections.energy) });
    await waitFor(() => expect(card().closest("[aria-busy='true']")).not.toBeNull());
    release();
    await waitFor(() => expect(card().closest("[aria-busy='true']")).toBeNull());
    expect(
      asked.some(
        (url) =>
          url.pathname.endsWith("/trends/weight") &&
          url.searchParams.get("from") === addDays(TODAY, -6),
      ),
    ).toBe(true);
  });

  it("shows a section that fails in its own card, beside the others", async () => {
    stubApi(trends({ [`GET ${P}/trends/weight`]: { status: 500 } }));
    await renderAt("/trends");
    await section(t.sections.energy);
    expect(await screen.findByText(t.sectionFailed(t.sections.weight))).toBeTruthy();
  });

  it("picks a measurement kind and asks for it by name", async () => {
    const asked: URL[] = [];
    const line = (kind: string) => ({
      kinds: ["waist", "restingHeartRate"],
      kind,
      rows: {
        shape: "line",
        days: [
          {
            date: TODAY,
            mean: kind === "waist" ? 86 : 60,
            low: 58,
            high: 62,
            count: 1,
            estimated: false,
          },
        ],
      },
    });
    stubApi(
      trends({
        [`GET ${P}/trends/measurements`]: ({ url }) => {
          asked.push(url);
          return ok(line(url.searchParams.get("kind") ?? "waist"));
        },
      }),
    );
    await renderAt("/trends");
    await section(t.sections.measurements);
    fireEvent.change(screen.getByLabelText(t.pickMeasure), {
      target: { value: "restingHeartRate" },
    });
    await waitFor(() =>
      expect(asked.some((url) => url.searchParams.get("kind") === "restingHeartRate")).toBe(true),
    );
  });

  it("opens a section's table and downloads its CSV for the same range", async () => {
    const saved: string[] = [];
    const csv = "date,kcal\n";
    stubApi(
      trends({
        [`GET ${P}/trends/energy/csv`]: ({ url }) => {
          saved.push(url.search);
          return { status: 200, body: csv };
        },
      }),
    );
    vi.stubGlobal(
      "URL",
      Object.assign(URL, { createObjectURL: () => "blob:x", revokeObjectURL: () => {} }),
    );
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    await renderAt("/trends");
    await section(t.sections.energy);
    fireEvent.click(await section(t.sections.energy));
    const table = await screen.findByRole("table");
    // A row a day, the newest first.
    const rows = within(table).getAllByRole("row");
    expect(rows.length).toBeGreaterThan(2);
    fireEvent.click(screen.getByRole("button", { name: t.table.download }));
    await waitFor(() => expect(click).toHaveBeenCalled());
    expect(saved[0]).toBe(`?from=${addDays(TODAY, -29)}&to=${TODAY}`);
    const link = click.mock.contexts[0] as HTMLAnchorElement;
    expect(link.download).toBe(`fitnessflare-energy-${addDays(TODAY, -29)}-to-${TODAY}.csv`);
  });
});

describe("Goals under More", () => {
  it("is a row under More", async () => {
    stubApi({ "GET /me": ok(alexMe) });
    await renderAt("/more");
    const row = await screen.findByRole("link", { name: strings.checkIn.more.goalsRow });
    expect(row.getAttribute("href")).toBe("/goals");
  });

  it("leads back to where it was opened from, with More current in the tab bar", async () => {
    stubApi({ "GET /me": ok(alexMe) });
    await renderAt("/goals?from=today");
    expect(
      (
        await screen.findByRole("link", { name: strings.shell.back(strings.shell.places.today) })
      ).getAttribute("href"),
    ).toBe("/today");
    cleanup();
    await renderAt("/goals");
    await screen.findByRole("link", { name: strings.shell.back(strings.shell.places.more) });
    const nav = await screen.findByRole("navigation", { name: strings.shell.mainNavigation });
    expect(within(nav).getByRole("link", { name: "More" }).getAttribute("aria-current")).toBe(
      "page",
    );
  });
});

describe("Training in Trends on real data (T3.25)", () => {
  const x = strings.trainingTrends;
  const RIDE = "catalog:00000000-0000-7000-8000-000000000001";

  function training(asked: URL[] = []): Answers {
    return trends({
      [`GET ${P}/trends/training-days`]: ({ url }) => {
        asked.push(url);
        const to = url.searchParams.get("to") as string;
        return ok({
          days: [
            { date: addDays(to as never, -2), workouts: 1, activities: 0, minutes: 50 },
            { date: to, workouts: 0, activities: 1, minutes: 31 },
          ],
        });
      },
      [`GET ${P}/trends/distance`]: ({ url }) => {
        asked.push(url);
        const to = url.searchParams.get("to") as string;
        const sport = url.searchParams.get("sport") ?? "run";
        return ok({
          sports: ["run", "ride"],
          sport,
          rows: [
            {
              id: `a-${sport}`,
              date: to,
              startedAt: `${to}T12:00:00.000Z`,
              name: sport === "run" ? null : "Ride to work",
              metres: 5000,
              seconds: 1860,
              avgHr: null,
            },
          ],
        });
      },
      [`GET ${P}/trends/strength`]: ({ url }) => {
        asked.push(url);
        return ok({ exercises: [{ ref: RIDE, name: "Squat" }], exercise: RIDE, days: [] });
      },
    });
  }

  it("draws the four sections first for a member whose tab is Training, from their routes", async () => {
    const asked: URL[] = [];
    stubApi(training(asked));
    await renderAt("/trends");
    const days = await section(x.sections.trainingDays);
    const energy = await section(t.sections.energy);
    // Training's tab is the default: its sections come before Energy (§72).
    expect(days.compareDocumentPosition(energy) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const range = asked.find((url) => url.pathname.endsWith("/training-days"));
    expect(range?.search).toBe(`?from=${addDays(TODAY, -29)}&to=${TODAY}`);
  });

  it("picks a sport and asks for it by name, and its table lists the activity", async () => {
    const asked: URL[] = [];
    stubApi(training(asked));
    await renderAt("/trends");
    // Distance's card is titled with the sport read.
    await section(x.sportTitles.run);
    fireEvent.change(screen.getByLabelText(x.pickSport), { target: { value: "ride" } });
    await waitFor(() =>
      expect(asked.some((url) => url.searchParams.get("sport") === "ride")).toBe(true),
    );
    fireEvent.click(await section(x.sportTitles.ride));
    const table = await screen.findByRole("table");
    expect(within(table).getByText("Ride to work")).toBeTruthy();
  });

  it("saves Training days' activities file for the range under its own name", async () => {
    const saved: string[] = [];
    stubApi({
      ...training(),
      [`GET ${P}/trends/training-days/csv`]: ({ url }) => {
        saved.push(url.search);
        return { status: 200, body: "x\n" };
      },
    });
    vi.stubGlobal(
      "URL",
      Object.assign(URL, { createObjectURL: () => "blob:x", revokeObjectURL: () => {} }),
    );
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    await renderAt("/trends");
    fireEvent.click(await section(x.sections.trainingDays));
    const table = await screen.findByRole("table");
    // Every day of the range is a row, trained or not, with the header.
    expect(within(table).getAllByRole("row").length).toBeGreaterThanOrEqual(31);
    fireEvent.click(screen.getByRole("button", { name: x.table.downloadActivities }));
    await waitFor(() => expect(click).toHaveBeenCalled());
    expect(saved[0]).toBe(`?from=${addDays(TODAY, -29)}&to=${TODAY}&file=activities`);
    const link = click.mock.contexts[0] as HTMLAnchorElement;
    expect(link.download).toBe(
      `fitnessflare-training-days-activities-${addDays(TODAY, -29)}-to-${TODAY}.csv`,
    );
  });
});
