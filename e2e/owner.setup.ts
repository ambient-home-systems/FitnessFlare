import { expect, test } from "./fixtures";
import { expectToday, OWNER, skipProfile } from "./helpers";

// The first person on an empty install sets up the owner's account through
// the app (T0.12): the sign-in screen hands them to the owner's sign-up, which
// needs no invitation. Every other spec signs in as this owner to invite people.

test("the first person on an empty install becomes the owner", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/invitation$/);
  await expect(page.getByRole("heading", { level: 1, name: "Set up FitnessFlare" })).toBeVisible();

  await page.getByLabel("Your name").fill(OWNER.name);
  await page.getByLabel("Email").fill(OWNER.email);
  await page.getByLabel("Password").fill(OWNER.password);
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Add a passkey" })).toBeVisible();
  await page.getByRole("button", { name: "Not now" }).click();
  await skipProfile(page);
  await expectToday(page);

  const me = await page.request.get("/api/v1/me");
  expect(((await me.json()) as { member: { role: string } }).member.role).toBe("owner");

  // Once anyone has signed up, the address leads to signing in.
  await page.context().clearCookies();
  await page.goto("/");
  await expect(page).toHaveURL(/\/sign-in$/);
});
