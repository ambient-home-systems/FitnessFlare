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
// on it: a member with a food, a meal, an entry, a goal, a preset and a water
// container. Today's sheets and the log sheet are opened too, and the owner's
// household and food-provider screens are checked as the owner. The sign-in
// screens are checked in accessibility.spec.ts. It catches what a machine
// can; it does not replace using the app with VoiceOver.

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

    const visit = async (path: string) => {
      await page.goto(path);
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
      "/more/passkeys",
      "/more/authenticator",
      "/more/password-resets",
      // Check-in's screens of their own and its settings (T2.18, T2.19), each empty.
      "/check-in/weight",
      "/check-in/fasting",
      "/check-in/mood",
      "/check-in/mindfulness",
      "/check-in/mindfulness/timer",
      "/check-in/sleep",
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
      "/trends/weight",
    ]) {
      await visit(path);
    }

    // Today's sheets: an entry, the day's water, the goal's breakdown.
    await visit("/today");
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
      for (const path of ["/more/household", "/more/household/invite", "/more/providers"]) {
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
