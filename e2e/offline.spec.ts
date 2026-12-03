import { expect, test } from "./fixtures";
import { acceptInvitation, invite, newAddress, uuidv7 } from "./helpers";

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

  // Logged once with a connection, so Recent offers it.
  await page.goto("/today");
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
  const saved = () =>
    page.evaluate(() => {
      const copy = JSON.parse(localStorage.getItem("fitnessflare:cache") ?? "{}") as {
        clientState?: { queries: { queryKey: unknown[]; state: { data: unknown } }[] };
      };
      const queries = copy.clientState?.queries ?? [];
      return {
        days: queries.filter((q) => q.queryKey[1] === "day").map((q) => q.queryKey[2]),
        recent: JSON.stringify(queries.find((q) => q.queryKey[1] === "recentFoods")?.state.data),
      };
    });
  await expect.poll(async () => (await saved()).days).toContain(yesterday);
  await expect.poll(async () => (await saved()).recent).toContain("Rye crackers");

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
