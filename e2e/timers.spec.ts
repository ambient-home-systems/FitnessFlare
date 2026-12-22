import { expect, test } from "./fixtures";
import { acceptInvitation, blocking, invite, newAddress, uuidv7 } from "./helpers";

// Timers and the guide on real data (T3.15): a timer set up, run from the
// clock past the end of its rounds while the member is on another screen
// (the band names it), its result logged as a timed workout that Today
// lists; and a routine's workout walked through the guide to its end. That
// each kind runs through a locked iPhone and is right on return is the
// owner's check.

test("a timer runs from the clock and is logged as a workout", async ({
  page,
  baseURL,
  browserName,
  clientAddress,
}) => {
  const sam = {
    name: "Sam",
    email: newAddress("sam", browserName),
    password: "a long password for sam",
  };
  await acceptInvitation(page, await invite(baseURL ?? "", sam.email, clientAddress), sam);
  await page.clock.install();

  await page.goto("/training/timers?kind=intervals");
  await expect(page.getByRole("heading", { level: 1, name: "Intervals" })).toBeVisible();
  expect(await blocking(page), "a timer's set-up").toEqual([]);
  await page.getByRole("textbox", { name: "Work, min" }).fill("0");
  await page.getByRole("textbox", { name: "Work, s" }).fill("20");
  await page.getByRole("textbox", { name: "Rest, min" }).fill("0");
  await page.getByRole("textbox", { name: "Rest, s" }).fill("10");
  await page.getByRole("textbox", { name: "Rounds" }).fill("3");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.getByText("Starting in")).toBeVisible();
  await page.getByRole("button", { name: "Skip", exact: true }).click();
  await expect(page.getByText("Round 1 of 3")).toBeVisible();
  await page.waitForFunction(() => document.getAnimations().length === 0);
  expect(await blocking(page), "a timer running").toEqual([]);

  // Another screen while it runs: the band names the timer.
  await page.goto("/today");
  await expect(page.getByText("Timer · Intervals")).toBeVisible();
  await page.clock.fastForward("00:35");
  await page.getByRole("link", { name: "Open", exact: true }).click();
  await expect(page.getByText("Round 2 of 3")).toBeVisible();

  // Past its end (3 rounds of 20 s, 2 rests of 10 s): its result, 3 rounds.
  await page.clock.fastForward("01:00");
  await expect(page.getByRole("heading", { name: "Timer done" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Rounds finished" })).toHaveValue("3");
  await page.getByRole("textbox", { name: "Note" }).fill("Bike");
  await page.getByRole("button", { name: "Log it" }).click();
  await expect(page.getByRole("heading", { name: "Logged" })).toBeVisible();

  // The timed workout is on Today, its result in place of its sets.
  await page.getByRole("link", { name: "See it on Today" }).click();
  await expect(page.getByText(/Intervals · .* · 3 rounds/)).toBeVisible();
  await expect(page.getByText("Timer · Intervals")).toHaveCount(0);
});

test("a routine's workout is walked through the guide", async ({
  page,
  baseURL,
  browserName,
  clientAddress,
}) => {
  const kai = {
    name: "Kai",
    email: newAddress("kai", browserName),
    password: "a long password for kai",
  };
  await acceptInvitation(page, await invite(baseURL ?? "", kai.email, clientAddress), kai);
  const write = (method: string, path: string, data: unknown) =>
    page.request.fetch(`/api/v1/profiles/me${path}`, {
      method,
      headers: { Origin: baseURL ?? "" },
      data,
    });
  const exerciseId = uuidv7();
  const made = await write("POST", "/exercises", {
    id: exerciseId,
    name: "Goblet squat",
    visibility: "private",
    category: "strength",
    equipment: "dumbbell",
    records: "weight_reps",
    primaryMuscles: ["quadriceps"],
    secondaryMuscles: [],
    instructions: "Hold the weight at your chest.\nSit back and down.",
  });
  expect(made.status(), await made.text()).toBe(201);
  const routineId = uuidv7();
  const routine = await write("POST", "/routines", {
    id: routineId,
    name: "Legs",
    note: null,
    timer: null,
    items: [
      {
        id: uuidv7(),
        exerciseRef: `own:${exerciseId}`,
        name: "Goblet squat",
        records: "weight_reps",
        superset: null,
        note: null,
        rule: { kind: "none" },
        sets: [1, 2].map(() => ({
          id: uuidv7(),
          kind: "work",
          weightKg: 20,
          reps: 8,
          durationS: null,
          distanceM: null,
        })),
      },
    ],
  });
  expect(routine.status(), await routine.text()).toBe(201);

  await page.goto("/training");
  await expect(page.getByRole("heading", { level: 1, name: "Training" })).toBeVisible();
  await page.goto(`/training/start?from=training&routine=${routineId}`);
  await expect(page).toHaveURL(/\/training\/workout\//);
  await page.getByRole("button", { name: "Workout menu" }).click();
  await page.getByRole("button", { name: "Guide me" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Guide" })).toBeVisible();
  await expect(page.getByText("Set 1 of 2")).toBeVisible();
  await expect(page.getByText("Hold the weight at your chest.")).toBeVisible();
  await page.waitForFunction(() => document.getAnimations().length === 0);
  expect(await blocking(page), "the guide").toEqual([]);

  // Done ticks the set, then the rest counts down; Skip moves on to the next set.
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.getByText("Next: set 2 of 2")).toBeVisible();
  await page.getByRole("button", { name: "Skip", exact: true }).click();
  await expect(page.getByText("Set 2 of 2")).toBeVisible();

  // The place comes from the workout: the list and back finds the same set.
  await page.getByRole("button", { name: "Back to the list" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Legs" })).toBeVisible();
  await page.getByRole("button", { name: "Workout menu" }).click();
  await page.getByRole("button", { name: "Guide me" }).click();
  await expect(page.getByText("Set 2 of 2")).toBeVisible();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.getByRole("button", { name: "Skip", exact: true }).click();
  await expect(page.getByText("Every set is done.")).toBeVisible();
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Workout finished" })).toBeVisible();
});

test("a routine's timer runs above its exercises and its result is kept with the workout", async ({
  page,
  baseURL,
  browserName,
  clientAddress,
}) => {
  const lee = {
    name: "Lee",
    email: newAddress("lee", browserName),
    password: "a long password for lee",
  };
  await acceptInvitation(page, await invite(baseURL ?? "", lee.email, clientAddress), lee);
  const write = (method: string, path: string, data: unknown) =>
    page.request.fetch(`/api/v1/profiles/me${path}`, {
      method,
      headers: { Origin: baseURL ?? "" },
      data,
    });
  const exerciseId = uuidv7();
  expect(
    (
      await write("POST", "/exercises", {
        id: exerciseId,
        name: "Burpee",
        visibility: "private",
        category: "strength",
        equipment: "bodyweight",
        records: "reps",
        primaryMuscles: ["quadriceps"],
        secondaryMuscles: [],
        instructions: "",
      })
    ).status(),
  ).toBe(201);
  const routineId = uuidv7();
  const made = await write("POST", "/routines", {
    id: routineId,
    name: "Conditioning",
    note: null,
    timer: { kind: "as_many_rounds", seconds: 600 },
    items: [
      {
        id: uuidv7(),
        exerciseRef: `own:${exerciseId}`,
        name: "Burpee",
        records: "reps",
        superset: null,
        note: null,
        rule: { kind: "none" },
        sets: [1, 2].map(() => ({
          id: uuidv7(),
          kind: "work",
          weightKg: null,
          reps: 10,
          durationS: null,
          distanceM: null,
        })),
      },
    ],
  });
  expect(made.status(), await made.text()).toBe(201);

  await page.goto("/training");
  await expect(page.getByRole("heading", { level: 1, name: "Training" })).toBeVisible();
  await page.goto(`/training/start?from=training&routine=${routineId}`);
  await expect(page).toHaveURL(/\/training\/workout\//);
  const workoutId = new URL(page.url()).pathname.split("/").pop() ?? "";
  const timer = page.getByRole("region", { name: "Timer" });
  await expect(timer.getByText("As many rounds as possible")).toBeVisible();

  // A set ticked while it runs starts no rest.
  await page.getByRole("button", { name: /^Log / }).first().click();
  await expect(page.getByText("Rest left")).toHaveCount(0);

  // Ended early, after asking: the rounds and reps are typed in place.
  await timer.getByRole("button", { name: "End", exact: true }).click();
  await page.getByRole("button", { name: "End it" }).click();
  await timer.getByRole("textbox", { name: "Rounds finished" }).fill("4");
  await timer.getByRole("textbox", { name: "Reps into the next round" }).fill("6");
  await expect(timer.getByText("4 rounds + 6")).toBeVisible();
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await page.getByRole("button", { name: "Finish without them" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Workout finished" })).toBeVisible();

  const today = await page.evaluate(() => new Date().toLocaleDateString("en-CA"));
  const held = async () => {
    const answer = await page.request.get(`/api/v1/profiles/me/workouts?from=${today}&to=${today}`);
    const body = (await answer.json()) as {
      workouts: {
        workout: { id: string; kind: string; result: unknown; endedAt: string | null };
      }[];
    };
    const found = body.workouts.find((one) => one.workout.id === workoutId)?.workout;
    return found ? { kind: found.kind, result: found.result, ended: found.endedAt !== null } : null;
  };
  await expect
    .poll(held, { timeout: 45_000 })
    .toEqual({ kind: "timed", result: { kind: "rounds", rounds: 4, reps: 6 }, ended: true });
});
