import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  acceptInvitation,
  blocking,
  expectToday,
  invite,
  newAddress,
  OWNER,
  openMore,
  signInWithPassword,
} from "./helpers";

// The household (T0.17): the owner invites a new member and makes a reset
// link through the app, the link sets a new password, the member is told who
// made it (T0.20), and turning a member's sign-in off keeps them out until it
// is back on. In Chromium and
// WebKit. Each screen is checked by axe in both themes on the way.

/** The link a screen shows to hand over. */
async function shownLink(page: Page, label: string): Promise<string> {
  await expect(page.getByText(label, { exact: true })).toBeVisible();
  const link = await page.getByText(/^https?:\/\/\S+#\S+$/).textContent();
  expect(link).toBeTruthy();
  return link ?? "";
}

/** No serious finding on what is on screen, in either theme. */
async function accessible(page: Page, heading: string): Promise<void> {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.dataset.theme))
      .toBe(colorScheme);
    // Colours ease from one theme to the other; judge them once they have arrived.
    await page.waitForFunction(() => document.getAnimations().length === 0);
    expect(await blocking(page), `${heading}, ${colorScheme}`).toEqual([]);
  }
  await page.emulateMedia({ colorScheme: "light" });
}

test("the owner invites someone and makes them a reset link, and turning sign-in off keeps them out", async ({
  page,
  browser,
  baseURL,
  browserName,
  otherAddress,
}) => {
  const jordan = {
    name: "Jordan",
    email: newAddress("jordan-household", browserName),
    password: "the first long password",
  };

  // The owner invites them, from More.
  await signInWithPassword(page, OWNER);
  await openMore(page, OWNER.name);
  await page.getByRole("link", { name: "Members and invitations" }).click();
  await accessible(page, "Household");
  await page.getByRole("link", { name: "Invite someone" }).click();
  await accessible(page, "Invite someone");
  await page.getByLabel("Their email").fill(jordan.email);
  await page.getByRole("button", { name: "Make invitation link" }).click();
  const invitation = await shownLink(page, "Invitation link");
  expect(invitation.startsWith(`${baseURL}/invitation#`)).toBe(true);
  await accessible(page, "Invite someone");

  // They join, on their own phone.
  const theirs = await browser.newContext({
    viewport: { width: 390, height: 844 },
    extraHTTPHeaders: { "CF-Connecting-IP": otherAddress },
  });
  const phone = await theirs.newPage();
  await acceptInvitation(phone, invitation, jordan);

  // The owner sees them in the household, waiting no longer, and makes a reset link.
  await page.getByRole("link", { name: "Done" }).click();
  await expect(page.getByText(jordan.email, { exact: true })).toBeVisible();
  await page.getByRole("link", { name: new RegExp(`^Jordan.*${jordan.email}.*Member$`) }).click();
  await accessible(page, "Jordan");
  await page.getByRole("button", { name: "Make a reset link" }).click();
  const reset = await shownLink(page, "Reset link");
  expect(reset.startsWith(`${baseURL}/reset-password#`)).toBe(true);

  // The link sets a new password, and the new one signs in.
  jordan.password = "the second long password";
  await phone.goto(reset);
  await accessible(phone, "Choose a new password");
  await phone.getByLabel("New password").fill(jordan.password);
  await phone.getByRole("button", { name: "Save password" }).click();
  await expect(phone.getByText("Your password is changed")).toBeVisible();
  await phone.getByRole("link", { name: "Sign in" }).click();
  await expect(phone).toHaveURL(/\/sign-in$/);
  await signInWithPassword(phone, jordan, false);

  // Jordan is told who made the link, on every screen until they say Got it
  // (T0.20), and Got it is remembered on their phone.
  const band = phone.getByText(`${OWNER.name} made a link to reset your password on`, {
    exact: false,
  });
  await expect(band).toBeVisible();
  await phone.getByRole("link", { name: "Review" }).click();
  await accessible(phone, "Password resets");
  await expect(phone.getByText(`Made by ${OWNER.name}`, { exact: true })).toBeVisible();
  await phone.getByRole("button", { name: "Got it" }).click();
  await expect(band).toHaveCount(0);
  await expect(phone.getByText(`Made by ${OWNER.name}`, { exact: true })).toBeVisible();
  await phone.reload();
  await expect(phone.getByRole("heading", { level: 1, name: "Password resets" })).toBeVisible();
  await expect(band).toHaveCount(0);

  // The owner turns their sign-in off: it asks first, and then they cannot sign in.
  await page.getByRole("button", { name: "Turn off sign-in" }).click();
  await page.getByRole("button", { name: "Turn off", exact: true }).click();
  await expect(page.getByText("Jordan's sign-in is turned off.", { exact: false })).toBeVisible();
  await phone.goto("/sign-in");
  await phone.getByLabel("Email").fill(jordan.email);
  await phone.getByLabel("Password").fill(jordan.password);
  await phone.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(phone.getByRole("alert")).toHaveText(
    "This account cannot use FitnessFlare. Ask whoever runs it in your household for an invitation.",
  );

  // And back on.
  await page.getByRole("button", { name: "Turn sign-in back on" }).click();
  await expect(page.getByRole("button", { name: "Turn off sign-in" })).toBeVisible();
  await phone.getByRole("button", { name: "Sign in", exact: true }).click();
  await expectToday(phone);
  await theirs.close();
});

test("a member is not offered the household", async ({
  page,
  baseURL,
  browserName,
  clientAddress,
}) => {
  const casey = {
    name: "Casey",
    email: newAddress("casey", browserName),
    password: "a fourth long password",
  };
  await acceptInvitation(page, await invite(baseURL ?? "", casey.email, clientAddress), casey);
  await openMore(page, casey.name);
  await expect(page.getByRole("link", { name: "Members and invitations" })).toHaveCount(0);
  await page.goto("/more/household");
  await expect(page).toHaveURL(/\/more$/);
});
