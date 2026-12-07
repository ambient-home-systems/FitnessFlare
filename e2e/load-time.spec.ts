import { expect, test } from "./fixtures";
import { acceptInvitation, invite, newAddress, uuidv7 } from "./helpers";

/**
 * How long Today takes to show a full day on a slow phone and a slow
 * connection (T1.22), ported from Recipeflare. The phone is imitated: the
 * processor is held to a quarter of its speed and the network to a slow 4G
 * link. It is a guard against the app growing heavy, with room to spare; it
 * is not a measurement of any real phone. Chromium only, since the imitation
 * is Chromium's own (the DevTools protocol).
 */

const SLOW_4G = {
  offline: false,
  latency: 150,
  downloadThroughput: (1.6 * 1024 * 1024) / 8,
  uploadThroughput: (750 * 1024) / 8,
};

test("Today shows a full day within a few seconds on a slow phone, and sooner once installed", async ({
  page,
  browser,
  baseURL,
  browserName,
  clientAddress,
}) => {
  test.skip(browserName !== "chromium", "The slow phone is imitated through Chromium's DevTools");
  test.setTimeout(120_000);
  const sky = {
    name: "Sky",
    email: newAddress("sky", browserName),
    password: "a long password for sky",
  };
  await acceptInvitation(page, await invite(baseURL ?? "", sky.email, clientAddress), sky);

  // A full day: twenty entries across the four meals, and a typed goal.
  const today = await page.evaluate(() => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  });
  const send = async (method: "POST" | "PUT", path: string, data: unknown) => {
    const response = await page.request.fetch(`/api/v1/profiles/me${path}`, {
      method,
      data,
      headers: { Origin: baseURL ?? "" },
    });
    expect(response.ok(), await response.text()).toBe(true);
  };
  const types = (await (await page.request.get("/api/v1/profiles/me/meal-types")).json()) as {
    mealTypes: { id: string }[];
  };
  for (let n = 1; n <= 20; n++) {
    const foodId = uuidv7();
    await send("POST", "/foods", {
      id: foodId,
      name: `Slow Phone Food ${String(n).padStart(2, "0")}`,
      brand: null,
      barcode: null,
      basis: { amount: 100, unit: "g" },
      nutrients: { energy: 100 + n, protein: 5, carbs: 10, fat: 3 },
      portions: [],
      note: null,
      visibility: "private",
      source: "custom",
      sourceId: null,
    });
    await send("POST", "/diary-entries", {
      id: uuidv7(),
      localDate: today,
      mealTypeId: types.mealTypes[n % 4]?.id,
      foodId,
      quantity: 50,
      measure: { kind: "unit", unit: "g" },
    });
  }
  await send("PUT", "/goal", {
    id: uuidv7(),
    effectiveFrom: today,
    presetId: null,
    values: {
      energy: { kind: "typed", kcal: 2000 },
      macroMode: "percent",
      macros: { protein: 20, carbs: 50, fat: 30 },
      others: [],
      waterMl: 2000,
    },
  });

  // A phone that has never opened the app: the session, and nothing else.
  const state = await page.context().storageState();
  const phone = await browser.newContext({
    baseURL,
    storageState: { cookies: state.cookies, origins: [] },
    extraHTTPHeaders: { "CF-Connecting-IP": clientAddress },
    viewport: page.viewportSize(),
  });
  try {
    const slow = await phone.newPage();
    const session = await phone.newCDPSession(slow);
    await session.send("Network.enable");
    await session.send("Network.emulateNetworkConditions", SLOW_4G);
    await session.send("Emulation.setCPUThrottlingRate", { rate: 4 });

    const row = slow.getByRole("button", { name: /Slow Phone Food 20/ });

    // The first visit ever: everything comes over the network.
    let started = Date.now();
    await slow.goto("/today");
    await expect(row).toBeVisible({ timeout: 30_000 });
    const first = Date.now() - started;

    // Once the app is on the phone, its own files no longer travel. The
    // worker takes over from the next open, not the one that installed it.
    await slow.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    started = Date.now();
    await slow.reload();
    await expect(row).toBeVisible({ timeout: 30_000 });
    expect(await slow.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
    const again = Date.now() - started;

    test.info().annotations.push({
      type: "load time",
      description: `first visit ${first} ms, once installed ${again} ms`,
    });
    console.log(
      `load time on an imitated slow phone: first visit ${first} ms, once installed ${again} ms`,
    );
    expect(first).toBeLessThan(12_000);
    expect(again).toBeLessThan(6_000);
  } finally {
    await phone.close();
  }
});
