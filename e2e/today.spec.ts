import { expect, test } from "./fixtures";
import { acceptInvitation, blocking, invite, newAddress, uuidv7 } from "./helpers";

// Today on real data (T1.15): a new member's day with a food logged and a
// goal typed, water added from the card, an entry deleted and put back with
// Undo, and an automated accessibility check of the day in both themes.
// Foods are logged through the API here; Add food arrives with T1.16.

test("a member's Today shows their day, adds water, and puts a deleted entry back with Undo", async ({
  page,
  baseURL,
  browserName,
  clientAddress,
}) => {
  const casey = {
    name: "Casey",
    email: newAddress("casey", browserName),
    password: "a long password for casey",
  };
  const link = await invite(baseURL ?? "", casey.email, clientAddress);
  await acceptInvitation(page, link, casey);

  // The phone's own today, as the app reads it.
  const today = await page.evaluate(() => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  });
  const write = (method: "POST" | "PUT", path: string, data: unknown) =>
    page.request.fetch(`/api/v1/profiles/me${path}`, {
      method,
      data,
      headers: { Origin: baseURL ?? "" },
    });

  const types = (await (await page.request.get("/api/v1/profiles/me/meal-types")).json()) as {
    mealTypes: { id: string; systemKey: string | null }[];
  };
  const breakfast = types.mealTypes.find((type) => type.systemKey === "breakfast")?.id;
  const foodId = uuidv7();
  expect(
    (
      await write("POST", "/foods", {
        id: foodId,
        name: "Porridge oats",
        brand: null,
        barcode: null,
        basis: { amount: 100, unit: "g" },
        nutrients: { energy: 380, protein: 13, carbs: 60, fat: 7 },
        portions: [],
        note: null,
        visibility: "private",
        source: "custom",
        sourceId: null,
      })
    ).status(),
  ).toBe(201);
  expect(
    (
      await write("POST", "/diary-entries", {
        id: uuidv7(),
        localDate: today,
        mealTypeId: breakfast,
        foodId,
        quantity: 60,
        measure: { kind: "unit", unit: "g" },
      })
    ).status(),
  ).toBe(201);
  expect(
    (
      await write("PUT", "/goal", {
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
      })
    ).status(),
  ).toBe(201);

  await page.goto("/today");
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  const oats = page.getByRole("button", { name: /Porridge oats/ });
  await expect(oats).toBeVisible();
  // 2,000 kcal typed, 228 eaten (60 g at 380 per 100 g): 1,772 left.
  await expect(page.getByText("1,772").first()).toBeVisible();

  // Water from the card's built-in button: 8 fl oz for a new member.
  await page.getByRole("button", { name: /^Add 8 fl oz of water/ }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "8 fl oz of water added." }),
  ).toBeVisible();

  // Delete the entry from its sheet, then put it back.
  await oats.click();
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Porridge oats deleted." }),
  ).toBeVisible();
  await expect(oats).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(oats).toBeVisible();
  await page.reload();
  await expect(oats).toBeVisible();
  await expect(page.getByText("1,772").first()).toBeVisible();

  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await page.reload();
    await expect(oats).toBeVisible();
    expect(await blocking(page), `Today, ${colorScheme}`).toEqual([]);
  }

  // Yesterday has nothing logged, and the stepper leads there and back.
  await page.getByRole("link", { name: "Previous day" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Yesterday" })).toBeVisible();
  await expect(oats).toHaveCount(0);
  await page.getByRole("link", { name: "Go back to today" }).click();
  await expect(oats).toBeVisible();
});
