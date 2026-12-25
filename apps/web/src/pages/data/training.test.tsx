import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  EXERCISE_NAMES,
  NAMES_ANSWERED,
  WORKOUT_FILE,
  WORKOUT_MAPPING,
  WORKOUT_REVIEW,
} from "../../mock/yourData";
import { strings } from "../../strings";
import { ExerciseNamesScreen } from "./ExerciseNamesScreen";
import { ExportScreen } from "./ExportScreen";
import { toAnswers } from "./fromServer";
import { ChooseFileScreen, MappingScreen, offeredKinds, ReviewScreen } from "./ImportScreens";

// T3.26: training's files in the importer and tracks in the export (feature
// spec §74), on the screens, before anything of it is connected.

afterEach(cleanup);

const t = strings.imports;
const NOTHING = () => {};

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

describe("choosing a training file", () => {
  it("offers workouts, activities and exercises only when they are", async () => {
    expect(offeredKinds(false)).not.toContain("workouts");
    expect(offeredKinds(true)).toEqual(expect.arrayContaining(["workouts", "activities"]));
    await show(
      <ChooseFileScreen
        initialKind={null}
        detected={null}
        file={WORKOUT_FILE}
        state={{ step: "choosing" }}
        under18={false}
        offline={false}
        onChoose={NOTHING}
        onRead={NOTHING}
      />,
    );
    expect(screen.queryByRole("radio", { name: t.kinds.workouts })).toBeNull();
    cleanup();
    await show(
      <ChooseFileScreen
        initialKind={null}
        detected={null}
        file={WORKOUT_FILE}
        state={{ step: "choosing" }}
        under18={false}
        training
        offline={false}
        onChoose={NOTHING}
        onRead={NOTHING}
      />,
    );
    expect(screen.getByRole("radio", { name: t.kinds.workouts })).toBeTruthy();
  });
});

describe("a workout file's mapping", () => {
  it("waits for each kind of set, and sends them", async () => {
    const onContinue = vi.fn();
    await show(
      <MappingScreen
        mapping={WORKOUT_MAPPING}
        canSave={false}
        status="ready"
        savedName={null}
        savingMapping={false}
        offline={false}
        onUseSaved={NOTHING}
        onRenameSaved={NOTHING}
        onDeleteSaved={NOTHING}
        onSaveMapping={NOTHING}
        onContinue={onContinue}
        onCancel={NOTHING}
      />,
    );
    const answer = (label: string, value: string) =>
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
    answer(t.mapping.unit("Weight", "Load"), "lb");
    answer(t.mapping.unit("Distance", "Carry distance"), "m");
    answer(t.mapping.setKindName("Top", 288), "work");
    fireEvent.click(screen.getByRole("button", { name: t.mapping.continue }));
    expect(onContinue).not.toHaveBeenCalled();
    expect(screen.getByText(t.mapping.answerFirst)).toBeTruthy();
    answer(t.mapping.setKindName("Backoff", 96), "drop");
    fireEvent.click(screen.getByRole("button", { name: t.mapping.continue }));
    expect(onContinue).toHaveBeenCalledTimes(1);
    const choice = onContinue.mock.calls[0]?.[0];
    expect(toAnswers(choice, WORKOUT_MAPPING.questions).setKinds).toEqual({
      Top: "work",
      Backoff: "drop",
    });
  });
});

describe("exercise names (§74.2)", () => {
  it("waits for every name, never guesses, and sends each answer", async () => {
    const onContinue = vi.fn();
    await show(
      <ExerciseNamesScreen
        names={EXERCISE_NAMES}
        status="ready"
        offline={false}
        onContinue={onContinue}
        onCancel={NOTHING}
      />,
    );
    expect(screen.getByText(t.names.toAnswer(3))).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: t.names.continue }));
    expect(onContinue).not.toHaveBeenCalled();
    expect(screen.getByText(t.names.answerFirst(3))).toBeTruthy();

    // One left out, one chosen from the library, then the rest made own.
    const row = (name: string) => {
      const item = screen.getByText(name).closest("li");
      if (!item) throw new Error(`No row for ${name}`);
      return within(item);
    };
    fireEvent.click(row("Weighted plank").getByRole("button", { name: t.names.leaveOut }));
    fireEvent.click(row("Lat pull down").getByRole("button", { name: t.names.choose }));
    const sheet = screen.getByRole("dialog");
    fireEvent.change(within(sheet).getByLabelText(t.names.search), {
      target: { value: "lat pull" },
    });
    fireEvent.click(within(sheet).getByRole("button", { name: /^Lat pulldown/ }));
    fireEvent.click(screen.getByRole("button", { name: t.names.continue }));
    expect(onContinue).not.toHaveBeenCalled();
    // One is left, so "all the rest" is not offered for it alone.
    expect(screen.queryByRole("button", { name: t.names.allTheRest(1) })).toBeNull();
    fireEvent.click(row("Squat (high bar)").getByRole("button", { name: t.names.makeOwn }));
    fireEvent.click(screen.getByRole("button", { name: t.names.continue }));
    expect(onContinue).toHaveBeenCalledWith({
      "barbell bench press": { ref: "catalog:mock-1" },
      "Romanian Deadlift": { ref: "catalog:mock-3" },
      "Overhead press": { ref: "catalog:mock-8" },
      "Squat (high bar)": "own",
      "Lat pull down": { ref: "catalog:mock-4" },
      "Weighted plank": "skip",
    });
  });

  it("makes the rest own at once, and says when a choice's rows do not fit", async () => {
    await show(
      <ExerciseNamesScreen
        names={EXERCISE_NAMES}
        status="ready"
        offline={false}
        onContinue={NOTHING}
        onCancel={NOTHING}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: t.names.allTheRest(3) }));
    expect(screen.queryByText(t.names.toAnswer(3))).toBeNull();
    expect(screen.getByText(t.names.allMatched)).toBeTruthy();
    cleanup();
    await show(
      <ExerciseNamesScreen
        names={NAMES_ANSWERED}
        status="ready"
        offline={false}
        onContinue={NOTHING}
        onCancel={NOTHING}
      />,
    );
    expect(screen.getByText(t.names.mismatch(24, strings.training.records.time))).toBeTruthy();
  });
});

describe("a workout file's review", () => {
  it("counts workouts and sets, and imports the sets", async () => {
    await show(
      <ReviewScreen
        review={WORKOUT_REVIEW}
        status="ready"
        offline={false}
        onImport={NOTHING}
        onCancel={NOTHING}
        onDownloadBad={NOTHING}
      />,
    );
    expect(screen.getByText(t.review.workoutsLine(24, 360))).toBeTruthy();
    expect(screen.getByText(t.review.existing(2, t.review.existingKinds.workouts))).toBeTruthy();
    expect(screen.getByRole("button", { name: t.review.importSets(360) })).toBeTruthy();
  });
});

describe("tracks in the export (§74.3)", () => {
  it("leaves tracks out unless ticked, and draws the switch only when given", async () => {
    const e = strings.exports;
    const onMake = vi.fn();
    const props = {
      current: { state: "none", removedOn: null } as const,
      photoCount: 0,
      today: "2026-11-30",
      timeZone: "UTC",
      asking: null,
      busy: false,
      loading: false,
      loadFailed: false,
      offline: false,
      readOnly: false,
      downloadHref: "/download",
      onAsk: NOTHING,
      onDelete: NOTHING,
      onRetry: NOTHING,
      onMake,
    };
    await show(<ExportScreen {...props} />);
    expect(screen.queryByRole("switch", { name: e.tracks })).toBeNull();
    cleanup();
    await show(<ExportScreen {...props} trackCount={4} />);
    expect(screen.getByText(e.tracksHint(4))).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: e.make }));
    expect(onMake).toHaveBeenLastCalledWith(false, false);
    fireEvent.click(screen.getByRole("switch", { name: e.tracks }));
    fireEvent.click(screen.getByRole("button", { name: e.make }));
    expect(onMake).toHaveBeenLastCalledWith(false, true);
  });
});
