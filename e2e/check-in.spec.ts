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
  // The chosen method's button eases into its colours; axe reads contrast once it has (WebKit read it mid-way).
  await page.waitForFunction(() => document.getAnimations().length === 0);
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

/** A small JPEG drawn by the browser itself: invented, with nothing of a camera in it. */
async function drawnJpeg(page: import("@playwright/test").Page, shade: string): Promise<Buffer> {
  const bytes = await page.evaluate(async (fill) => {
    const canvas = document.createElement("canvas");
    canvas.width = 300;
    canvas.height = 400;
    const context = canvas.getContext("2d");
    if (context) {
      context.fillStyle = fill;
      context.fillRect(0, 0, 300, 400);
    }
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.8));
    return blob ? [...new Uint8Array(await blob.arrayBuffer())] : [];
  }, shade);
  return Buffer.from(bytes);
}

// T2.19: a fast started last night and ended this morning; mood,
// mindfulness and sleep logged from Today; photos on two days, compared;
// nothing of a photo in the phone's saved copy. A fast left overnight on a
// real phone, and a photo taken on an iPhone, are the owner's checks.
test("a member fasts, logs mood, mindfulness and sleep, and compares photos", async ({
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
  const base = `/api/v1/profiles/${me.member.id}`;
  const made = await api.put(`${base}/profile`, {
    data: {
      id: uuidv7(),
      effectiveFrom: dayBefore(0),
      birthDate: "1990-06-01",
      sex: "female",
      heightCm: 168,
      goalWeightKg: null,
    },
  });
  expect(made.status(), await made.text()).toBeLessThan(300);
  // Everything T2.19 connects, turned on in What to show.
  const current = (await (await api.get(`${base}/settings`)).json()) as {
    settings: { checkIn: Record<string, unknown> };
    version: number;
  };
  const put = await api.put(`${base}/settings`, {
    data: {
      version: current.version,
      settings: {
        ...current.settings,
        checkIn: {
          ...current.settings.checkIn,
          on: ["fasting", "mood", "mindfulness", "sleep", "photos"],
        },
      },
    },
  });
  expect(put.status(), await put.text()).toBeLessThan(300);

  const card = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { level: 2, name: "Check-in" }) });
  const yesterday = dayBefore(1);
  const today = dayBefore(0);

  // A fast started at 20:00 last night, counting on Today, then ended now.
  await page.goto("/today");
  await expectToday(page);
  await card.getByRole("button", { name: /Start a fast/ }).click();
  await page.getByRole("radio", { name: "Earlier" }).check({ force: true });
  await page.getByLabel("Start time").fill(`${yesterday}T20:00`);
  expect(await blocking(page), "Starting a fast").toEqual([]);
  await page.getByRole("button", { name: "Start", exact: true }).click();
  const fastRow = card.getByRole("button", { name: / of 16 h/ });
  await expect(fastRow).toBeVisible();
  await fastRow.click();
  await expect(page.getByRole("heading", { level: 1, name: "Fasting" })).toBeVisible();
  expect(await blocking(page), "A fast under way").toEqual([]);
  await page.getByRole("button", { name: "End fast" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "End fast" }).click();
  await expect(page.getByText(/^Ended /)).toBeVisible();
  await page.goto("/check-in/fasting");
  await expect(page.getByRole("heading", { level: 1, name: "All fasts" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Open the fast that started/ })).toHaveCount(1);
  expect(await blocking(page), "Every fast").toEqual([]);

  // A mood with a tag, a typed mindfulness session, and a night.
  await page.goto("/today");
  await card.getByRole("button", { name: /Add mood/ }).click();
  await page.getByRole("button", { name: "4 Good" }).click();
  await page.getByRole("button", { name: "Family", exact: true }).click();
  // A chosen tag eases into the accent; axe reads its contrast once it has (as every-screen does).
  await page.waitForFunction(() => document.getAnimations().length === 0);
  expect(await blocking(page), "The mood sheet").toEqual([]);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(card.getByText("Good", { exact: true })).toBeVisible();

  await card.getByRole("button", { name: /Add mindfulness/ }).click();
  await page.getByLabel("Minutes").fill("12");
  await page.getByLabel("Started at").fill("00:00");
  expect(await blocking(page), "The mindfulness sheet").toEqual([]);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(card.getByText("12 min", { exact: true })).toBeVisible();

  await card.getByRole("button", { name: /Add sleep/ }).click();
  await page.getByLabel("Bedtime").fill(`${yesterday}T22:30`);
  await page.getByLabel("Wake time").fill(`${today}T00:00`);
  expect(await blocking(page), "The sleep sheet").toEqual([]);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(card.getByText("1 h 30 min", { exact: true })).toBeVisible();

  // The timer, before it starts, and Mood tags under More.
  await page.goto("/check-in/mindfulness/timer");
  await expect(page.getByRole("heading", { level: 1, name: "Timer" })).toBeVisible();
  expect(await blocking(page), "The timer").toEqual([]);
  await page.goto("/more/check-in/mood-tags");
  await expect(page.getByRole("heading", { level: 1, name: "Mood tags" })).toBeVisible();
  expect(await blocking(page), "Mood tags").toEqual([]);

  // A front photo yesterday and today, then the two compared.
  for (const [day, shade] of [
    [yesterday, "#8a8a8a"],
    [today, "#5a5a5a"],
  ] as const) {
    await page.goto(`/check-in/photos?day=${day}`);
    await page.getByLabel("Add a front photo").setInputFiles({
      name: "front.jpg",
      mimeType: "image/jpeg",
      buffer: await drawnJpeg(page, shade),
    });
    await expect(page.getByRole("button", { name: "Open the front photo" })).toBeVisible();
  }
  expect(await blocking(page), "A day's photos").toEqual([]);
  await page.goto("/check-in/photos/compare");
  await expect(page.getByRole("heading", { level: 1, name: "Compare" })).toBeVisible();
  await expect(page.locator("figure img")).toHaveCount(2);
  expect(await blocking(page), "Comparing").toEqual([]);

  // Today's row says how many poses; the phone's saved copy holds no photo.
  await page.goto("/today");
  await expect(card.getByText("1 of 3", { exact: true })).toBeVisible();
  const photos = (await (await api.get(`${base}/progress-photos`)).json()) as {
    photos: { id: string; assetId: string }[];
  };
  expect(photos.photos).toHaveLength(2);
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("fitnessflare:cache") ?? ""))
    .toContain('"photos":["front"]');
  const saved = await page.evaluate(() => localStorage.getItem("fitnessflare:cache") ?? "");
  for (const photo of photos.photos) {
    expect(saved).not.toContain(photo.id);
    expect(saved).not.toContain(photo.assetId);
  }
  expect(saved).not.toContain("progress-photos");
});
