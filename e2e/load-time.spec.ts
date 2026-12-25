import { expect, test } from "./fixtures";
import { acceptInvitation, invite, newAddress, uuidv7 } from "./helpers";

/**
 * How long Today takes to show a full day, with its Check-in (T2.22) and its
 * Training card with a plan, a workout and a run (T3.29), on a
 * slow phone and a slow connection (T1.22), ported from Recipeflare. The
 * phone is imitated: the processor is held to a quarter of its speed and the
 * network to a slow 4G link. It is a guard against the app growing heavy,
 * with room to spare; it is not a measurement of any real phone. Chromium
 * only, since the imitation is Chromium's own (the DevTools protocol).
 */

const SLOW_4G = {
  offline: false,
  latency: 150,
  downloadThroughput: (1.6 * 1024 * 1024) / 8,
  uploadThroughput: (750 * 1024) / 8,
};

test("Today shows a full day within a few seconds on a slow phone, and sooner once installed", async ({
  page,
  browser,
  baseURL,
  browserName,
  clientAddress,
}) => {
  test.skip(browserName !== "chromium", "The slow phone is imitated through Chromium's DevTools");
  test.setTimeout(120_000);
  const sky = {
    name: "Sky",
    email: newAddress("sky", browserName),
    password: "a long password for sky",
  };
  await acceptInvitation(page, await invite(baseURL ?? "", sky.email, clientAddress), sky);

  // A full day: twenty entries across the four meals, and a typed goal.
  const today = await page.evaluate(() => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  });
  const send = async (method: "POST" | "PUT", path: string, data: unknown) => {
    const response = await page.request.fetch(`/api/v1/profiles/me${path}`, {
      method,
      data,
      headers: { Origin: baseURL ?? "" },
    });
    expect(response.ok(), await response.text()).toBe(true);
  };
  const types = (await (await page.request.get("/api/v1/profiles/me/meal-types")).json()) as {
    mealTypes: { id: string }[];
  };
  for (let n = 1; n <= 20; n++) {
    const foodId = uuidv7();
    await send("POST", "/foods", {
      id: foodId,
      name: `Slow Phone Food ${String(n).padStart(2, "0")}`,
      brand: null,
      barcode: null,
      basis: { amount: 100, unit: "g" },
      nutrients: { energy: 100 + n, protein: 5, carbs: 10, fat: 3 },
      portions: [],
      note: null,
      visibility: "private",
      source: "custom",
      sourceId: null,
    });
    await send("POST", "/diary-entries", {
      id: uuidv7(),
      localDate: today,
      mealTypeId: types.mealTypes[n % 4]?.id,
      foodId,
      quantity: 50,
      measure: { kind: "unit", unit: "g" },
    });
  }
  await send("PUT", "/goal", {
    id: uuidv7(),
    effectiveFrom: today,
    presetId: null,
    values: {
      energy: { kind: "typed", kcal: 2000 },
      macroMode: "percent",
      macros: { protein: 20, carbs: 50, fat: 30 },
      others: [],
      waterMl: 2000,
    },
  });

  // Check-in on Today (T2.22): every thing on, with something logged for
  // most, so the card asks for the day's Check-in as well as the diary.
  const settings = (await (await page.request.get("/api/v1/profiles/me/settings")).json()) as {
    settings: { checkIn: Record<string, unknown> };
    version: number;
  };
  await send("PUT", "/settings", {
    version: settings.version,
    settings: {
      ...settings.settings,
      checkIn: {
        ...settings.settings.checkIn,
        on: [
          "weight",
          "measurements",
          "vitals",
          "fasting",
          "mood",
          "mindfulness",
          "sleep",
          "photos",
        ],
        measurements: ["waist", "bodyFat"],
        vitals: ["restingHeartRate", "bloodPressure"],
      },
    },
  });
  const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
  await send("POST", "/weight-entries", { id: uuidv7(), localDate: today, weightKg: 72 });
  await send("POST", "/measurements", { id: uuidv7(), localDate: today, kind: "waist", value: 82 });
  await send("POST", "/mood-entries", {
    id: uuidv7(),
    localDate: today,
    localTime: "00:00",
    mood: 4,
    energy: 4,
    tags: [],
  });
  await send("POST", "/sleep-sessions", {
    id: uuidv7(),
    localDate: today,
    startedAt: hoursAgo(9),
    endedAt: hoursAgo(1),
  });

  // Training on Today (T3.29): a plan with a routine today, a finished workout
  // and a run, so the Training card draws the plan, a workout and an activity.
  const exerciseId = uuidv7();
  await send("POST", "/exercises", {
    id: exerciseId,
    name: "Slow Phone Squat",
    visibility: "private",
    category: "strength",
    equipment: "barbell",
    records: "weight_reps",
    primaryMuscles: ["quadriceps"],
    secondaryMuscles: [],
    instructions: "",
  });
  const routineId = uuidv7();
  await send("POST", "/routines", {
    id: routineId,
    name: "Slow Phone Legs",
    note: null,
    timer: null,
    items: [
      {
        id: uuidv7(),
        exerciseRef: `own:${exerciseId}`,
        name: "Slow Phone Squat",
        records: "weight_reps",
        superset: null,
        note: null,
        rule: { kind: "none" },
        sets: [1, 2, 3].map(() => ({
          id: uuidv7(),
          kind: "work",
          weightKg: 80,
          reps: 5,
          durationS: null,
          distanceM: null,
        })),
      },
    ],
  });
  await send("POST", "/training-plans", {
    id: uuidv7(),
    name: "Every day",
    weeks: [
      Object.fromEntries(
        ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"].map((d) => [
          d,
          routineId,
        ]),
      ),
    ],
    startsOn: today,
    endsOn: null,
  });
  const workoutId = uuidv7();
  const workoutExerciseId = uuidv7();
  const endedAt = hoursAgo(1);
  await send("PUT", `/workouts/${workoutId}`, {
    workout: {
      id: workoutId,
      rev: 1,
      deletedAt: null,
      localDate: today,
      startedAt: hoursAgo(2),
      endedAt,
      name: "Slow Phone Morning",
      kind: "strength",
      routineId: null,
      result: null,
      note: null,
    },
    exercises: [
      {
        id: workoutExerciseId,
        rev: 1,
        deletedAt: null,
        sort: 0,
        exerciseRef: `own:${exerciseId}`,
        name: "Slow Phone Squat",
        records: "weight_reps",
        superset: null,
        note: null,
      },
    ],
    sets: [0, 1, 2].map((sort) => ({
      id: uuidv7(),
      rev: 1,
      deletedAt: null,
      workoutExerciseId,
      sort,
      kind: "work",
      weightKg: 80,
      reps: 5,
      durationS: null,
      distanceM: null,
      effort: null,
      doneAt: endedAt,
    })),
  });
  await send("POST", "/activities", {
    id: uuidv7(),
    sport: "run",
    localDate: today,
    startedAt: hoursAgo(3),
    movingS: 1500,
    distanceM: 5000,
    name: "Slow Phone Run",
    avgHr: null,
    ascentM: null,
    energyKcal: null,
    shoeId: null,
    note: null,
  });

  // A phone that has never opened the app: the session, and nothing else.
  const state = await page.context().storageState();
  const phone = await browser.newContext({
    baseURL,
    storageState: { cookies: state.cookies, origins: [] },
    extraHTTPHeaders: { "CF-Connecting-IP": clientAddress },
    viewport: page.viewportSize(),
  });
  try {
    const slow = await phone.newPage();
    const session = await phone.newCDPSession(slow);
    await session.send("Network.enable");
    await session.send("Network.emulateNetworkConditions", SLOW_4G);
    await session.send("Emulation.setCPUThrottlingRate", { rate: 4 });

    const row = slow.getByRole("button", { name: /Slow Phone Food 20/ });
    const mood = slow
      .locator("section")
      .filter({ has: slow.getByRole("heading", { level: 2, name: "Check-in" }) })
      .getByText("Good", { exact: true });
    const training = slow
      .locator("section")
      .filter({ has: slow.getByRole("heading", { level: 2, name: "Training" }) });
    const trained = async () => {
      await expect(training.getByText("Slow Phone Legs")).toBeVisible({ timeout: 30_000 });
      await expect(training.getByText(/Slow Phone Morning/)).toBeVisible({ timeout: 30_000 });
      await expect(training.getByText(/Slow Phone Run/)).toBeVisible({ timeout: 30_000 });
    };

    // The first visit ever: everything comes over the network.
    let started = Date.now();
    await slow.goto("/today");
    await expect(row).toBeVisible({ timeout: 30_000 });
    await expect(mood).toBeVisible({ timeout: 30_000 });
    await trained();
    const first = Date.now() - started;

    // Once the app is on the phone, its own files no longer travel. The
    // worker takes over from the next open, not the one that installed it.
    await slow.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    started = Date.now();
    await slow.reload();
    await expect(row).toBeVisible({ timeout: 30_000 });
    await expect(mood).toBeVisible({ timeout: 30_000 });
    await trained();
    expect(await slow.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
    const again = Date.now() - started;

    test.info().annotations.push({
      type: "load time",
      description: `first visit ${first} ms, once installed ${again} ms`,
    });
    console.log(
      `load time on an imitated slow phone: first visit ${first} ms, once installed ${again} ms`,
    );
    expect(first).toBeLessThan(12_000);
    expect(again).toBeLessThan(6_000);
  } finally {
    await phone.close();
  }
});
