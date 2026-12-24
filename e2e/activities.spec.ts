import { expect, test } from "./fixtures";
import { acceptInvitation, blocking, invite, newAddress, savedCopy } from "./helpers";

// Activities on real data (T3.24): a GPX file chosen from History, read by
// the real job and queue, reviewed and saved; the activity drawn with its
// track; and nothing of the track in the phone's saved copy. A file from the
// owner's own watch, on an iPhone, is the owner's check.

/**
 * An invented walk north along the prime meridian: 40 points ten seconds
 * apart, about 430 m, two days ago, so History's first week holds it.
 */
function walkGpx(): string {
  const start = Date.now() - 2 * 86_400_000;
  const points = Array.from({ length: 40 }, (_, i) => {
    const time = new Date(start + i * 10_000).toISOString();
    return `<trkpt lat="${(51 + i * 0.0001).toFixed(4)}" lon="0.0000"><ele>12</ele><time>${time}</time></trkpt>`;
  });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="invented" xmlns="http://www.topografix.com/GPX/1/1">',
    "<trk><name>Invented walk</name><type>walking</type><trkseg>",
    ...points,
    "</trkseg></trk></gpx>",
  ].join("\n");
}

test("a member adds a walk from a GPX file, reviews it and sees its track", async ({
  page,
  baseURL,
  browserName,
  clientAddress,
}) => {
  const ivy = {
    name: "Ivy",
    email: newAddress("ivy-activity", browserName),
    password: "a long password for ivy",
  };
  await acceptInvitation(page, await invite(baseURL ?? "", ivy.email, clientAddress), ivy);

  await page.goto("/training/history");
  await page.getByRole("button", { name: "Add activity" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Add an activity" })).toBeVisible();
  expect(await blocking(page), "The add sheet").toEqual([]);

  await page.getByLabel("Choose FIT or GPX files").setInputFiles({
    name: "Invented_Walk.gpx",
    mimeType: "application/gpx+xml",
    buffer: Buffer.from(walkGpx()),
  });
  // Sent, then read by the job; then it waits for review.
  await expect(page.getByText("Ready to review")).toBeVisible({ timeout: 30_000 });
  await page.getByRole("link", { name: "Review" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Review" })).toBeVisible();
  await expect(page.getByLabel("Name")).toHaveValue("Invented walk");
  expect(await blocking(page), "Review").toEqual([]);
  await page.getByRole("button", { name: "Save" }).click();

  // The activity, with its track drawn as one image.
  await expect(page.getByText("Invented walk").first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("img", { name: /./ }).first()).toBeVisible();
  expect(await blocking(page), "The activity").toEqual([]);

  // History lists it.
  await page.goto("/training/history");
  await expect(page.getByText(/Invented walk/).first()).toBeVisible();

  // The saved copy holds the activity's summary, and nothing of its track.
  await expect.poll(async () => (await savedCopy(page)).includes('"activities"')).toBe(true);
  const copy = await savedCopy(page);
  expect(copy).not.toContain("activityTrack");
  expect(copy).not.toContain('"lat"');
});
