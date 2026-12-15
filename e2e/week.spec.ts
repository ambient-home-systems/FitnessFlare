import { expect, test } from "./fixtures";
import { acceptInvitation, blocking, invite, newAddress, signedInApi } from "./helpers";

// A week (T2.22), at a phone's size, in Chromium and WebKit: a new member
// checks in on each of the last seven days from Today (a weight, a mood and
// a night's sleep), imports the week before from a scale's file, and reads
// the two weeks back in Trends and its tables. Everything is done through
// the app; the server is asked only to confirm what it holds. It is the
// gate's week in miniature (phase 2 plan §10.1); the gate itself, on a
// phone over a real week, is the owner's.

/** A day as the phone names it, so many days before today. */
function dayBefore(days: number): string {
  const at = new Date();
  at.setDate(at.getDate() - days);
  return at.toLocaleDateString("en-CA");
}

/**
 * The weight checked in on a day of the week: 181.3 lb six days ago, 0.2 lb
 * less each day. None is a whole number, which the card shows without ".0".
 */
const weightOn = (days: number) => (181.3 - (6 - days) * 0.2).toFixed(1);
/** The weight in the scale's file for a day of the week before: 182.7 lb thirteen days ago, then down. */
const importedOn = (days: number) => (182.7 - (13 - days) * 0.2).toFixed(1);

const MOODS = ["3 Okay", "4 Good", "4 Good", "5 Very good", "3 Okay", "4 Good", "4 Good"];

test("a member checks in for a week, imports the week before, and reads both back in Trends", async ({
  page,
  baseURL,
  browserName,
  clientAddress,
}) => {
  test.setTimeout(180_000);
  const wren = {
    name: "Wren",
    email: newAddress("wren", browserName),
    password: "a long password for wren",
  };
  await acceptInvitation(page, await invite(baseURL ?? "", wren.email, clientAddress), wren);

  // What to show: Mood and Sleep turned on, under More.
  await page.goto("/more/check-in");
  await expect(page.getByRole("heading", { level: 1, name: "What to show" })).toBeVisible();
  for (const thing of ["Mood", "Sleep"]) {
    // A switch's input is drawn by its label, which takes the tap.
    await page
      .locator("label")
      .filter({ hasText: new RegExp(`^${thing}`) })
      .click();
    await expect(page.getByRole("switch", { name: thing })).toBeChecked();
  }
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Saved", exact: true })).toBeVisible();

  const card = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { level: 2, name: "Check-in" }) });
  const save = () => page.getByRole("button", { name: "Save", exact: true }).click();

  // Seven days, the oldest first, each from Today on its own day.
  for (let days = 6; days >= 0; days--) {
    const day = dayBefore(days);
    await page.goto(days === 0 ? "/today" : `/today?date=${day}`);
    await expect(card).toBeVisible();

    await card.getByRole("button", { name: /Add weight/ }).click();
    await page.getByLabel("Weight (lb)").fill(weightOn(days));
    await save();
    await expect(card.getByText(`${weightOn(days)} lb`)).toBeVisible();

    await card.getByRole("button", { name: /Add mood/ }).click();
    await page.getByRole("button", { name: MOODS[6 - days] ?? "4 Good", exact: true }).click();
    // A past day's mood needs its time; today's is the phone's time now.
    if (days > 0) await page.getByLabel("Time", { exact: true }).fill("08:00");
    await save();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    // A night that ended on the day: from 22:30 the evening before. Today's
    // ends at midnight, so it is never later than now.
    await card.getByRole("button", { name: /Add sleep/ }).click();
    await page.getByLabel("Bedtime").fill(`${dayBefore(days + 1)}T22:30`);
    await page.getByLabel("Wake time").fill(days === 0 ? `${day}T00:00` : `${day}T06:30`);
    await save();
    await expect(card.getByText(days === 0 ? "1 h 30 min" : "8 h", { exact: true })).toBeVisible();
  }
  expect(await blocking(page), "Today after a week of Check-in").toEqual([]);

  // The week before, from a scale's file: its headers are its own words.
  const file = [
    "Date,Weight",
    ...[13, 12, 11, 10, 9, 8, 7].map((days) => `${dayBefore(days)},${importedOn(days)}`),
  ].join("\r\n");
  await page.goto("/more/import/new");
  await page.getByLabel("Choose a file").setInputFiles({
    name: "scale-week.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(file),
  });
  const weight = page.getByRole("radio", { name: "Weight" });
  await page.locator("label").filter({ has: weight }).click();
  await page.getByRole("button", { name: "Read file" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Match the columns" })).toBeVisible({
    timeout: 20_000,
  });
  await page.getByLabel('Weight ("Weight") is in').selectOption("lb");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Review" })).toBeVisible({
    timeout: 20_000,
  });
  await page.getByRole("button", { name: "Import 7 rows" }).click();
  await expect(page.getByRole("heading", { name: "Done" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("7 rows written.")).toBeVisible();

  // The server holds fourteen weights, a mood and a night on each of the seven days.
  const api = await signedInApi(baseURL ?? "", wren, clientAddress);
  const weights = (await (
    await api.get(`/api/v1/profiles/me/trends/weight?from=${dayBefore(13)}&to=${dayBefore(0)}`)
  ).json()) as { days: { date: string; kg: number }[] };
  expect(weights.days).toHaveLength(14);

  // Trends, from the tab bar, on its first range of 30 days: the latest weight.
  await page.goto("/today");
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Trends" })
    .click();
  await expect(page.getByRole("heading", { level: 1, name: "Trends" })).toBeVisible();
  const section = (name: string) =>
    page.locator("section").filter({ has: page.getByRole("heading", { level: 2, name }) });
  await expect(section("Weight").getByText(weightOn(0), { exact: true })).toBeVisible();
  await expect(section("Mood")).toBeVisible();
  await expect(section("Sleep")).toBeVisible();
  expect(await blocking(page), "Trends after two weeks").toEqual([]);

  // Weight's table: a row for each of the fourteen days, the imported and the checked in.
  await section("Weight").getByRole("link", { name: "Show as table: Weight" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Weight" })).toBeVisible();
  const table = page.getByRole("table");
  // The heading row, a row a day, and the foot.
  await expect(table.getByRole("row")).toHaveCount(16);
  await expect(table.getByText(`${importedOn(13)} lb`).first()).toBeVisible();
  await expect(table.getByText(`${weightOn(0)} lb`).first()).toBeVisible();

  // Mood's and sleep's tables, on the week.
  for (const [name, path] of [
    ["Mood", "/trends/mood?range=7"],
    ["Sleep", "/trends/sleep?range=7"],
  ] as const) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    await expect(page.getByRole("table").getByRole("row")).toHaveCount(9);
    expect(await blocking(page), `${name}'s table`).toEqual([]);
  }
});
