import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  acceptInvitation,
  blocking,
  invite,
  newAddress,
  OWNER,
  signInWithPassword,
  uuidv7,
} from "./helpers";

// Every screen of the app, checked by axe in both themes (T1.22), with data
// on it: a member with a food, a meal, an entry, a goal, a preset, a water
// container, and every thing of Check-in on Today with something in each
// history (T2.22). Today's sheets, Check-in's sheets and the log sheet are
// opened too, and the owner's household and food-provider screens are
// checked as the owner. The sign-in screens are checked in
// accessibility.spec.ts; each step of an import and the export's states in
// import.spec.ts and export.spec.ts. It catches what a machine can; it does
// not replace using the app with VoiceOver.

/** Waits until a screen has drawn its data and its colours have settled, then asks axe. */
async function check(page: Page, what: string): Promise<void> {
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  await expect(page.locator(".animate-pulse")).toHaveCount(0);
  await page.waitForFunction(() => document.getAnimations().length === 0);
  expect(await blocking(page), what).toEqual([]);
}

for (const colorScheme of ["light", "dark"] as const) {
  test(`every screen has no serious findings, ${colorScheme}`, async ({
    page,
    browser,
    baseURL,
    browserName,
    clientAddress,
  }) => {
    test.setTimeout(240_000);
    await page.emulateMedia({ colorScheme });
    const quinn = {
      name: "Quinn",
      email: newAddress(`quinn-${colorScheme}`, browserName),
      password: "a long password for quinn",
    };
    await acceptInvitation(page, await invite(baseURL ?? "", quinn.email, clientAddress), quinn);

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
      mealTypes: { id: string; systemKey: string | null }[];
    };
    const breakfast = types.mealTypes.find((type) => type.systemKey === "breakfast")?.id;
    const foodId = uuidv7();
    await send("POST", "/foods", {
      id: foodId,
      name: "Screen check oats",
      brand: "Mill Lane",
      barcode: null,
      basis: { amount: 100, unit: "g" },
      nutrients: { energy: 380, protein: 13, carbs: 60, fat: 7, fiber: 10 },
      portions: [{ id: uuidv7(), name: "bowl", plural: "bowls", size: 40, isDefault: true }],
      note: "Rolled, not instant.",
      // Private, so the other specs, which share the database, never find it.
      visibility: "private",
      source: "custom",
      sourceId: null,
    });
    const mealId = uuidv7();
    await send("POST", "/meals", {
      id: mealId,
      name: "Oats with milk",
      note: null,
      visibility: "private",
      items: [
        {
          id: uuidv7(),
          kind: "food",
          foodId,
          quantity: 60,
          measure: { kind: "unit", unit: "g" },
        },
      ],
    });
    await send("POST", "/diary-entries", {
      id: uuidv7(),
      localDate: today,
      mealTypeId: breakfast,
      foodId,
      quantity: 40,
      measure: { kind: "unit", unit: "g" },
    });
    // A profile and a weight, so the target has a calculation to show.
    await send("PUT", "/profile", {
      id: uuidv7(),
      effectiveFrom: today,
      birthDate: "1990-05-01",
      sex: "female",
      heightCm: 168,
      goalWeightKg: null,
    });
    await send("POST", "/weight-entries", { id: uuidv7(), localDate: today, weightKg: 70 });
    const values = {
      energy: { kind: "typed", kcal: 2000 },
      macroMode: "percent",
      macros: { protein: 20, carbs: 50, fat: 30 },
      others: [],
      waterMl: 2000,
    };
    await send("PUT", "/goal", { id: uuidv7(), effectiveFrom: today, presetId: null, values });
    const presetId = uuidv7();
    await send("PUT", `/goal-presets/${presetId}`, {
      versionId: uuidv7(),
      effectiveFrom: today,
      name: "Training day",
      values: { ...values, energy: { kind: "typed", kcal: 2600 } },
    });
    await send("POST", "/water-containers", {
      id: uuidv7(),
      name: "Bottle",
      volumeMl: 500,
      hydrationFactor: 1,
      sort: 0,
    });

    // Check-in (T2.22): every thing on Today, and something in each history,
    // so the histories, a fast and a night are checked with rows on them.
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
    await send("POST", "/measurements", {
      id: uuidv7(),
      localDate: today,
      kind: "waist",
      value: 80,
    });
    await send("POST", "/measurements", {
      id: uuidv7(),
      localDate: today,
      localTime: "00:00",
      kind: "bloodPressure",
      value: 118,
      value2: 76,
    });
    const fastId = uuidv7();
    await send("POST", "/fasts", {
      id: fastId,
      localDate: today,
      // Short, so it starts on the phone's today at any hour.
      startedAt: hoursAgo(2),
      endedAt: hoursAgo(1),
      targetHours: 16,
    });
    await send("POST", "/mood-entries", {
      id: uuidv7(),
      localDate: today,
      localTime: "00:00",
      mood: 4,
      energy: 3,
      tags: ["Family"],
    });
    await send("POST", "/mindful-sessions", {
      id: uuidv7(),
      localDate: today,
      localTime: "00:00",
      minutes: 10,
      kind: "meditation",
    });
    const nightId = uuidv7();
    await send("POST", "/sleep-sessions", {
      id: nightId,
      localDate: today,
      startedAt: hoursAgo(9),
      endedAt: hoursAgo(1),
      asleepMinutes: 450,
      awakeMinutes: 20,
    });

    // Training (T3.13): an exercise of Quinn's own, a routine of it, and a plan with it on every day.
    const exerciseId = uuidv7();
    await send("POST", "/exercises", {
      id: exerciseId,
      name: "Step-up",
      visibility: "household",
      category: "strength",
      equipment: "dumbbell",
      records: "weight_reps",
      primaryMuscles: ["quadriceps"],
      secondaryMuscles: ["glutes"],
      instructions: "Step onto the box and down again.",
    });
    const routineId = uuidv7();
    await send("POST", "/routines", {
      id: routineId,
      name: "Legs",
      note: null,
      items: [
        {
          id: uuidv7(),
          exerciseRef: `own:${exerciseId}`,
          name: "Step-up",
          records: "weight_reps",
          superset: null,
          note: null,
          rule: { kind: "add_when_done" },
          sets: [
            { id: uuidv7(), kind: "work", weightKg: 10, reps: 8, durationS: null, distanceM: null },
          ],
        },
      ],
      timer: null,
    });
    const everyDay = Object.fromEntries(
      ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"].map((d) => [
        d,
        routineId,
      ]),
    );
    await send("POST", "/training-plans", {
      id: uuidv7(),
      name: "Every day",
      weeks: [everyDay],
      startsOn: today,
      endsOn: null,
    });
    // A fitness test result, for the list and a test with results (T3.25).
    await send("POST", "/fitness-tests", {
      id: uuidv7(),
      kind: "push_ups",
      localDate: today,
      value: 24,
      exerciseRef: null,
      note: null,
    });
    // A run program begun at week 3, for the list, the program and a session (T3.25).
    await send("POST", "/program-enrolments", {
      id: uuidv7(),
      program: "first_5k",
      startsOn: today,
      weekdays: ["monday", "wednesday", "friday"],
      firstWeek: 3,
      replaces: null,
    });
    // A finished workout from the routine, for History and a workout read (T3.14).
    const workoutId = uuidv7();
    const workoutExerciseId = uuidv7();
    const startedAt = new Date(Date.now() - 2 * 3600_000).toISOString();
    const endedAt = new Date(Date.now() - 3600_000).toISOString();
    await send("PUT", `/workouts/${workoutId}`, {
      workout: {
        id: workoutId,
        rev: 1,
        deletedAt: null,
        localDate: today,
        startedAt,
        endedAt,
        name: "Legs",
        kind: "strength",
        routineId,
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
          name: "Step-up",
          records: "weight_reps",
          superset: null,
          note: null,
        },
      ],
      sets: [
        {
          id: uuidv7(),
          rev: 1,
          deletedAt: null,
          workoutExerciseId,
          sort: 0,
          kind: "work",
          weightKg: 10,
          reps: 8,
          durationS: null,
          distanceM: null,
          effort: null,
          doneAt: endedAt,
        },
      ],
    });

    // Activities and shoes (T3.24): a pair, and a typed run in them two days ago, so
    // History, Today's card, an activity, its editor and the shoes have rows (T3.29).
    const shoeId = uuidv7();
    await send("POST", "/shoes", {
      id: shoeId,
      name: "Road shoes",
      startedOn: today,
      retiredOn: null,
      startDistanceM: 0,
      targetDistanceM: 800_000,
      usual: "run",
    });
    const activityId = uuidv7();
    await send("POST", "/activities", {
      id: activityId,
      sport: "run",
      localDate: today,
      startedAt: new Date(Date.now() - 3 * 3600_000).toISOString(),
      movingS: 1800,
      distanceM: 5000,
      name: "Screen check run",
      avgHr: 150,
      ascentM: 30,
      energyKcal: null,
      shoeId,
      note: null,
    });

    const visit = async (path: string) => {
      await page.goto(path);
      // The start sheet opens once the routines are read: wait for it before reading the page.
      if (path.startsWith("/training/start")) {
        await expect(page.getByRole("dialog")).toBeVisible();
        // Its answers may still arrive and redraw it, easing a button's colours: let them land
        // and a frame pass, so check() waits for any easing to end before axe reads it.
        await page.waitForLoadState("networkidle");
        await page.evaluate(
          () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
        );
      }
      await check(page, `${path}, ${colorScheme}`);
    };
    for (const path of [
      "/today",
      "/today/nutrients",
      "/log",
      "/log/scan",
      "/foods",
      "/foods/new",
      `/foods/${foodId}`,
      `/foods/${foodId}/edit`,
      `/foods/${foodId}/copy`,
      "/meals/new",
      `/meals/${mealId}`,
      `/meals/${mealId}/edit`,
      `/meals/${mealId}/copy`,
      "/goals",
      "/goals/edit",
      `/goals/edit?date=${today}`,
      "/goals/presets/new",
      `/goals/presets/${presetId}`,
      "/goals/plan",
      "/goals/calculation",
      "/welcome/profile",
      "/more",
      "/more/profile",
      "/more/units",
      "/more/meal-types",
      "/more/nutrients",
      "/more/containers",
      "/training",
      "/training/exercises",
      `/training/exercises/own:${exerciseId}`,
      `/training/exercises/own:${exerciseId}/edit`,
      "/training/exercises/new",
      "/training/routines",
      `/training/routines/${routineId}`,
      `/training/routines/${routineId}/edit`,
      "/training/routines/new",
      "/training/plan",
      "/training/plan/edit",
      "/training/settings",
      "/training/settings?view=plates",
      "/training/history",
      "/training/activities/new",
      `/training/activities/${activityId}`,
      `/training/activities/${activityId}/edit`,
      "/training/settings/zones",
      "/training/shoes",
      "/training/shoes/new",
      `/training/shoes/${shoeId}`,
      `/training/shoes/${shoeId}/edit`,
      `/training/workout/${workoutId}?from=history`,
      "/training/waiting",
      "/training/start?from=training",
      "/training/timers",
      "/training/timers?kind=steps",
      "/training/timers?kind=for_time",
      "/training/timers?kind=intervals",
      "/training/timers?kind=every_minute",
      "/training/timers?kind=as_many_rounds",
      // Fitness tests (T3.25): the list, a test with a result and one with none.
      "/training/tests",
      "/training/tests/push_ups",
      "/training/tests/twelve_minute_run",
      // Run programs (T3.25): the list, one in progress, one read, a session and one passed over.
      "/training/programs",
      "/training/programs/first_5k",
      "/training/programs/walking_start",
      "/training/programs/first_5k/session/3-1",
      "/training/programs/first_5k/session/1-1",
      "/more/credits",
      "/more/food-and-training",
      "/more/map",
      "/more/passkeys",
      "/more/authenticator",
      "/more/password-resets",
      // Check-in's screens of their own and its settings (T2.18, T2.19), each empty.
      "/check-in/weight",
      "/check-in/measurements/waist",
      "/check-in/measurements/bodyFat",
      "/check-in/vitals/bloodPressure",
      "/check-in/vitals/restingHeartRate",
      "/check-in/fasting",
      `/check-in/fasting?fast=${fastId}`,
      "/check-in/mood",
      "/check-in/mindfulness",
      "/check-in/mindfulness/timer",
      "/check-in/sleep",
      `/check-in/sleep?night=${nightId}`,
      "/check-in/photos",
      `/check-in/photos?day=${today}`,
      "/check-in/photos/compare",
      "/more/check-in",
      "/more/check-in?view=fasting",
      "/more/check-in/categories",
      "/more/check-in/mood-tags",
      // Trends and two of its tables (T2.20), on the day logged above.
      "/trends",
      "/trends?range=7&compare=1",
      "/trends/energy",
      "/trends/nutrients",
      "/trends/water",
      "/trends/weight",
      "/trends/measurements",
      "/trends/sleep",
      "/trends/mood",
      "/trends/fasting",
      "/trends/mindfulness",
      // Training's tables (T3.25).
      "/trends/training-days",
      "/trends/strength",
      "/trends/distance",
      "/trends/zones",
      // Importing and the export (T2.21), before either is used.
      "/more/import",
      "/more/import/new",
      "/more/export",
    ]) {
      await visit(path);
    }

    // Today's sheets: an entry, the day's water, the goal's breakdown. On the
    // day the entry was logged, not the phone's today: the visits above take
    // minutes, and a run that crosses midnight would open an empty day.
    await visit(`/today?date=${today}`);
    for (const [button, what] of [
      [/^Screen check oats/, "an entry's sheet"],
      [/Show the day's water/, "the day's water"],
      [/^Goal/, "the goal's breakdown"],
    ] as const) {
      await page.getByRole("button", { name: button }).first().click();
      await expect(page.getByRole("dialog"), what).toBeVisible();
      await page.waitForFunction(() => document.getAnimations().length === 0);
      expect(await blocking(page), `${what}, ${colorScheme}`).toEqual([]);
      await page.getByRole("dialog").getByRole("button", { name: "Close" }).first().click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
    }

    // Check-in's sheets over Today, one for each thing but photos, which is a page.
    const card = page
      .locator("section")
      .filter({ has: page.getByRole("heading", { level: 2, name: "Check-in" }) });
    for (const thing of [
      /weight/i,
      /measurements/i,
      /vitals/i,
      /fast/i,
      /mood/i,
      /mindful/i,
      /sleep/i,
    ]) {
      await card.getByRole("button", { name: thing }).first().click();
      await expect(page.getByRole("dialog"), `${thing}'s sheet`).toBeVisible();
      await page.waitForFunction(() => document.getAnimations().length === 0);
      expect(await blocking(page), `${thing}'s sheet, ${colorScheme}`).toEqual([]);
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
    }

    // The log sheet, from Add food.
    await visit("/log");
    await page
      .getByRole("button", { name: /Screen check oats/ })
      .first()
      .click();
    await expect(page.getByLabel("Amount")).toBeVisible();
    await page.waitForFunction(() => document.getAnimations().length === 0);
    expect(await blocking(page), `the log sheet, ${colorScheme}`).toEqual([]);

    // The owner's screens.
    const owner = await browser.newContext({
      baseURL,
      extraHTTPHeaders: { "CF-Connecting-IP": clientAddress },
      colorScheme,
      viewport: page.viewportSize(),
    });
    try {
      const ownerPage = await owner.newPage();
      await signInWithPassword(ownerPage, OWNER);
      for (const path of [
        "/more/household",
        "/more/household/invite",
        "/more/providers",
        "/more/exercise-library",
        "/more/weather",
      ]) {
        await ownerPage.goto(path);
        await check(ownerPage, `${path}, ${colorScheme}`);
      }
      await ownerPage.goto("/more/household");
      await ownerPage.getByRole("link", { name: /Quinn/ }).first().click();
      await check(ownerPage, `a member, ${colorScheme}`);
    } finally {
      await owner.close();
    }
  });
}
