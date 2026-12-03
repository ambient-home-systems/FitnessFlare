import { expect, test } from "./fixtures";
import { acceptInvitation, blocking, expectToday, invite, newAddress } from "./helpers";

// The Food and units settings under More on real data (T1.20): kilojoules
// chosen in Units show on Today and in the goal editor; a new meal type shows
// on Today; a nutrient's direction and a container are saved. Axe runs on
// each settings screen.

test("a member's settings change what Today and Goals show", async ({
  page,
  baseURL,
  browserName,
  clientAddress,
}) => {
  const ari = {
    name: "Ari",
    email: newAddress("ari", browserName),
    password: "a long password for ari",
  };
  await acceptInvitation(page, await invite(baseURL ?? "", ari.email, clientAddress), ari);

  const open = async (row: string, heading: string) => {
    await page.goto("/more");
    await page.getByRole("link", { name: row }).click();
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    expect(await blocking(page), heading).toEqual([]);
  };
  const save = async () => {
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("button", { name: "Saved", exact: true })).toBeVisible();
  };

  // Kilojoules: Today and the goal editor show them; nothing stored changes unit.
  await open("Units", "Units");
  await page.getByLabel("Energy").selectOption("kj");
  await save();
  await page.goto("/today");
  await expectToday(page);
  await expect(page.getByText(/kJ/).first()).toBeVisible();
  await expect(page.getByText(/kcal/)).toHaveCount(0);
  await page.goto("/goals/edit");
  await page.getByText("A number I type", { exact: true }).click();
  await expect(page.getByLabel("Energy (kJ)")).toBeVisible();

  // A meal type of the member's own shows on Today.
  await open("Meal types", "Meal types");
  const names = page.getByLabel("Name", { exact: true });
  await names.last().fill("Pre-workout");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await save();
  await page.goto("/today");
  await expect(page.getByText("Pre-workout").first()).toBeVisible();

  // A nutrient's direction, and a water container.
  await open("Nutrients", "Nutrients");
  await page.getByRole("combobox", { name: "Fibre" }).selectOption("maximum");
  await save();
  await expect(page.getByRole("combobox", { name: "Fibre" })).toHaveValue("maximum");

  await open("Water containers", "Water containers");
  await page.getByLabel("Name", { exact: true }).fill("Bottle");
  await page.getByLabel(/^Size/).fill("24");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await save();
  await expect(page.getByText("Bottle")).toBeVisible();

  await open("Profile", "Profile");
});
