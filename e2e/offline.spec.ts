import { expect, test } from "./fixtures";
import { acceptInvitation, invite, newAddress, savedCopy, uuidv7 } from "./helpers";

// Installed and read offline (T1.21): once the app has been opened with a
// connection, the service worker keeps its files and the phone keeps the
// member's answers, so with no connection the shell, Today and the day before
// open; logging says it needs a connection, keeps what was typed, and logs
// once the connection is back. Installing on an iPhone is the owner's check.

test("with no connection the shell, today and recent days open, and logging waits", async ({
  page,
  context,
  baseURL,
  browserName,
  clientAddress,
}) => {
  const kai = {
    name: "Kai",
    email: newAddress("kai", browserName),
    password: "a long password for kai",
  };
  await acceptInvitation(page, await invite(baseURL ?? "", kai.email, clientAddress), kai);

  const made = await page.request.fetch("/api/v1/profiles/me/foods", {
    method: "POST",
    headers: { Origin: baseURL ?? "" },
    data: {
      id: uuidv7(),
      name: "Rye crackers",
      brand: null,
      barcode: null,
      basis: { amount: 100, unit: "g" },
      nutrients: { energy: 350, protein: 10, carbs: 65, fat: 3 },
      portions: [{ id: uuidv7(), name: "cracker", plural: "crackers", size: 10, isDefault: true }],
      note: null,
      visibility: "private",
      source: "custom",
      sourceId: null,
    },
  });
  expect(made.status()).toBe(201);

  // A copy an earlier release kept in localStorage, in a shape this one does
  // not read, is dropped unread when the app opens (T3.8).
  await page.goto("/today");
  // The service worker may still be activating from the visits before; WebKit
  // interrupts a reload begun meanwhile, so it is waited for first.
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.evaluate(() =>
    localStorage.setItem("fitnessflare:cache", JSON.stringify({ buster: "6", clientState: 1 })),
  );
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("fitnessflare:cache"))).toBeNull();

  // Logged once with a connection, so Recent offers it.
  await page.getByRole("link", { name: "Add food to Breakfast" }).click();
  await page.getByRole("searchbox", { name: "Search foods" }).fill("rye");
  await page.getByRole("button", { name: /Rye crackers/ }).click();
  await page.getByRole("button", { name: "Log", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Rye crackers/ })).toBeVisible();

  // The service worker has kept the app's files and answers this page; the
  // phone has saved today and the day before.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  // Since T3.8 the copy is written to IndexedDB, at most once a second, and
  // a write begun as a page unloads may be lost with it (a phone hiding the
  // app writes it first). Add food's answers are in the copy before the reload.
  await expect.poll(() => savedCopy(page)).toContain('"mealTypes"');
  await expect.poll(() => savedCopy(page)).toContain('"recentMeals"');
  await page.reload();
  await expect(page.getByRole("button", { name: /Rye crackers/ })).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null))
    .toBe(true);
  const yesterday = await page.evaluate(() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return d.toLocaleDateString("en-CA");
  });
  // Saved: the day before, and Recent as it is since the food was logged.
  // Kept in the phone's IndexedDB since T3.8, and no longer in localStorage.
  const saved = async () => {
    const copy = JSON.parse((await savedCopy(page)) || "{}") as {
      clientState?: { queries: { queryKey: unknown[]; state: { data: unknown } }[] };
    };
    const queries = copy.clientState?.queries ?? [];
    return {
      days: queries.filter((q) => q.queryKey[1] === "day").map((q) => q.queryKey[2]),
      recent: JSON.stringify(queries.find((q) => q.queryKey[1] === "recentFoods")?.state.data),
    };
  };
  await expect.poll(async () => (await saved()).days).toContain(yesterday);
  await expect.poll(async () => (await saved()).recent).toContain("Rye crackers");
  expect(await page.evaluate(() => localStorage.getItem("fitnessflare:cache"))).toBeNull();

  // No connection: the app still opens, from what the phone has saved.
  await context.setOffline(true);
  // Playwright's WebKit cannot reload a page while its connection is cut (it
  // stops with "WebKit encountered an internal error"), so the cold open from
  // the service worker is driven in Chromium. WebKit goes on without the
  // reload, from what the phone has saved; opening it cold in Safari is part
  // of the owner's iPhone check.
  if (browserName === "chromium") await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  await expect(page.getByText("You are offline. This is what this phone has saved.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Rye crackers/ })).toBeVisible();

  // The day before opens too.
  await page.getByRole("link", { name: "Previous day" }).click();
  await expect(page).toHaveURL(new RegExp(`date=${yesterday}`));
  await expect(page.getByRole("heading", { level: 2, name: /Breakfast/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Rye crackers/ })).toHaveCount(0);
  await page.getByRole("link", { name: "Next day" }).click();
  await expect(page.getByRole("button", { name: /Rye crackers/ })).toBeVisible();

  // Logging says it needs a connection and keeps what was typed.
  await page.getByRole("link", { name: "Add food to Lunch" }).click();
  await page.getByRole("button", { name: /Rye crackers/ }).click();
  const amount = page.getByLabel("Amount");
  await amount.fill("3");
  await expect(
    page.getByText("Logging needs a connection. What you typed stays here."),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Log", exact: true })).toBeDisabled();

  // Back online, what was typed is still there, and it logs.
  await context.setOffline(false);
  await expect(page.getByRole("button", { name: "Log", exact: true })).toBeEnabled();
  await expect(amount).toHaveValue("3");
  await page.getByRole("button", { name: "Log", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Rye crackers/ })).toHaveCount(2);
});
