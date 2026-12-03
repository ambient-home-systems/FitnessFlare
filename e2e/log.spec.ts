import { expect, test } from "./fixtures";
import { acceptInvitation, blocking, invite, newAddress, uuidv7 } from "./helpers";

// Add food on real data (T1.16): from a meal card's "+", a food is found by
// name and logged in a few taps, Today shows it, and Recent then offers it
// at the amount last logged. Online providers are not asked here: the run
// has no business reaching them, and the page tests cover their answers.

test("a member finds a food, logs it from Add food, and finds it again in Recent", async ({
  page,
  baseURL,
  browserName,
  clientAddress,
}) => {
  const robin = {
    name: "Robin",
    email: newAddress("robin", browserName),
    password: "a long password for robin",
  };
  const link = await invite(baseURL ?? "", robin.email, clientAddress);
  await acceptInvitation(page, link, robin);

  const made = await page.request.fetch("/api/v1/profiles/me/foods", {
    method: "POST",
    headers: { Origin: baseURL ?? "" },
    data: {
      id: uuidv7(),
      name: "Porridge oats",
      brand: null,
      barcode: null,
      basis: { amount: 100, unit: "g" },
      nutrients: { energy: 380, protein: 13, carbs: 60, fat: 7 },
      portions: [{ id: uuidv7(), name: "bowl", plural: "bowls", size: 40, isDefault: true }],
      note: null,
      visibility: "private",
      source: "custom",
      sourceId: null,
    },
  });
  expect(made.status()).toBe(201);

  await page.goto("/today");
  await page.getByRole("link", { name: "Add food to Breakfast" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Add food" })).toBeVisible();
  await expect(page.getByText("Foods you log will show here.")).toBeVisible();

  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    // Reloaded, so the theme is set before the first paint and no colour is caught mid-transition.
    await page.reload();
    await expect(page.getByText("Foods you log will show here.")).toBeVisible();
    expect(await blocking(page), `Add food, ${colorScheme}`).toEqual([]);
  }

  // Three taps after typing: the result, then Log.
  await page.getByRole("searchbox", { name: "Search foods" }).fill("porr");
  await page.getByRole("button", { name: /Porridge oats/ }).click();
  const amount = page.getByLabel("Amount");
  // The default portion: one bowl.
  await expect(amount).toHaveValue("1");
  await amount.fill("2");
  expect(await blocking(page), "the log sheet").toEqual([]);
  await page.getByRole("button", { name: "Log", exact: true }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  const entry = page.getByRole("button", { name: /Porridge oats/ });
  await expect(entry).toBeVisible();
  // Two bowls of 40 g at 380 per 100 g: 304.
  await expect(page.getByText("304").first()).toBeVisible();

  // Recent now offers it, at the amount last logged.
  await page.getByRole("link", { name: "Add food to Lunch" }).click();
  await page.getByRole("button", { name: /Porridge oats/ }).click();
  await expect(page.getByLabel("Amount")).toHaveValue("2");
});
