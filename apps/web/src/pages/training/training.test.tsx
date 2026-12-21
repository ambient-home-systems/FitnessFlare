import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { renderAt } from "../../test-utils";
import { clock, distanceAmount, filterExercises, liftAmount, plannedSetLine } from "./format";
import type { ExerciseListItem } from "./types";

afterEach(cleanup);

const item = (name: string, fields: Partial<ExerciseListItem> = {}): ExerciseListItem => ({
  ref: `catalog:${name}`,
  name,
  equipment: "barbell",
  primaryMuscles: ["quadriceps"],
  secondaryMuscles: [],
  starred: false,
  mark: null,
  ...fields,
});

const ALL = { muscle: null, equipment: null, whose: "all" } as const;
const names = (list: ExerciseListItem[]) => list.map((i) => i.name);

describe("searching the library on the phone (§41.1)", () => {
  const list = [
    item("Front squat"),
    item("Squat jump", { equipment: "bodyweight" }),
    item("Back squat", { starred: true }),
    item("Split squat", { starred: true }),
    item("Squat", { primaryMuscles: ["glutes"] }),
    item("Plié squat", { mark: "yours" }),
    item("Leg press", { mark: "household" }),
  ];

  it("lists by name with nothing typed", () => {
    expect(names(filterExercises(list, ALL, ""))).toEqual([
      "Back squat",
      "Front squat",
      "Leg press",
      "Plié squat",
      "Split squat",
      "Squat",
      "Squat jump",
    ]);
  });

  it("puts names that begin with what is typed first, then those that hold it, starred first in each", () => {
    expect(names(filterExercises(list, ALL, "squat"))).toEqual([
      "Squat",
      "Squat jump",
      "Back squat",
      "Split squat",
      "Front squat",
      "Plié squat",
    ]);
  });

  it("matches every word in any order, whatever the capitals or accents", () => {
    expect(names(filterExercises(list, ALL, "SQUAT plie"))).toEqual(["Plié squat"]);
    expect(names(filterExercises(list, ALL, "squat back"))).toEqual(["Back squat"]);
  });

  it("filters by muscle, equipment and whose", () => {
    expect(names(filterExercises(list, { ...ALL, muscle: "glutes" }, ""))).toEqual(["Squat"]);
    expect(names(filterExercises(list, { ...ALL, equipment: "bodyweight" }, ""))).toEqual([
      "Squat jump",
    ]);
    expect(names(filterExercises(list, { ...ALL, whose: "starred" }, ""))).toEqual([
      "Back squat",
      "Split squat",
    ]);
    expect(names(filterExercises(list, { ...ALL, whose: "yours" }, ""))).toEqual(["Plié squat"]);
    expect(names(filterExercises(list, { ...ALL, whose: "household" }, ""))).toEqual(["Leg press"]);
  });
});

describe("numbers in training (§38.3)", () => {
  it("shows a weight lifted with as many decimal places as it has, up to two", () => {
    expect(liftAmount(102.5, "kg")).toBe("102.5 kg");
    expect(liftAmount(1.25, "kg")).toBe("1.25 kg");
    expect(liftAmount(225 * 0.45359237, "lb")).toBe("225 lb");
  });

  it("shows a time as minutes and seconds, and above an hour with hours", () => {
    expect(clock(90)).toBe("1:30");
    expect(clock(45)).toBe("0:45");
    expect(clock(3725)).toBe("1:02:05");
  });

  it("shows a set's distance in metres or kilometres, yards or miles", () => {
    expect(distanceAmount(500, "km")).toBe("500 m");
    expect(distanceAmount(2000, "km")).toBe("2 km");
    expect(distanceAmount(91.44, "mi")).toBe("100 yd");
    expect(distanceAmount(1609.344 * 3, "mi")).toBe("3 mi");
  });

  it("says a planned set in a line, with weight added or taken off", () => {
    const units = { lift: "lb", distance: "mi", restSeconds: 90 } as const;
    const set = { id: "s", kind: "work", reps: 6, durationS: null, distanceM: null } as const;
    expect(plannedSetLine({ ...set, weightKg: 135 * 0.45359237 }, "weight_reps", units)).toBe(
      "Work · 6 reps · 135 lb to start",
    );
    expect(plannedSetLine({ ...set, weightKg: -15 * 0.45359237 }, "weighted_reps", units)).toBe(
      "Work · 6 reps · 15 lb taken off to start",
    );
  });
});

describe("the library mock", () => {
  it("never marks a catalog exercise, and never names who made a household one", async () => {
    await renderAt("/mock/training/exercises");
    const region = screen.getByRole("region", { name: "Exercises" });
    const squat = within(region).getByRole("link", { name: /^Back squat/ });
    expect(squat.textContent).not.toMatch(/Yours|Household|Private/);
    expect(within(region).getByRole("link", { name: /^Ball slam/ }).textContent).toMatch(
      /Household/,
    );
    expect(region.textContent).not.toMatch(/Robin|Sam/);
  });

  it("offers a new exercise with the name typed when nothing is found", async () => {
    await renderAt("/mock/training/exercises?scene=search-none");
    expect(screen.getByText("Nothing found for “sled push”.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "New exercise called “sled push”" })).toBeTruthy();
  });

  it("says the library is not set up, and lists the household's own", async () => {
    await renderAt("/mock/training/exercises?scene=not-set-up");
    expect(screen.getByText(/has not been set up yet/)).toBeTruthy();
    expect(screen.getByText("3 exercises")).toBeTruthy();
  });

  it("chooses several exercises together, used lately first", async () => {
    await renderAt("/mock/training/exercises?scene=chooser");
    const sheet = screen.getByRole("dialog", { name: "Add exercises" });
    const recent = within(sheet).getByRole("region", { name: "Used lately" });
    expect(within(recent).getAllByRole("checkbox")).toHaveLength(3);
    expect(within(sheet).getByRole("button", { name: "Add 2 exercises" })).toBeTruthy();
    fireEvent.click(within(recent).getAllByRole("checkbox")[1] as HTMLElement);
    expect(within(sheet).getByRole("button", { name: "Add 3 exercises" })).toBeTruthy();
  });
});

describe("an exercise", () => {
  it("credits each picture and the exercise's source", async () => {
    await renderAt("/mock/training/exercise");
    expect(screen.getByText(/Picture by A\. Example, CC BY-SA 4\.0/)).toBeTruthy();
    expect(screen.getByText("From wger, by A. Example, CC BY-SA 4.0")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Next picture" }));
    expect(screen.getByText(/Picture by B\. Example, CC BY 4\.0/)).toBeTruthy();
  });

  it("draws the muscle diagram with no picture, and says the same in words", async () => {
    await renderAt("/mock/training/exercise?scene=diagram");
    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.getByText("Works: chest. Also: shoulders and triceps.")).toBeTruthy();
    expect(document.querySelectorAll("svg .fill-accent").length).toBeGreaterThan(0);
  });

  it("offers a copy, never Edit, of a household or catalog exercise", async () => {
    await renderAt("/mock/training/exercise?scene=household");
    expect(screen.getByRole("link", { name: "Make my own copy" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Edit" })).toBeNull();
  });

  it("says instructions need a connection when never opened offline", async () => {
    await renderAt("/mock/training/exercise?scene=offline");
    expect(screen.getByText("Instructions need a connection.")).toBeTruthy();
  });
});

describe("routines and plans", () => {
  it("says a routine on the plan leaves it when deleted", async () => {
    await renderAt("/mock/training/routine?scene=delete");
    expect(
      screen.getByText("It is on your plan on Mondays and Thursdays, and will leave it."),
    ).toBeTruthy();
  });

  it("marks today in the week of the cycle it falls in", async () => {
    await renderAt("/mock/training/plan?scene=four-weeks");
    expect(screen.getByText("Week 2 of 4")).toBeTruthy();
    const marked = document.querySelectorAll('[aria-current="date"]');
    expect(marked).toHaveLength(1);
    expect(marked[0]?.closest("section")?.getAttribute("aria-label")).toBe("Week 2");
  });
});

describe("both placements of decision 4", () => {
  it("puts Training in Foods' place in placement (b)", async () => {
    await renderAt("/mock/training/placement?scene=b-training");
    const nav = screen.getByRole("navigation", { name: "Main" });
    const labels = within(nav)
      .getAllByRole("link")
      .map((link) => link.textContent || link.getAttribute("aria-label"));
    expect(labels).toEqual(["Today", "Training", "Log food", "Trends", "More"]);
  });

  it("shows the band for a workout in progress, with Resume", async () => {
    await renderAt("/mock/training/placement?scene=a-band");
    expect(screen.getByText("Workout in progress · 24 min")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Resume" })).toBeTruthy();
  });

  it("shows Exercise library under More to the owner, and not to a member", async () => {
    await renderAt("/mock/training/placement?scene=a-more");
    expect(screen.getByRole("link", { name: "Exercise library" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Credits" })).toBeTruthy();
    cleanup();
    await renderAt("/mock/training/placement?scene=a-member");
    expect(screen.queryByRole("link", { name: "Exercise library" })).toBeNull();
    expect(screen.getByRole("link", { name: "Credits" })).toBeTruthy();
  });
});
