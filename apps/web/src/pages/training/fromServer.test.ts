import {
  type CatalogImportView,
  type ExerciseSettings,
  emptyCatalogCounts,
} from "@fitnessflare/schema";
import {
  benchPress,
  catalogSummaries,
  doorwayStretch,
  intervalDay,
  ownExercises,
  retiredRow,
  sandbagCarry,
  squat,
  strengthDay,
  twoWeekPlan,
} from "@fitnessflare/schema/fixtures";
import { describe, expect, it } from "vitest";
import {
  catalogImportOf,
  inLibrary,
  libraryItems,
  markOf,
  planDraftOf,
  plannedSetOf,
  planView,
  routineFields,
  secondsOf,
  settingsByRef,
  settingsRequest,
  shownPlan,
  stopOf,
  timerOfChoice,
} from "./fromServer";
import type { TrainingUnits } from "./types";

const LB: TrainingUnits = { lift: "lb", distance: "mi", restSeconds: 120 };
const KG: TrainingUnits = { lift: "kg", distance: "km", restSeconds: 120 };

const starredSquat: ExerciseSettings = {
  exerciseRef: squat.ref,
  starred: true,
  restSeconds: null,
  stepKg: null,
  records: null,
  note: null,
  version: 2,
};

describe("the library's rows", () => {
  it("lists the catalog and the household's own, by name, leaving out what left the library", () => {
    const items = libraryItems(
      catalogSummaries,
      [...ownExercises, { ...sandbagCarry, id: "x", ref: "own:x", name: "Gone", archived: true }],
      settingsByRef([starredSquat]),
    );
    const names = items.map((item) => item.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "en")));
    expect(names).not.toContain(retiredRow.name);
    expect(names).not.toContain("Gone");
    expect(items.find((item) => item.ref === squat.ref)?.starred).toBe(true);
    expect(items.find((item) => item.ref === benchPress.ref)?.mark).toBeNull();
    expect(items.find((item) => item.ref === sandbagCarry.ref)?.mark).toBe("yours");
    expect(items.find((item) => item.ref === doorwayStretch.ref)?.mark).toBe("private");
  });

  it("marks another member's exercise as the household's, never naming them", () => {
    expect(markOf({ mine: false, visibility: "household" })).toBe("household");
  });

  it("says an exercise is gone only once the phone knows", () => {
    expect(inLibrary(retiredRow.ref, catalogSummaries, ownExercises)).toBe(false);
    expect(inLibrary(squat.ref, catalogSummaries, ownExercises)).toBe(true);
    expect(inLibrary(squat.ref, undefined, undefined)).toBe(true);
    expect(inLibrary("own:nobody", catalogSummaries, ownExercises)).toBe(false);
  });
});

describe("settings for an exercise", () => {
  it("sends the whole row, changing only what was asked, at the version read", () => {
    expect(settingsRequest(starredSquat, { restSeconds: 90 })).toEqual({
      version: 2,
      starred: true,
      restSeconds: 90,
      stepKg: null,
      records: null,
      note: null,
    });
    expect(settingsRequest(undefined, { starred: true })).toMatchObject({
      version: null,
      starred: true,
    });
  });
});

describe("a routine's sets as typed", () => {
  it("reads times, and nothing else, as seconds", () => {
    expect(secondsOf("1:30")).toBe(90);
    expect(secondsOf("45")).toBe(45);
    expect(secondsOf("1:02:03")).toBe(3723);
    expect(secondsOf("")).toBeNull();
    expect(secondsOf("a minute")).toBeNull();
  });

  it("stores pounds as kilograms, and a starting weight only on a work set", () => {
    const set = {
      id: "s",
      kind: "work" as const,
      weight: "135",
      reps: "5",
      time: "",
      distance: "",
    };
    expect(plannedSetOf(set, LB).weightKg).toBeCloseTo(61.235, 3);
    expect(plannedSetOf(set, KG).weightKg).toBe(135);
    expect(plannedSetOf({ ...set, kind: "warmup" }, LB).weightKg).toBeNull();
  });

  it("stores yards and metres as metres", () => {
    const set = { id: "s", kind: "work" as const, weight: "", reps: "", time: "", distance: "100" };
    expect(plannedSetOf(set, LB).distanceM).toBeCloseTo(91.44, 2);
    expect(plannedSetOf(set, KG).distanceM).toBe(100);
  });

  it("sends nothing an exercise does not record", () => {
    const fields = routineFields(
      {
        name: "  Push  ",
        note: "",
        items: [
          {
            id: "i",
            exerciseRef: squat.ref,
            name: squat.name,
            records: "time",
            superset: null,
            note: null,
            rule: { kind: "none" },
            stepKg: 2.5,
            retired: false,
            sets: [{ id: "s", kind: "work", weight: "100", reps: "5", time: "0:45", distance: "" }],
          },
        ],
        timer: "",
      },
      KG,
      null,
    );
    expect(fields.name).toBe("Push");
    expect(fields.note).toBeNull();
    expect(fields.items[0]?.sets[0]).toEqual({
      id: "s",
      kind: "work",
      weightKg: null,
      reps: null,
      durationS: 45,
      distanceM: null,
    });
  });

  it("keeps the routine's own timer, or takes a kind's starting one", () => {
    const own = intervalDay.timer;
    expect(timerOfChoice("current", own)).toEqual(own);
    expect(timerOfChoice("", own)).toBeNull();
    expect(timerOfChoice("intervals", null)?.kind).toBe("intervals");
  });
});

describe("plans", () => {
  const routines = [strengthDay, intervalDay];

  it("shows the plan in force, and else the next to start", () => {
    const ahead = { ...twoWeekPlan, id: `${twoWeekPlan.id.slice(0, -1)}f`, startsOn: "2099-01-05" };
    expect(shownPlan([twoWeekPlan, ahead], "2099-01-01")?.id).toBe(twoWeekPlan.id);
    expect(shownPlan([ahead], "2099-01-01")?.id).toBe(ahead.id);
    expect(shownPlan([], "2099-01-01")).toBeNull();
  });

  it("names each day's routine, marks the week, and says when a routine was deleted", () => {
    const view = planView(twoWeekPlan, [strengthDay], twoWeekPlan.startsOn);
    expect(view.weeks[0]?.monday).toBe(strengthDay.name);
    expect(view.currentWeek).toBe(1);
    expect(view.routineDeleted).toBe(true);
    expect(planView(twoWeekPlan, routines, twoWeekPlan.startsOn).routineDeleted).toBe(false);
  });

  it("starts the editor from today, with a deleted routine's days as nothing", () => {
    const draft = planDraftOf(twoWeekPlan, [strengthDay], "2099-01-01");
    expect(draft.startsOn).toBe("2099-01-01");
    expect(draft.weeks[1]?.saturday).toBeNull();
    expect(draft.weeks[0]?.monday).toBe(strengthDay.id);
  });

  it("stops a plan yesterday, or removes one that has not begun before today", () => {
    expect(stopOf(twoWeekPlan, "2099-01-10")).toEqual({ endsOn: "2099-01-09" });
    expect(stopOf({ ...twoWeekPlan, startsOn: "2099-01-10" }, "2099-01-10")).toBe("delete");
  });
});

describe("the catalog's import", () => {
  const view = (fields: Partial<CatalogImportView>): CatalogImportView => ({
    id: "00000000-0000-7000-8000-000000000001",
    status: "working",
    progress: null,
    counts: emptyCatalogCounts(),
    failure: null,
    startedAt: "2026-12-22T06:00:00.000Z",
    finishedAt: null,
    ...fields,
  });

  it("shows how far it has got, from exercises to pictures", () => {
    expect(
      catalogImportOf(
        view({ progress: { phase: "exercises", source: "wger", done: 600, total: 870 } }),
        [],
      ),
    ).toEqual({ state: "reading", done: 600, total: 870 });
    expect(
      catalogImportOf(
        view({ progress: { phase: "pictures", source: "wger", done: 8, total: null } }),
        [],
      ),
    ).toEqual({ state: "pictures", done: 8, total: 8 });
  });

  it("counts what it did and what it left out", () => {
    const counts = emptyCatalogCounts();
    counts.added = 1800;
    counts.picturesAdded = 391;
    counts.leftOut.license = 2;
    counts.leftOut.not_image = 1;
    expect(catalogImportOf(view({ status: "done", counts }), [])).toMatchObject({
      state: "done",
      added: 1800,
      pictures: 391,
      leftOut: { license: 2, notImage: 1 },
    });
  });

  it("says a failure goes on, and an import stopped for a member no longer an admin is stopped", () => {
    expect(
      catalogImportOf(view({ status: "failed", failure: "source_unreadable" }), [
        { source: "wger", exercises: 10, retired: 0, pictures: 0, lastImportedAt: null },
      ]),
    ).toEqual({ state: "failed", stage: "reading", kept: 10 });
    expect(catalogImportOf(view({ status: "failed", failure: "not_admin" }), [])).toEqual({
      state: "stopped",
    });
    expect(catalogImportOf(null, [])).toEqual({ state: "idle" });
  });
});
