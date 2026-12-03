import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { writeBarcodeVideo } from "./barcode";
import { expect, test } from "./fixtures";
import { acceptInvitation, blocking, invite, newAddress, uuidv7 } from "./helpers";

// Scanning on real data (T1.17). Without the camera, typing the number finds
// the member's food and logs it, and the screen says how to allow the
// camera. In Chromium, whose fake camera can play a video, a barcode drawn
// for the test is read by the app's own reader and lands in the log sheet.
// WebKit here has no camera to fake; the phone check is the owner's.

/** An invented EAN-13 (the GS1 example number), on a food made for the test. */
const CODE = "5901234123457";

async function makeFood(page: Page, baseURL: string) {
  const made = await page.request.fetch("/api/v1/profiles/me/foods", {
    method: "POST",
    headers: { Origin: baseURL },
    data: {
      id: uuidv7(),
      name: "Rye crispbread",
      brand: "Test Mill",
      barcode: CODE,
      basis: { amount: 1, unit: "count", label: "slice", plural: "slices" },
      nutrients: { energy: 35, protein: 1, carbs: 6, fat: 0.2 },
      portions: [],
      note: null,
      visibility: "private",
      source: "custom",
      sourceId: null,
    },
  });
  expect(made.status(), await made.text()).toBe(201);
}

test("typing a barcode finds the member's food and logs it; a refused camera says how to allow it", async ({
  page,
  baseURL,
  browserName,
  clientAddress,
}) => {
  const casey = {
    name: "Sasha",
    email: newAddress("sasha", browserName),
    password: "a long password for sasha",
  };
  await acceptInvitation(page, await invite(baseURL ?? "", casey.email, clientAddress), casey);
  await makeFood(page, baseURL ?? "");

  await page.goto("/log");
  await page.getByRole("link", { name: "Scan a barcode" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Scan" })).toBeVisible();
  // No camera was allowed here: the screen says how, and typing still works.
  await expect(page.getByText("The camera is turned off for FitnessFlare.")).toBeVisible();
  expect(await blocking(page), "scanning, camera refused").toEqual([]);

  await page.getByLabel("Type the number").fill("5 901234 123457");
  await page.getByRole("button", { name: "Look up" }).click();
  await expect(page.getByRole("dialog", { name: "Rye crispbread" })).toBeVisible();
  await page.getByRole("button", { name: "Log", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Rye crispbread/ })).toBeVisible();
});

test("the camera reads a barcode and opens the log sheet", async ({
  browserName,
  playwright,
  baseURL,
  clientAddress,
}) => {
  test.skip(browserName !== "chromium", "Only Chromium can play a video as its camera");
  const dir = mkdtempSync(join(tmpdir(), "scan-"));
  const video = join(dir, "barcode.y4m");
  writeBarcodeVideo(video, CODE);
  const browser = await playwright.chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined,
    args: [
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
      `--use-file-for-fake-video-capture=${video}`,
    ],
  });
  try {
    const context = await browser.newContext({
      baseURL,
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      permissions: ["camera"],
      extraHTTPHeaders: { "CF-Connecting-IP": clientAddress },
    });
    const page = await context.newPage();
    const robin = {
      name: "Rowan",
      email: newAddress("rowan", browserName),
      password: "a long password for rowan",
    };
    await acceptInvitation(page, await invite(baseURL ?? "", robin.email, clientAddress), robin);
    await makeFood(page, baseURL ?? "");

    await page.goto("/log/scan");
    // Read from the picture, looked up, and opened in the log sheet.
    await expect(page.getByRole("dialog", { name: "Rye crispbread" })).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByRole("button", { name: "Other sources" })).toBeVisible();
    await page.getByRole("button", { name: "Log", exact: true }).click();
    await expect(page.getByRole("button", { name: /Rye crispbread/ })).toBeVisible();
  } finally {
    await browser.close();
  }
});
