import { readFile } from "node:fs/promises";
import { expect, test } from "./fixtures";
import { acceptInvitation, blocking, invite, newAddress, signedInApi, uuidv7 } from "./helpers";

// Trends on real data (T2.20): Trends is in the tab bar, reads back what was
// logged, opens a section's table, and downloads its CSV; Goals is under
// More. Axe runs on Trends and a table. The iPhone's download, from Safari
// and from the installed app, is the owner's check.

/** A day as the phone names it, so many days before today. */
function dayBefore(days: number): string {
  const at = new Date();
  at.setDate(at.getDate() - days);
  return at.toLocaleDateString("en-CA");
}

test("a member reads their weights back in Trends and downloads the table", async ({
  page,
  baseURL,
  browserName,
  clientAddress,
}) => {
  const rae = {
    name: "Rae",
    email: newAddress("rae", browserName),
    password: "a long password for rae",
  };
  await acceptInvitation(page, await invite(baseURL ?? "", rae.email, clientAddress), rae);
  const api = await signedInApi(baseURL ?? "", rae, clientAddress);
  const me = (await (await api.get("/api/v1/me")).json()) as { member: { id: string } };
  // Two weights in the last 30 days, in kilograms as stored: 81.6466 kg is 180 lb.
  for (const [days, weightKg] of [
    [3, 82.5537],
    [0, 81.6466],
  ] as const) {
    const made = await api.post(`/api/v1/profiles/${me.member.id}/weight-entries`, {
      data: { id: uuidv7(), localDate: dayBefore(days), weightKg },
    });
    expect(made.status(), await made.text()).toBeLessThan(300);
  }

  // Trends is in Goals' place along the bottom.
  await page.goto("/today");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: "Goals" })).toHaveCount(0);
  await nav.getByRole("link", { name: "Trends" }).click();
  await expect(page).toHaveURL(/\/trends$/);
  await expect(page.getByRole("heading", { level: 1, name: "Trends" })).toBeVisible();
  const weight = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { level: 2, name: "Weight" }) });
  await expect(weight.getByText("180.0", { exact: true })).toBeVisible();
  expect(await blocking(page), "Trends").toEqual([]);

  // A range change redraws without a blank screen, and the weights are still there.
  await page.locator("label").filter({ hasText: "7 days" }).click();
  await expect(page).toHaveURL(/range=(%22)?7/);
  await expect(weight.getByText("180.0", { exact: true })).toBeVisible();

  // The table, a row a day, and its CSV for the same range.
  await weight.getByRole("link", { name: "Show as table: Weight" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Weight" })).toBeVisible();
  const table = page.getByRole("table");
  await expect(table.getByRole("row")).toHaveCount(4);
  expect(await blocking(page), "Weight's table").toEqual([]);
  const waiting = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download CSV" }).click();
  const download = await waiting;
  expect(download.suggestedFilename()).toBe(
    `fitnessflare-weight-${dayBefore(6)}-to-${dayBefore(0)}.csv`,
  );
  const text = await readFile((await download.path()) as string, "utf8");
  const lines = text.trim().split(/\r?\n/);
  expect(lines[0]).toContain("weight_kg");
  expect(lines).toHaveLength(3);
  expect(text).toContain("81.6466");

  // Goals is under More, and back from it leads to More.
  await nav.getByRole("link", { name: "More" }).click();
  await page.getByRole("link", { name: "Goals" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Goals" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "More" })).toHaveAttribute("aria-current", "page");
  await page.getByRole("link", { name: /Back.*More/ }).click();
  await expect(page).toHaveURL(/\/more$/);
});
