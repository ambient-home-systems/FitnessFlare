import type { CDPSession } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  acceptInvitation,
  expectToday,
  invite,
  newAddress,
  openMore,
  sessionCookie,
  signOut,
  skipProfile,
} from "./helpers";

// The sign-in story of T0.12, with a passkey: a new member accepts an
// invitation, adds a passkey, signs out and signs back in with it. Chromium
// only: its virtual authenticator stands in for Face ID.

/**
 * A platform authenticator that keeps discoverable credentials and always
 * verifies the person, as Face ID does.
 */
async function faceId(cdp: CDPSession): Promise<string> {
  await cdp.send("WebAuthn.enable");
  const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  return authenticatorId;
}

test("a new member accepts an invitation, adds a passkey, signs out and back in with it", async ({
  page,
  context,
  baseURL,
  browserName,
  clientAddress,
}) => {
  const cdp = await context.newCDPSession(page);
  const authenticatorId = await faceId(cdp);
  const jordan = {
    name: "Jordan",
    email: newAddress("jordan", browserName),
    password: "a long enough password",
  };
  const link = await invite(baseURL ?? "", jordan.email, clientAddress);

  await acceptInvitation(page, link, jordan, "add passkey");
  await page.getByRole("button", { name: "Add a passkey" }).click();
  await expect(page.getByText("Passkey added")).toBeVisible();
  const { credentials } = await cdp.send("WebAuthn.getCredentials", { authenticatorId });
  expect(credentials).toHaveLength(1);
  // The relying party is the app's own host, never a parent domain.
  expect(credentials[0]?.rpId).toBe("localhost");
  await page.getByRole("button", { name: "Continue" }).click();
  await skipProfile(page);
  await expectToday(page);

  await openMore(page, jordan.name);
  await expect(page.getByRole("link", { name: /Passkeys\s*1 passkey/ })).toBeVisible();
  await signOut(page, jordan.name);
  expect(await sessionCookie(context)).toBeUndefined();

  await page.getByRole("button", { name: "Sign in with a passkey" }).click();
  await expectToday(page);
  const after = await cdp.send("WebAuthn.getCredentials", { authenticatorId });
  expect(after.credentials[0]?.signCount ?? 0).toBeGreaterThan(0);
  await openMore(page, jordan.name);

  // The passkey is listed under More, and the member is not reminded to add one.
  await page.getByRole("link", { name: /Passkeys/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Passkeys" })).toBeVisible();
  await expect(page.getByText(/^Added /)).toHaveCount(1);
  await expect(page.getByText(/You sign in with only a password/)).toHaveCount(0);
});
