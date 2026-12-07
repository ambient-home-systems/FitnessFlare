import { expect, test } from "./fixtures";
import { acceptInvitation, blocking, invite, newAddress, uuidv7 } from "./helpers";

// A full day (T1.22), at a phone's size, in Chromium and WebKit: a new member
// types a goal, logs breakfast, lunch (a saved meal), dinner and a snack from
// Add food, adds water twice from Today, and Today adds it all up against the
// goal. The foods and the meal are made through the API, as the library would
// already hold them; everything the member does is done through the app.
//
// Per serving: oats 380 kcal a 100 g, one 40 g bowl = 152; the meal is 100 g
// of chicken (165) and 100 g of salad (20) = 185; rice 130 a 100 g, one 150 g
// cup = 195; an apple 50 a 100 g, one 200 g apple = 100. The day: 632 kcal,
// 1,368 left of 2,000.

type FoodSeed = {
  name: string;
  kcal: number;
  portion?: { name: string; plural: string; size: number };
};

test("a member logs a full day of food and water against their goal", async ({
  page,
  baseURL,
  browserName,
  clientAddress,
}) => {
  const morgan = {
    name: "Morgan",
    email: newAddress("morgan", browserName),
    password: "a long password for morgan",
  };
  await acceptInvitation(page, await invite(baseURL ?? "", morgan.email, clientAddress), morgan);

  const post = async (path: string, data: unknown) => {
    const response = await page.request.fetch(`/api/v1/profiles/me${path}`, {
      method: "POST",
      data,
      headers: { Origin: baseURL ?? "" },
    });
    expect(response.status(), await response.text()).toBe(201);
  };
  const food = async ({ name, kcal, portion }: FoodSeed) => {
    const id = uuidv7();
    await post("/foods", {
      id,
      name,
      brand: null,
      barcode: null,
      basis: { amount: 100, unit: "g" },
      nutrients: { energy: kcal },
      portions: portion ? [{ id: uuidv7(), ...portion, isDefault: true }] : [],
      note: null,
      visibility: "private",
      source: "custom",
      sourceId: null,
    });
    return id;
  };
  await food({
    name: "Porridge oats",
    kcal: 380,
    portion: { name: "bowl", plural: "bowls", size: 40 },
  });
  const chicken = await food({ name: "Chicken breast", kcal: 165 });
  const salad = await food({ name: "Mixed salad", kcal: 20 });
  await food({
    name: "Boiled rice",
    kcal: 130,
    portion: { name: "cup", plural: "cups", size: 150 },
  });
  await food({ name: "Apple", kcal: 50, portion: { name: "apple", plural: "apples", size: 200 } });
  const grams = { kind: "unit", unit: "g" };
  await post("/meals", {
    id: uuidv7(),
    name: "Chicken salad",
    note: null,
    visibility: "private",
    items: [
      { id: uuidv7(), kind: "food", foodId: chicken, quantity: 100, measure: grams },
      { id: uuidv7(), kind: "food", foodId: salad, quantity: 100, measure: grams },
    ],
  });

  // The goal, typed in the goal editor.
  await page.goto("/goals/edit");
  await page.getByText("A number I type", { exact: true }).click();
  await page.getByLabel("Energy (kcal)").fill("2000");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Goals" })).toBeVisible();

  const today = page.getByRole("heading", { level: 1, name: "Today" });
  const meal = (name: string) =>
    page.getByRole("heading", { level: 2, name: new RegExp(`^${name}`) });
  const logFood = async (to: string, search: string, name: string) => {
    await page.getByRole("link", { name: `Add food to ${to}` }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Add food" })).toBeVisible();
    await page.getByRole("searchbox", { name: "Search foods" }).fill(search);
    await page.getByRole("button", { name: new RegExp(name) }).click();
    await expect(page.getByLabel("Amount")).toHaveValue("1");
    await page.getByRole("button", { name: "Log", exact: true }).click();
    await expect(today).toBeVisible();
  };

  await page.goto("/today");
  await expect(today).toBeVisible();

  // Breakfast: one bowl of oats, found by name.
  await logFood("Breakfast", "porr", "Porridge oats");
  await expect(meal("Breakfast")).toHaveAccessibleName(/152 kcal/);

  // Lunch: the saved meal, from Meals, logged from its own page.
  await page.getByRole("link", { name: "Add food to Lunch" }).click();
  await page.getByText("Meals", { exact: true }).click();
  await page.getByRole("link", { name: /Chicken salad/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Chicken salad" })).toBeVisible();
  await page.getByRole("button", { name: "Log", exact: true }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("combobox", { name: "Meal" }).selectOption({ label: "Lunch" });
  expect(await blocking(page), "the meal's log sheet").toEqual([]);
  await sheet.getByRole("button", { name: "Log", exact: true }).click();
  await expect(today).toBeVisible();
  await expect(meal("Lunch")).toHaveAccessibleName(/185 kcal/);

  // Dinner and a snack.
  await logFood("Dinner", "rice", "Boiled rice");
  await expect(meal("Dinner")).toHaveAccessibleName(/195 kcal/);
  await logFood("Snack", "appl", "Apple");
  await expect(meal("Snack")).toHaveAccessibleName(/100 kcal/);

  // Water, twice from the card.
  const water = page.getByRole("button", { name: "Add 8 fl oz of water" });
  await water.click();
  await expect(page.getByText("8 fl oz", { exact: true }).first()).toBeVisible();
  await water.click();
  await expect(page.getByText("16 fl oz", { exact: true }).first()).toBeVisible();

  // The day against the goal: 632 eaten, 1,368 left.
  await page.reload();
  await expect(today).toBeVisible();
  await expect(page.getByText("632", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("1,368", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("16 fl oz", { exact: true }).first()).toBeVisible();
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await page.reload();
    await expect(page.getByText("1,368", { exact: true }).first()).toBeVisible();
    expect(await blocking(page), `a full day, ${colorScheme}`).toEqual([]);
  }
});
