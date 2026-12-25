import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ExerciseRecords } from "./ExerciseRecords";
import type { ExerciseHistory } from "./types";

// What T3.31's try-out found: the estimate read "177.33 lb", and a warm-up in
// a past workout's line looked like a work set.
const LB = 0.45359237;
const history: ExerciseHistory = {
  name: "Bench press",
  records: "weight_reps",
  formula: "epley",
  held: [
    { kind: "heaviest", value: 140 * LB, date: "2026-12-25", link: { to: "/training/workout/b" } },
    // Epley's 140 lb × 8: 177.33 lb.
    {
      kind: "one_rep",
      value: 140 * LB * (1 + 8 / 30),
      date: "2026-12-25",
      link: { to: "/training/workout/b" },
    },
    {
      kind: "workout_volume",
      value: 3360.4 * LB,
      date: "2026-12-25",
      link: { to: "/training/workout/b" },
    },
  ],
  repsAtWeight: [],
  workouts: [
    {
      id: "a",
      date: "2026-12-25",
      name: "Upper A",
      sets: [
        { kind: "warmup", weightKg: 65 * LB, reps: 8, durationS: null, distanceM: null },
        { kind: "work", weightKg: 135 * LB, reps: 8, durationS: null, distanceM: null },
        { kind: "drop", weightKg: 95 * LB, reps: 10, durationS: null, distanceM: null },
      ],
      link: { to: "/training/workout/a" },
    },
  ],
};

async function draw() {
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <ExerciseRecords history={history} units={{ weight: "lb", distance: "mi" }} />
      ),
    }),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  await act(async () => {
    await router.load();
  });
  render(<RouterProvider router={router} />);
  await act(async () => {});
}

afterEach(cleanup);

describe("an exercise's records and history", () => {
  it("shows the estimate and the volume whole, and a real weight as lifted", async () => {
    await draw();
    expect(screen.getByText("140 lb")).toBeTruthy();
    expect(screen.getByText("177 lb")).toBeTruthy();
    expect(screen.getByText("3,360 lb")).toBeTruthy();
  });

  it("marks a warm-up and a drop set in a past workout as the workout screen does", async () => {
    await draw();
    expect(screen.getByText("W 65 lb × 8, 135 lb × 8, D 95 lb × 10")).toBeTruthy();
  });
});
