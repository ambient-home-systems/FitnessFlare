import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { viewFor } from "../../mock/MockTrends";
import { strings } from "../../strings";
import { TrendsScreen } from "./TrendsScreen";
import { energyTable, sleepTable } from "./tables";
import type { TrendsView } from "./types";

afterEach(cleanup);

const LINKS = { table: () => ({ to: "/table" }), range: () => ({ to: "/range" }) };
const ON = {
  onRange: vi.fn(),
  onCompare: vi.fn(),
  onNutrient: vi.fn(),
  onMeasure: vi.fn(),
  onCustomChange: vi.fn(),
  onCustomShow: vi.fn(),
  onRetry: vi.fn(),
};

/** Draws Trends inside a router, for the links it holds. */
async function draw(view: TrendsView, extra: Partial<Parameters<typeof TrendsScreen>[0]> = {}) {
  const ui = <TrendsScreen view={view} custom={null} links={LINKS} {...ON} {...extra} />;
  const router = createRouter({
    routeTree: createRootRoute({ component: () => ui }),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  await act(async () => {
    await router.load();
  });
  render(<RouterProvider router={router} />);
  await act(async () => {});
}

const headings = () => screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);

/** Words §18.4 rules out: nothing in a chart or headline judges. */
const JUDGING = /\b(good|bad|poor|great|high|low|normal|healthy|unhealthy|well done)\b/i;

describe("Trends (feature spec §30)", () => {
  it("shows every section with something in it, in the fixed order", async () => {
    await draw(viewFor({ range: "30" }));
    expect(headings()).toEqual([
      "Energy and macros",
      "Nutrients",
      "Water",
      "Weight",
      "Measurements and vitals",
      "Sleep",
      "Mood and energy",
      "Fasting",
      "Mindfulness",
    ]);
  });

  it("leaves out a section with nothing in the range", async () => {
    await draw(viewFor({ range: "30", only: "food-weight" }));
    expect(headings()).toEqual(["Energy and macros", "Nutrients", "Water", "Weight"]);
  });

  it("says when nothing is logged, and offers the next longer range", async () => {
    await draw(viewFor({ range: "7", only: "nothing" }));
    expect(screen.getByRole("heading", { name: "Nothing logged in these 7 days." })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Try 30 days" })).toBeTruthy();
  });

  it("gives every chart a spoken summary that describes and does not judge, and a table", async () => {
    await draw(viewFor({ range: "30" }));
    const charts = screen.getAllByRole("img");
    expect(charts.length).toBeGreaterThanOrEqual(12);
    for (const chart of charts) {
      const summary = chart.getAttribute("aria-label") ?? "";
      expect(summary).toMatch(/Every value is in the table that follows\.$/);
      expect(summary.replace(/Lowest|highest|Very low/g, "")).not.toMatch(JUDGING);
    }
    expect(screen.getAllByRole("link", { name: /^Show as table: / })).toHaveLength(9);
  });

  it("adds the range before to each headline with Compare on, as a plain signed number", async () => {
    await draw(viewFor({ range: "30", compare: true }));
    const energy = screen.getByRole("region", { name: "Energy and macros" });
    expect(within(energy).getAllByText(/in the 30 days before · [+−]?[\d,]+$/).length).toBe(4);
  });

  it("says when there is nothing in the range before", async () => {
    await draw(
      viewFor({
        range: "custom",
        from: "2024-06-03" as never,
        to: "2024-07-02" as never,
        compare: true,
      }),
    );
    expect(screen.getAllByText("Nothing logged in the 30 days before.").length).toBeGreaterThan(0);
  });

  it("does not offer Compare on All", async () => {
    await draw(viewFor({ range: "all" }));
    expect((screen.getByRole("switch", { name: "Compare" }) as HTMLInputElement).disabled).toBe(
      true,
    );
  });

  it("shows a failed section in its own card and hides nothing else", async () => {
    const view = viewFor({ range: "30" });
    await draw({ ...view, sections: { ...view.sections, sleep: "failed" } });
    expect(screen.getByRole("alert").textContent).toContain("Sleep did not load");
    expect(headings()).toContain("Mindfulness");
  });

  it("needs a connection: one card in place of the sections", async () => {
    await draw(viewFor({ range: "30" }), { offline: true });
    expect(screen.getByRole("heading", { name: "Trends needs a connection" })).toBeTruthy();
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("shows the day under a finger in the line above the chart", async () => {
    await draw(viewFor({ range: "30" }), { marked: "2026-11-24" as never });
    expect(screen.getAllByText(/^Tue 24 Nov/).length).toBeGreaterThan(5);
  });

  it("draws an estimated body fat hollow and a typed one solid", async () => {
    await draw(viewFor({ range: "90", measure: "bodyFat" }));
    const chart = screen.getByRole("region", { name: "Measurements and vitals" });
    const circles = [...chart.querySelectorAll("circle")];
    expect(circles.some((c) => c.getAttribute("class")?.includes("fill-surface"))).toBe(true);
    expect(circles.some((c) => c.getAttribute("class") === "fill-accent")).toBe(true);
  });

  it("gives a text category a table and no chart", async () => {
    const view = viewFor({ range: "90" });
    const knee = view.measure?.options.find(
      (o) =>
        o.kind === "measurement" &&
        o.measurement.kind === "custom" &&
        o.measurement.category.type === "text",
    );
    await draw(viewFor({ range: "90", measure: knee?.key }));
    const card = screen.getByRole("region", { name: "Measurements and vitals" });
    expect(within(card).queryByRole("img")).toBeNull();
    expect(within(card).getByText("A text category has a table and no chart.")).toBeTruthy();
  });
});

describe("a section's table (§30.5)", () => {
  const view = viewFor({ range: "30" });
  const ctx = {
    range: view.range,
    from: view.from,
    to: view.to,
    units: view.units,
    weekStart: view.weekStart,
    compare: false,
  };
  const days = <T,>(rows: unknown) => (rows as { days: T[] }).days;

  it("has a row a day, the newest first, with a foot row of averages, in the member's units", () => {
    const table = energyTable(days(view.sections.energy), ctx);
    expect(table.columns).toEqual(["Date", "Energy", "Goal", "Protein", "Carbs", "Fat"]);
    const dates = table.rows.map((r) => r.date);
    expect(dates).toEqual([...dates].sort().reverse());
    expect(table.foot?.[0]).toBe("Average");
    expect(table.rows[0]?.cells[0]).toMatch(/^[\d,]+ kcal$/);
    expect(table.csv).toBe(`fitnessflare-energy-${view.from}-to-${view.to}.csv`);
  });

  it("names a night's stages in words, and a night without them as none", () => {
    const table = sleepTable(days(view.sections.sleep), ctx);
    const cells = table.rows.map((r) => r.cells[1]);
    expect(cells.some((c) => c?.startsWith("Deep "))).toBe(true);
    expect(cells).toContain(strings.trends.table.none);
  });
});
