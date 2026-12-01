import { expect, test } from "./fixtures";
import {
  acceptInvitation,
  expectToday,
  invite,
  newAddress,
  openMore,
  signOut,
  totpCode,
} from "./helpers";

// Signing in with a password, and with an authenticator app as a second
// step (T0.12). In Chromium and WebKit.

test("a member with only a password is reminded, turns on the authenticator app, and signs in with a code and a backup code", async ({
  page,
  baseURL,
  browserName,
  clientAddress,
}) => {
  const sam = {
    name: "Sam",
    email: newAddress("sam", browserName),
    password: "another long password",
  };
  await acceptInvitation(page, await invite(baseURL ?? "", sam.email, clientAddress), sam);
  await expectToday(page);

  // A second factor is asked for, never forced.
  await openMore(page, sam.name);
  await page.getByRole("link", { name: /Passkeys/ }).click();
  await expect(page.getByText(/You sign in with only a password/)).toBeVisible();
  await page.getByRole("link", { name: "Back to More" }).click();

  await page.getByRole("link", { name: /Authenticator app\s*Off/ }).click();
  await page.getByLabel("Your password").fill("not the password");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("alert")).toHaveText("That password is not right.");
  await page.getByLabel("Your password").fill(sam.password);
  await page.getByRole("button", { name: "Continue" }).click();

  const otpauth =
    (await page
      .getByRole("link", { name: "Open in your authenticator app" })
      .getAttribute("href")) ?? "";
  expect(otpauth).toMatch(/^otpauth:\/\/totp\//);
  await page.getByLabel("Code from the app").fill(totpCode(otpauth));
  await page.getByRole("button", { name: "Turn on" }).click();
  const list = page.getByRole("list", { name: "Backup codes" });
  await expect(list).toBeVisible();
  const codes = await list.getByRole("listitem").allTextContents();
  expect(codes.length).toBeGreaterThan(1);
  await page.getByRole("button", { name: "I have saved them" }).click();
  await expect(page.getByText("The authenticator app is on")).toBeVisible();

  // Signing in with the password now asks for a code.
  await signOut(page, sam.name);
  await page.getByLabel("Email").fill(sam.email);
  await page.getByLabel("Password").fill(sam.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Enter your code" })).toBeVisible();
  await page.getByLabel("Code", { exact: true }).fill(totpCode(otpauth));
  await page.getByRole("button", { name: "Verify" }).click();
  await expectToday(page);

  // Or one of the backup codes, in place of the app.
  await signOut(page, sam.name);
  await page.getByLabel("Email").fill(sam.email);
  await page.getByLabel("Password").fill(sam.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("button", { name: "Use a backup code instead" }).click();
  await page.getByLabel("Backup code").fill(codes[0] ?? "");
  await page.getByRole("button", { name: "Verify" }).click();
  await expectToday(page);
});

test("a wrong password is refused, and says so", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("nobody@example.com");
  await page.getByLabel("Password").fill("not a password of anyone's");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText(
    "That email and password do not match. Check both and try again.",
  );
  await expect(page).toHaveURL(/\/sign-in$/);
});
