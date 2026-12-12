import { expect, test } from "./fixtures";
import { acceptInvitation, blocking, invite, newAddress } from "./helpers";

// The export on real data (T2.17, the rest of T2.21): a new member makes an
// export under More through the real job and queue, downloads its zip, and
// deletes it. Axe runs on each state. Downloading it
// on an iPhone is the owner's check.

test("a member makes an export, downloads it, and deletes it", async ({
  page,
  baseURL,
  browserName,
  clientAddress,
}) => {
  const jo = {
    name: "Jo",
    email: newAddress("jo", browserName),
    password: "a long password for jo",
  };
  await acceptInvitation(page, await invite(baseURL ?? "", jo.email, clientAddress), jo);

  await page.goto("/more");
  await page.getByRole("link", { name: /^Export/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Export" })).toBeVisible();
  await expect(page.getByText("No export made yet.")).toBeVisible();
  expect(await blocking(page), "The export, none made").toEqual([]);

  await page.getByRole("button", { name: "Make export" }).click();
  await expect(page.getByRole("heading", { name: "Your export is ready" })).toBeVisible({
    timeout: 30_000,
  });
  expect(await blocking(page), "The export, ready").toEqual([]);

  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^fitnessflare-export-\d{4}-\d{2}-\d{2}\.zip$/);
  const bytes = await (await file.createReadStream())?.toArray();
  const zip = Buffer.concat(bytes ?? []);
  // A zip begins with its first local header, and names this app's files.
  expect(zip.subarray(0, 4).toString("hex")).toBe("504b0304");
  expect(zip.includes(Buffer.from("settings.json"))).toBe(true);

  await page.getByRole("button", { name: "Delete now" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("No export made yet.")).toBeVisible();
});
