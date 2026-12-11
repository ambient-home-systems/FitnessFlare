import { expect, test } from "./fixtures";
import { acceptInvitation, blocking, invite, newAddress } from "./helpers";

// Importing on real data (T2.21): a weight file whose headers are generic
// words is chosen under More, its unit answered, reviewed, imported and
// undone, through the real job and queue. Axe runs on each step. A file
// imported from an iPhone start to finish is the owner's check.

/** A weight file in pounds, its dates in a week of last month. All invented. */
const FILE = [
  "Date,Weight,Comment",
  "2026-10-01,180.2,",
  "2026-10-02,179.8,after a run",
  "2026-10-03,179.6,",
  "not a date,179.0,",
].join("\r\n");

test("a member imports a weight file, reviews it, and undoes it", async ({
  page,
  baseURL,
  browserName,
  clientAddress,
}) => {
  const ivy = {
    name: "Ivy",
    email: newAddress("ivy", browserName),
    password: "a long password for ivy",
  };
  await acceptInvitation(page, await invite(baseURL ?? "", ivy.email, clientAddress), ivy);

  await page.goto("/more");
  await page.getByRole("link", { name: /^Import/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Import" })).toBeVisible();
  await expect(page.getByText("No imports yet")).toBeVisible();
  expect(await blocking(page), "The Import screen").toEqual([]);

  await page.getByRole("link", { name: "Import a file" }).click();
  await page.getByLabel("Choose a file").setInputFiles({
    name: "scale.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(FILE),
  });
  // The radio is drawn hidden inside its row, so its row is pressed, as a person would.
  const weight = page.getByRole("radio", { name: "Weight" });
  await page.locator("label").filter({ has: weight }).click();
  await expect(weight).toBeChecked();
  expect(await blocking(page), "Choosing a file").toEqual([]);
  await page.getByRole("button", { name: "Read file" }).click();

  // Mapping: Date and Weight are matched by their names; the unit is asked.
  await expect(page.getByRole("heading", { level: 1, name: "Match the columns" })).toBeVisible({
    timeout: 20_000,
  });
  await page.getByLabel('Weight ("Weight") is in').selectOption("lb");
  expect(await blocking(page), "Mapping").toEqual([]);
  await page.getByRole("button", { name: "Continue" }).click();

  // Review: three rows in pounds, one that cannot be imported.
  await expect(page.getByRole("heading", { level: 1, name: "Review" })).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByText("180.2 lb")).toBeVisible();
  await expect(page.getByText("1 row cannot be imported.")).toBeVisible();
  expect(await blocking(page), "Review").toEqual([]);
  await page.getByRole("button", { name: "Import 3 rows" }).click();

  await expect(page.getByRole("heading", { name: "Done" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("3 rows written.")).toBeVisible();
  expect(await blocking(page), "Done").toEqual([]);

  // The weights are there, as any other: last month's first day in the history.
  await page.goto("/check-in/weight");
  await expect(page.getByText("180.2 lb").first()).toBeVisible();

  // Undo, asked first.
  await page.goto("/more/import");
  await page.getByRole("link", { name: /scale\.csv/ }).click();
  await page.getByRole("button", { name: "Undo this import" }).click();
  await page.getByRole("button", { name: "Undo import" }).click();
  await expect(page.getByRole("heading", { name: "Undone" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("3 rows removed.")).toBeVisible();
});
