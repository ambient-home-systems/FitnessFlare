import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { acceptInvitation, blocking, expectToday, invite, newAddress } from "./helpers";

// Goals on real data (T1.19): the first-run profile after signing up gives a
// target, and Today's is the same; a changed calculation setting changes the
// breakdown before it is saved, and Today's breakdown is then the same; a
// preset applies from today; and the weekly plan changes Tuesday's goal.
// Axe runs on each screen.

/** The figure on the breakdown's last line: the day's Calculated target. */
async function targetLine(scope: ReturnType<Page["locator"]> | Page) {
  const line = scope.getByRole("listitem").filter({ hasText: "Today's target" }).last();
  await expect(line).toBeVisible();
  return ((await line.textContent()) ?? "").match(/[\d,]+ kcal/)?.[0];
}

/** Today's breakdown, opened from its Goal row. */
async function todaysTarget(page: Page) {
  await page.getByRole("button", { name: /^Goal/ }).click();
  const sheet = page.getByRole("dialog", { name: "How today's target is worked out" });
  const kcal = await targetLine(sheet);
  await sheet.getByRole("button", { name: "Close" }).first().click();
  return kcal;
}

/** The next Tuesday after today, as the phone counts days, and today if it is one. */
function nextTuesday(): string {
  const day = new Date();
  day.setDate(day.getDate() + ((2 - day.getDay() + 7) % 7));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
}

test("a member's profile, settings, presets and weekly plan set the target Today shows", async ({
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
  await acceptInvitation(
    page,
    await invite(baseURL ?? "", lee.email, clientAddress),
    lee,
    "add passkey",
  );
  await page.getByRole("button", { name: "Not now" }).click();

  // The first-run profile, offered once after the passkey prompt.
  await expect(page).toHaveURL(/\/welcome\/profile$/);
  await expect(page.getByRole("heading", { level: 1, name: "About you" })).toBeVisible();
  expect(await blocking(page), "the first-run profile").toEqual([]);
  await page.getByLabel("Birth date").fill("1990-05-01");
  await page.getByText("Female", { exact: true }).click();
  await page.getByLabel("Feet").fill("5");
  await page.getByLabel("Inches").fill("6");
  await page.getByLabel(/^Weight/).fill("154");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const result = page.getByText(/kcal a day$/);
  await expect(result).toBeVisible();
  const first = (await result.textContent())?.replace(" a day", "");
  await page.getByRole("button", { name: "How this is worked out" }).click();
  expect(await targetLine(page.getByRole("dialog"))).toBe(first);
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).first().click();
  await page.getByRole("link", { name: "Go to Today" }).click();
  await expectToday(page);
  expect(await todaysTarget(page)).toBe(first);

  // A changed setting changes the breakdown at once; saved, Today's is the same.
  await page.goto("/goals/calculation");
  await expect(page.getByRole("heading", { level: 1, name: "Calculation settings" })).toBeVisible();
  expect(await targetLine(page)).toBe(first);
  await page.getByText("Very active", { exact: true }).click();
  const tried = await targetLine(page);
  expect(tried).not.toBe(first);
  expect(await blocking(page), "calculation settings").toEqual([]);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Goals" })).toBeVisible();
  expect(await blocking(page), "Goals").toEqual([]);
  await page.goto("/today");
  await expectToday(page);
  // Today draws the phone's saved copy of the day first, and the day asked
  // again once it is read: wait for the goal it brings before opening it.
  await expect(page.getByRole("button", { name: new RegExp(`^Goal ${tried}`) })).toBeVisible();
  expect(await todaysTarget(page)).toBe(tried);

  // A preset, typed at 2,600 kcal.
  await page.goto("/goals");
  await page.getByRole("link", { name: "New preset" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Preset" })).toBeVisible();
  await page.getByLabel("Name", { exact: true }).fill("Training day");
  await page.getByText("A number I type", { exact: true }).click();
  await page.getByLabel("Energy (kcal)").fill("2600");
  expect(await blocking(page), "the goal editor").toEqual([]);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Goals" })).toBeVisible();
  await expect(page.getByText("Training day")).toBeVisible();

  // The weekly plan gives Tuesday the preset; Tuesday's goal is the preset's.
  await page.goto("/goals/plan");
  await expect(page.getByRole("heading", { level: 1, name: "Weekly plan" })).toBeVisible();
  // The switch's input is drawn by its label, which takes the tap.
  await page.locator("label").filter({ hasText: "Weekly plan" }).click();
  await expect(page.getByRole("switch", { name: "Weekly plan" })).toBeChecked();
  await page.getByLabel("Tuesday").selectOption({ label: "Training day" });
  expect(await blocking(page), "the weekly plan").toEqual([]);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Goals" })).toBeVisible();
  const tuesday = nextTuesday();
  await page.goto(`/today?date=${tuesday}`);
  await page.getByRole("button", { name: /^Goal/ }).click();
  const sheet = page.getByRole("dialog", { name: "How today's target is worked out" });
  await expect(sheet.getByText("From your weekly plan: Training day.")).toBeVisible();
  await expect(sheet.getByText("2,600 kcal").first()).toBeVisible();
  await sheet.getByRole("button", { name: "Close" }).first().click();

  // A preset applies from today: today's goal becomes its 2,600.
  await page.goto("/goals");
  // Saved before moving on, so leaving the page cannot cut the request short.
  const used = page.waitForResponse(
    (response) =>
      response.request().method() === "PUT" && new URL(response.url()).pathname.endsWith("/goal"),
  );
  await page.getByRole("button", { name: "Use from today" }).click();
  expect((await used).ok()).toBe(true);
  await page.goto("/today");
  await expectToday(page);
  await page.getByRole("button", { name: /^Goal/ }).click();
  // Typed, or from the plan if today is a Tuesday: either way the preset's 2,600.
  await expect(
    page
      .getByRole("dialog", { name: "How today's target is worked out" })
      .getByText("2,600 kcal")
      .first(),
  ).toBeVisible();
});
