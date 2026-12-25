import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  BOTH_BREAKDOWN,
  DIARY_REVIEW,
  ENOUGH_BREAKDOWN,
  HELD_BREAKDOWN,
  IMPORTS,
  MEALS_MAPPING,
  MEASURED_BREAKDOWN,
  MISSING_MAPPING,
  NOT_ENOUGH_BREAKDOWN,
  OPEN_IMPORT,
  WEIGHT_MAPPING,
} from "../../mock/yourData";
import { strings } from "../../strings";
import { BreakdownLines } from "../today/BreakdownSheet";
import { ExportScreen } from "./ExportScreen";
import {
  ChooseFileScreen,
  ImportJobScreen,
  ImportsScreen,
  MappingScreen,
  ReviewScreen,
  rowsInRange,
} from "./ImportScreens";

// T2.12: the rules Your data's screens hold before anything is connected
// (feature spec §31 and §32), and the adaptive target's breakdown (§33.2).

afterEach(cleanup);

const t = strings.imports;
const NOTHING = () => {};
const UNITS = { energy: "kcal", water: "floz", weight: "lb", height: "ftin" } as const;

/** Draws a screen inside a router, for the links it holds. */
async function show(ui: ReactNode) {
  const router = createRouter({
    routeTree: createRootRoute({ component: () => ui }),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  await act(async () => {
    await router.load();
  });
  const result = render(<RouterProvider router={router} />);
  await act(async () => {});
  return result;
}

describe("the Import screen (§31.1)", () => {
  const links = {
    start: { to: "/start" },
    open: (id: string) => ({ to: `/open/${id}` }),
  };

  it("leads Import a file to the open import, one at a time", async () => {
    await show(
      <ImportsScreen
        imports={[OPEN_IMPORT, ...IMPORTS]}
        timeZone="America/New_York"
        loading={false}
        failed={false}
        offline={false}
        links={links}
        onRetry={NOTHING}
      />,
    );
    const go = screen.getByRole("link", { name: t.continueOpen });
    expect(go.getAttribute("href")).toBe(`/open/${OPEN_IMPORT.id}`);
    expect(screen.getByText(t.oneAtATime)).toBeTruthy();
    expect(screen.getByText(t.expired)).toBeTruthy();
  });

  it("starts a new import when none is open, and shows one card offline", async () => {
    const { unmount } = await show(
      <ImportsScreen
        imports={IMPORTS}
        timeZone="America/New_York"
        loading={false}
        failed={false}
        offline={false}
        links={links}
        onRetry={NOTHING}
      />,
    );
    expect(screen.getByRole("link", { name: t.start }).getAttribute("href")).toBe("/start");
    unmount();
    await show(
      <ImportsScreen
        imports={IMPORTS}
        timeZone="America/New_York"
        loading={false}
        failed={false}
        offline
        links={links}
        onRetry={NOTHING}
      />,
    );
    expect(screen.getByText(t.needsConnection)).toBeTruthy();
    expect(screen.queryByRole("link", { name: t.start })).toBeNull();
  });
});

describe("choosing a file (§31.2)", () => {
  it("lists Fasts and does not offer it under 18", async () => {
    await show(
      <ChooseFileScreen
        initialKind={null}
        detected={null}
        file={null}
        state={{ step: "choosing" }}
        under18
        offline={false}
        onChoose={NOTHING}
        onRead={NOTHING}
      />,
    );
    const fasts = screen.getByRole("radio", { name: new RegExp(t.kinds.fasts) });
    expect((fasts as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByText(t.under18)).toBeTruthy();
  });

  it("asks what the file holds before reading it, and fills it in for this app's format", async () => {
    const onRead = vi.fn();
    const { unmount } = await show(
      <ChooseFileScreen
        initialKind={null}
        detected={null}
        file={{ name: "log.csv", bytes: 2000 }}
        state={{ step: "choosing" }}
        under18={false}
        offline={false}
        onChoose={NOTHING}
        onRead={onRead}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: t.choose.read }));
    expect(onRead).not.toHaveBeenCalled();
    expect(screen.getByText(t.choose.needsKind)).toBeTruthy();
    unmount();

    await show(
      <ChooseFileScreen
        initialKind={null}
        detected="weight"
        file={{ name: "fitnessflare-weight.csv", bytes: 2000 }}
        state={{ step: "choosing" }}
        under18={false}
        offline={false}
        onChoose={NOTHING}
        onRead={onRead}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: t.choose.read }));
    expect(onRead).toHaveBeenCalledWith("weight");
  });

  it("refuses a file that is too large, with the cap", async () => {
    await show(
      <ChooseFileScreen
        initialKind="diary"
        detected={null}
        file={{ name: "big.csv", bytes: 31_400_000 }}
        state={{ step: "refused", refusal: { why: "tooLarge", bytes: 31_400_000 } }}
        under18={false}
        offline={false}
        onChoose={NOTHING}
        onRead={NOTHING}
      />,
    );
    expect(screen.getByText(t.choose.refused.tooLarge("31 MB"))).toBeTruthy();
    expect(
      (screen.getByRole("button", { name: t.choose.read }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });
});

describe("mapping (§31.3)", () => {
  const props = {
    canSave: false,
    status: "ready" as const,
    savedName: null,
    savingMapping: false,
    offline: false,
    onUseSaved: NOTHING,
    onRenameSaved: NOTHING,
    onDeleteSaved: NOTHING,
    onSaveMapping: NOTHING,
    onCancel: NOTHING,
  };

  it("waits for what the kind needs, and continues once a column is matched to it", async () => {
    const onContinue = vi.fn();
    await show(<MappingScreen {...props} mapping={MISSING_MAPPING} onContinue={onContinue} />);
    const energy = strings.nutrients.energy;
    expect(screen.getByText(t.mapping.needMissing(energy))).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: t.mapping.continue }));
    expect(onContinue).not.toHaveBeenCalled();
    expect(screen.getByText(t.mapping.missingFirst)).toBeTruthy();

    fireEvent.change(screen.getByLabelText(t.mapping.columnField("Cals")), {
      target: { value: "energy_kcal" },
    });
    expect(screen.getByText(t.mapping.needMet(energy))).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: t.mapping.continue }));
    expect(onContinue).toHaveBeenCalledTimes(1);
    expect(onContinue.mock.calls[0]?.[0].columns).toContain("energy_kcal");
  });

  it("waits for each meal name to be answered", async () => {
    const onContinue = vi.fn();
    await show(<MappingScreen {...props} mapping={MEALS_MAPPING} onContinue={onContinue} />);
    fireEvent.click(screen.getByRole("button", { name: t.mapping.continue }));
    expect(onContinue).not.toHaveBeenCalled();
    expect(screen.getByText(t.mapping.answerFirst)).toBeTruthy();

    fireEvent.change(screen.getByLabelText(t.mapping.mealName("Brunch", 31)), {
      target: { value: "new" },
    });
    fireEvent.change(screen.getByLabelText(t.mapping.mealName("Supper", 88)), {
      target: { value: MEALS_MAPPING.mealTypes[2]?.id },
    });
    fireEvent.click(screen.getByRole("button", { name: t.mapping.continue }));
    expect(onContinue).toHaveBeenCalledTimes(1);
  });

  it("offers saving a mapping to the owner and admins only", async () => {
    const { unmount } = await show(
      <MappingScreen {...props} mapping={WEIGHT_MAPPING} onContinue={NOTHING} />,
    );
    expect(screen.queryByText(t.mapping.saveForHousehold)).toBeNull();
    unmount();
    await show(<MappingScreen {...props} canSave mapping={WEIGHT_MAPPING} onContinue={NOTHING} />);
    expect(screen.getByText(t.mapping.saveForHousehold)).toBeTruthy();
  });
});

describe("review (§31.4)", () => {
  it("counts the rows a range keeps", () => {
    const rows: [string, number][] = [
      ["2026-09-01", 3],
      ["2026-09-02", 4],
      ["2026-09-03", 5],
    ];
    expect(rowsInRange(rows, null, null)).toBe(12);
    expect(rowsInRange(rows, "2026-09-02", null)).toBe(9);
    expect(rowsInRange(rows, "2026-09-02", "2026-09-02")).toBe(4);
  });

  it("skips days that have something unless asked, and makes foods only when asked", async () => {
    const onImport = vi.fn();
    await show(
      <ReviewScreen
        review={{ ...DIARY_REVIEW, existingDays: 38 }}
        status="ready"
        offline={false}
        onImport={onImport}
        onCancel={NOTHING}
        onDownloadBad={NOTHING}
      />,
    );
    expect(screen.getByText(t.review.existing(38, t.review.existingKinds.diary))).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: t.review.importCount(4212) }));
    expect(onImport).toHaveBeenLastCalledWith({
      addToExisting: false,
      from: null,
      to: null,
      makeFoods: false,
    });

    fireEvent.click(screen.getByRole("switch", { name: t.review.addToExisting }));
    fireEvent.click(screen.getByRole("switch", { name: t.review.foods(214) }));
    fireEvent.click(screen.getByRole("button", { name: t.review.importCount(4212) }));
    expect(onImport).toHaveBeenLastCalledWith({
      addToExisting: true,
      from: null,
      to: null,
      makeFoods: true,
    });
  });

  it("refuses a range that ends before it starts", async () => {
    const onImport = vi.fn();
    await show(
      <ReviewScreen
        review={DIARY_REVIEW}
        status="ready"
        offline={false}
        initial={{ from: "2026-10-01", to: "2026-09-01" }}
        onImport={onImport}
        onCancel={NOTHING}
        onDownloadBad={NOTHING}
      />,
    );
    expect(screen.getByText(t.review.rangeBad)).toBeTruthy();
  });

  it("names the reason for each bad row in plain words", async () => {
    await show(
      <ReviewScreen
        review={DIARY_REVIEW}
        status="ready"
        offline={false}
        onImport={NOTHING}
        onCancel={NOTHING}
        onDownloadBad={NOTHING}
      />,
    );
    expect(screen.getByText(t.review.badLine(88, t.review.reasons.date))).toBeTruthy();
    expect(
      screen.getByText(t.review.badLine(140, t.review.reasons.notNumber(strings.nutrients.energy))),
    ).toBeTruthy();
    expect(screen.getByText(t.review.badMore(7))).toBeTruthy();
  });
});

describe("the import's result and undo (§31.5, §31.6)", () => {
  const links = {
    day: (date: string) => ({ to: `/today/${date}` }),
    imports: { to: "/imports" },
  };
  const done = {
    state: "done" as const,
    stopped: false,
    written: 4170,
    skippedExisting: 30,
    skippedRange: 0,
    bad: 12,
    foodsMade: 0,
    exercisesMade: 0,
    first: "2026-07-01",
    last: "2026-11-15",
  };

  it("links the first and last day written, and asks before undoing", async () => {
    const onAsk = vi.fn();
    const onUndo = vi.fn();
    const { unmount } = await show(
      <ImportJobScreen
        fileName="log.csv"
        kind="diary"
        job={done}
        asking={false}
        busy={false}
        offline={false}
        links={links}
        onStop={NOTHING}
        onAsk={onAsk}
        onUndo={onUndo}
        onRetry={NOTHING}
        onAgain={NOTHING}
      />,
    );
    const days = screen.getAllByRole("link").map((l) => l.getAttribute("href"));
    expect(days).toContain("/today/2026-07-01");
    expect(days).toContain("/today/2026-11-15");
    fireEvent.click(screen.getByRole("button", { name: t.job.undo }));
    expect(onAsk).toHaveBeenCalledWith(true);
    expect(onUndo).not.toHaveBeenCalled();
    unmount();

    await show(
      <ImportJobScreen
        fileName="log.csv"
        kind="diary"
        job={done}
        asking
        busy={false}
        offline={false}
        links={links}
        onStop={NOTHING}
        onAsk={onAsk}
        onUndo={onUndo}
        onRetry={NOTHING}
        onAgain={NOTHING}
      />,
    );
    expect(screen.getByText(t.job.undoBody(4170))).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: t.job.undoConfirm }));
    expect(onUndo).toHaveBeenCalledTimes(1);
  });

  it("offers no undo when a failure wrote nothing", async () => {
    await show(
      <ImportJobScreen
        fileName="log.csv"
        kind="diary"
        job={{ state: "failed", failure: "unreadable", written: 0, fileKeptUntil: "2026-12-07" }}
        asking={false}
        busy={false}
        offline={false}
        links={links}
        onStop={NOTHING}
        onAsk={NOTHING}
        onUndo={NOTHING}
        onRetry={NOTHING}
        onAgain={NOTHING}
      />,
    );
    expect(screen.getByText(t.job.nothingWritten)).toBeTruthy();
    expect(screen.getByRole("button", { name: t.job.retry })).toBeTruthy();
    expect(screen.queryByRole("button", { name: t.job.undo })).toBeNull();
  });
});

describe("the export (§32)", () => {
  const e = strings.exports;
  const props = {
    photoCount: 27,
    today: "2026-11-30",
    timeZone: "America/New_York",
    busy: false,
    loading: false,
    loadFailed: false,
    offline: false,
    readOnly: false,
    downloadHref: "/download",
    onAsk: NOTHING,
    onDelete: NOTHING,
    onRetry: NOTHING,
  };

  it("leaves photos out unless ticked", async () => {
    const onMake = vi.fn();
    await show(
      <ExportScreen
        {...props}
        current={{ state: "none", removedOn: null }}
        asking={null}
        onMake={onMake}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: e.make }));
    expect(onMake).toHaveBeenLastCalledWith(false, false);
    fireEvent.click(screen.getByRole("switch", { name: e.photos }));
    fireEvent.click(screen.getByRole("button", { name: e.make }));
    expect(onMake).toHaveBeenLastCalledWith(true, false);
  });

  it("asks before replacing a ready export, and says when it is removed", async () => {
    const onAsk = vi.fn();
    const onMake = vi.fn();
    await show(
      <ExportScreen
        {...props}
        current={{
          state: "ready",
          bytes: 2_600_000,
          madeAt: "2026-11-30T15:12:00Z",
          removesOn: "2026-12-01",
          withPhotos: false,
        }}
        asking={null}
        onAsk={onAsk}
        onMake={onMake}
      />,
    );
    expect(screen.getByText(e.removesTomorrow)).toBeTruthy();
    expect(screen.getByRole("link", { name: e.download }).getAttribute("href")).toBe("/download");
    fireEvent.click(screen.getByRole("button", { name: e.makeAnother }));
    expect(onAsk).toHaveBeenCalledWith("replace");
    expect(onMake).not.toHaveBeenCalled();
  });

  it("makes nothing with a read-only sign-in", async () => {
    await show(
      <ExportScreen
        {...props}
        readOnly
        current={{ state: "none", removedOn: null }}
        asking={null}
        onMake={NOTHING}
      />,
    );
    expect((screen.getByRole("button", { name: e.make }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(e.readOnly)).toBeTruthy();
  });
});

describe("the adaptive target's breakdown (§33.2)", () => {
  const a = strings.today.breakdown.adaptive;

  async function lines(breakdown: typeof ENOUGH_BREAKDOWN) {
    await show(
      <BreakdownLines breakdown={breakdown} target={breakdown.calculated} units={UNITS} />,
    );
    return screen.getAllByRole("listitem").map((li) => li.textContent ?? "");
  }

  it("says there is not enough to go on in one line", async () => {
    const all = await lines(NOT_ENOUGH_BREAKDOWN);
    expect(all.some((line) => line.includes(a.notEnough))).toBe(true);
    expect(all.some((line) => line.includes(a.used))).toBe(false);
  });

  it("names the estimate and the blend used, then the goal mode", async () => {
    const all = await lines(ENOUGH_BREAKDOWN);
    const names = all.map((line) => line.replace(/^\d+/, ""));
    const estimate = names.findIndex((line) => line.startsWith(a.estimate));
    const used = names.findIndex((line) => line.startsWith(a.used));
    const goal = names.findIndex((line) => line.startsWith(strings.today.breakdown.steps.goal));
    expect(estimate).toBeGreaterThan(-1);
    expect(used).toBe(estimate + 1);
    expect(goal).toBe(used + 1);
    expect(all.join(" ")).not.toContain(a.held);
  });

  it("says when the blend was held, and the floor follows as before", async () => {
    const all = await lines(HELD_BREAKDOWN);
    expect(all.join(" ")).toContain(a.held);
    expect(all.some((line) => line.includes(strings.today.breakdown.steps.floor))).toBe(true);
  });

  it("puts a measured figure in line 1, with the formula's for comparison", async () => {
    const all = await lines(MEASURED_BREAKDOWN);
    expect(all[0]).toContain(a.measuredOn("Mon 2 Nov"));
    expect(all.join(" ")).not.toContain(a.estimate);
  });

  it("draws a measured figure and the estimate together", async () => {
    const all = await lines(BOTH_BREAKDOWN);
    expect(all[0]).toContain(a.measuredOn("Mon 2 Nov"));
    expect(all.some((line) => line.includes(a.estimate))).toBe(true);
    expect(all.some((line) => line.includes(a.used))).toBe(true);
  });
});
