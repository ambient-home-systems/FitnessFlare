import { expect, test } from "./fixtures";
import { acceptInvitation, blocking, expectToday, invite, newAddress } from "./helpers";

// The Foods place on real data (T1.18): a member makes a private food with two
// portions in the editor, opens it from the library and logs it by its
// default portion; Today shows it. Editing it and going back with a change
// asks first. Axe runs on the library, the editor and the food in both themes.

test("a member makes a food with two portions, logs it, and is asked before losing a change", async ({
  page,
  baseURL,
  browserName,
  clientAddress,
}) => {
  const kit = {
    name: "Kit",
    email: newAddress("kit", browserName),
    password: "a long password for kit",
  };
  await acceptInvitation(page, await invite(baseURL ?? "", kit.email, clientAddress), kit);
  // Signing up ends on Today; going on before it does would race that navigation.
  await expectToday(page);

  await page.goto("/foods");
  // The run shares one household, so other tests' household foods may be listed here.
  await expect(page.getByRole("heading", { level: 1, name: "Foods" })).toBeVisible();
  await expect(page.getByRole("link", { name: "New food" })).toBeVisible();
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await page.reload();
    await expect(page.getByRole("link", { name: "New food" })).toBeVisible();
    expect(await blocking(page), `the library, ${colorScheme}`).toEqual([]);
  }

  await page.getByRole("link", { name: "New food" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "New food" })).toBeVisible();
  const save = page.getByRole("button", { name: "Save", exact: true });
  // Saved with nothing typed: each problem shows on its own field.
  await save.click();
  await expect(page.getByLabel("Name", { exact: true }).first()).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  expect(await blocking(page), "the food editor, with problems").toEqual([]);

  await page.getByLabel("Name", { exact: true }).first().fill("Seeded loaf");
  await page.getByLabel(/^Energy/).fill("250");
  await page.getByLabel(/^Protein/).fill("9");
  await page.getByLabel(/^Carbs/).fill("40");
  await page.getByLabel(/^Fat/).fill("5");
  await page.getByRole("button", { name: "Add a portion" }).click();
  await page.getByRole("button", { name: "Add a portion" }).click();
  await page.getByLabel("Name", { exact: true }).nth(1).fill("slice");
  await page.getByLabel("Size (g)").nth(0).fill("40");
  await page.getByLabel("Name", { exact: true }).nth(2).fill("loaf");
  await page.getByLabel("Size (g)").nth(1).fill("800");
  // The plural follows the name with its guess.
  await expect(page.getByLabel("Plural").nth(1)).toHaveValue("loaves");
  await page.getByText("Default", { exact: true }).first().click();
  // Private, so a run in another browser, in the same household, never lists it.
  await page.getByText("Private", { exact: true }).click();
  await expect(page.getByRole("switch", { name: "Private" })).toBeChecked();
  await save.click();

  await expect(page.getByRole("heading", { level: 1, name: "Seeded loaf" })).toBeVisible();
  expect(await blocking(page), "a food").toEqual([]);

  // In the library, and logged from its own screen by the default portion.
  await page.getByRole("link", { name: "Back to Foods" }).click();
  await page.getByRole("link", { name: /Seeded loaf/ }).click();
  await page.getByRole("button", { name: "Log", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Seeded loaf" });
  await expect(sheet.getByLabel("Amount")).toHaveValue("1");
  await sheet.getByRole("button", { name: "Log", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Seeded loaf/ })).toBeVisible();
  // One slice of 40 g at 250 per 100 g: 100.
  await expect(page.getByText("1 slice").first()).toBeVisible();

  // Editing, and going back with a change, asks first.
  await page.goto("/foods");
  await page.getByRole("link", { name: /Seeded loaf/ }).click();
  await page.getByRole("link", { name: "Edit" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Edit food" })).toBeVisible();
  await page.getByLabel("Name", { exact: true }).first().fill("Seeded rye loaf");
  await page.getByRole("link", { name: "Back to Foods" }).click();
  const ask = page.getByRole("dialog", { name: "Discard changes?" });
  await expect(ask).toBeVisible();
  expect(await blocking(page), "leaving with a change").toEqual([]);
  await ask.getByRole("button", { name: "Keep editing" }).click();
  await expect(page.getByLabel("Name", { exact: true }).first()).toHaveValue("Seeded rye loaf");
  await save.click();
  await expect(page.getByRole("heading", { level: 1, name: "Seeded rye loaf" })).toBeVisible();
});
