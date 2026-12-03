import { expect, test } from "./fixtures";
import { acceptInvitation, blocking, invite, newAddress } from "./helpers";

// An automated accessibility check of the sign-in screens and the shell, in
// both themes (T0.12). It catches what a machine can: contrast, names, roles,
// labels. It does not replace using the app with VoiceOver.

for (const colorScheme of ["light", "dark"] as const) {
  test(`the sign-in screens and the shell have no serious findings, ${colorScheme}`, async ({
    page,
    baseURL,
    browserName,
    clientAddress,
  }) => {
    await page.emulateMedia({ colorScheme });
    const check = async (heading: string) => {
      await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
      // The theme follows the device.
      expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe(colorScheme);
      expect(await blocking(page), heading).toEqual([]);
    };

    await page.goto("/sign-in");
    await check("Sign in");

    const robin = {
      name: "Robin",
      email: newAddress(`robin-${colorScheme}`, browserName),
      password: "a third long password",
    };
    const link = await invite(baseURL ?? "", robin.email, clientAddress);
    await page.goto(link);
    await check("Join FitnessFlare");

    await acceptInvitation(page, link, robin, "add passkey");
    await check("Add a passkey");
    await page.getByRole("button", { name: "Not now" }).click();
    await check("About you");
    await page.getByRole("link", { name: "Not now" }).click();
    await check("Today");

    for (const [path, heading] of [
      ["/more", "More"],
      ["/more/passkeys", "Passkeys"],
      ["/more/authenticator", "Authenticator app"],
      ["/foods", "Foods"],
      ["/goals", "Goals"],
      ["/goals/edit", "Edit goal"],
      ["/goals/plan", "Weekly plan"],
      ["/goals/calculation", "Calculation settings"],
    ] as const) {
      await page.goto(path);
      await check(heading);
    }
  });
}
