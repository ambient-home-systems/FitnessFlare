import { expect, test } from "./fixtures";
import {
  acceptInvitation,
  blocking,
  expectToday,
  invite,
  newAddress,
  signedInApi,
  uuidv7,
} from "./helpers";

// Check-in on real data (T2.18): a weight, a waist and a blood pressure are
// logged from Today; an estimate fills body fat; a custom category is made
// and logged; last week's weight is corrected from its history. Axe runs on
// each new screen. The phone's check is the owner's.

/** A day as the phone names it, so many days before today. */
function dayBefore(days: number): string {
  const at = new Date();
  at.setDate(at.getDate() - days);
  return at.toLocaleDateString("en-CA");
}

test("a member checks in from Today and corrects an earlier weight", async ({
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
  // The profile the estimate reads: an adult with a height.
  const api = await signedInApi(baseURL ?? "", kit, clientAddress);
  const me = (await (await api.get("/api/v1/me")).json()) as { member: { id: string } };
  const made = await api.put(`/api/v1/profiles/${me.member.id}/profile`, {
    data: {
      id: uuidv7(),
      effectiveFrom: dayBefore(0),
      birthDate: "1985-03-14",
      sex: "male",
      heightCm: 180,
      goalWeightKg: null,
    },
  });
  expect(made.status(), await made.text()).toBeLessThan(300);

  const card = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { level: 2, name: "Check-in" }) });
  const save = () => page.getByRole("button", { name: "Save", exact: true }).click();

  // A weight from Today: a new member's card has Weight alone.
  await page.goto("/today");
  await expectToday(page);
  await page.getByRole("button", { name: /Add weight/ }).click();
  await page.getByLabel("Weight (lb)").fill("180");
  await save();
  await expect(card.getByText("180 lb")).toBeVisible();
  expect(await blocking(page), "Today with Check-in").toEqual([]);

  // What to show: Measurements turns on Waist and Body fat; Vitals, resting heart rate and blood pressure.
  await page.goto("/more/check-in");
  await expect(page.getByRole("heading", { level: 1, name: "What to show" })).toBeVisible();
  expect(await blocking(page), "What to show").toEqual([]);
  // A switch's input is drawn by its label, which takes the tap.
  await page
    .locator("label")
    .filter({ hasText: /^Measurements/ })
    .click();
  await page
    .locator("label")
    .filter({ hasText: /^Vitals/ })
    .click();
  await expect(page.getByRole("switch", { name: "Measurements" })).toBeChecked();
  await save();
  await expect(page.getByRole("button", { name: "Saved", exact: true })).toBeVisible();

  // A waist, and body fat from the estimate by body mass index.
  await page.goto("/today");
  await page.getByRole("button", { name: /Add measurements/ }).click();
  await page.getByLabel("Waist (in)").fill("34");
  await page.getByRole("button", { name: "Estimate", exact: true }).click();
  await page.getByText(/From body mass index/).click();
  expect(await blocking(page), "The estimate").toEqual([]);
  await page.getByRole("button", { name: "Use as today's body fat" }).click();
  await expect(page.getByText("Estimated", { exact: true })).toBeVisible();
  await page.getByLabel("Waist (in)").fill("34");
  await save();
  await expect(card.getByText("Waist, body fat")).toBeVisible();

  // A blood pressure, at the phone's time now.
  await page.getByRole("button", { name: /Add vitals/ }).click();
  await page.getByRole("button", { name: "Add reading, blood pressure" }).click();
  await page.getByLabel("Systolic (top)").fill("118");
  await page.getByLabel("Diastolic (bottom)").fill("76");
  await save();
  await expect(page.getByText("118/76 mmHg")).toBeVisible();
  expect(await blocking(page), "The vitals sheet").toEqual([]);
  await page.keyboard.press("Escape");
  await expect(card.getByText(/118\/76 at/)).toBeVisible();

  // A category of the member's own, made and logged.
  await page.goto("/more/check-in/categories");
  await expect(
    page.getByRole("heading", { level: 1, name: "Measurement categories" }),
  ).toBeVisible();
  expect(await blocking(page), "Measurement categories").toEqual([]);
  await page.getByRole("button", { name: "New category" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Grip");
  await page.getByLabel("Unit", { exact: true }).fill("kg");
  await page.getByRole("button", { name: "Add category" }).click();
  await expect(page.getByText("Grip", { exact: true })).toBeVisible();
  await page.goto("/today");
  await card.getByRole("button", { name: /^Measurements/ }).click();
  await page.getByLabel("Grip (kg)").fill("42");
  await save();
  await expect(card.getByText(/Waist, body fat and 1 more|Waist, body fat, grip/)).toBeVisible();

  // Last week's weight: added from the history, then corrected.
  const lastWeek = dayBefore(7);
  await page.goto("/check-in/weight");
  await expect(page.getByRole("heading", { level: 1, name: "Weight" })).toBeVisible();
  expect(await blocking(page), "The weight history").toEqual([]);
  await page.getByLabel("Choose the day").fill(lastWeek);
  await page.getByLabel("Weight (lb)").fill("182");
  await save();
  const row = page.getByRole("button", { name: /182 lb/ });
  await expect(row).toBeVisible();
  await row.click();
  await expect(
    page.getByText(/Changing this day's weight changes the energy target/),
  ).toBeVisible();
  await page.getByLabel("Weight (lb)").fill("181");
  await save();
  await expect(page.getByRole("button", { name: /181 lb/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /182 lb/ })).toHaveCount(0);
});
