import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { acceptInvitation, blocking, invite, newAddress, uuidv7 } from "./helpers";

// Phase 3's gate rehearsed (T3.29; docs/phase-3-plan.md §12), each part as
// the owner will do it on an iPhone, here in Chromium and WebKit at a phone's
// size. Part 1, a planned strength workout, and part 2, an imported run, are
// below. Part 3, every library exercise with its instructions and pictures,
// is walked on staging by `scripts/catalog-walk.mjs` (its own test is in
// `scripts/`), because the end-to-end run's install has no catalog. Part 4, a
// workout logged with no connection, is `workout.spec.ts`.

/** The phone's today, as the app works it out. */
const phoneToday = (page: Page) =>
  page.evaluate(() => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  });

/** A day some days before another, as `YYYY-MM-DD`. */
function daysBefore(day: string, days: number): string {
  const at = new Date(`${day}T12:00:00Z`);
  at.setUTCDate(at.getUTCDate() - days);
  return at.toISOString().slice(0, 10);
}

/** Writes to the member's own profile as the app would, and checks it was taken. */
function writer(page: Page, baseURL: string | undefined) {
  return async (method: "POST" | "PUT", path: string, data: unknown) => {
    const answer = await page.request.fetch(`/api/v1/profiles/me${path}`, {
      method,
      headers: { Origin: baseURL ?? "" },
      data,
    });
    expect(answer.ok(), await answer.text()).toBe(true);
  };
}

/** Kilograms and kilometres, so every number below is worked by hand without converting. */
async function useMetric(page: Page, baseURL: string | undefined) {
  const read = (await (await page.request.get("/api/v1/profiles/me/settings")).json()) as {
    settings: { units: Record<string, string> };
    version: number;
  };
  await writer(page, baseURL)("PUT", "/settings", {
    version: read.version,
    settings: {
      ...read.settings,
      units: { ...read.settings.units, weight: "kg", distance: "km" },
    },
  });
}

/** Asks axe in both themes, the screen as it is: these screens are new in Phase 3 (T3.29). */
async function bothThemes(page: Page, what: string): Promise<void> {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    // The theme follows the device through a listener, and its colours then ease across:
    // wait for the theme to change before waiting out the easing (as household.spec does).
    await expect
      .poll(() => page.evaluate(() => document.documentElement.dataset.theme))
      .toBe(colorScheme);
    await page.waitForFunction(() => document.getAnimations().length === 0);
    expect(await blocking(page), `${what}, ${colorScheme}`).toEqual([]);
  }
  await page.emulateMedia({ colorScheme: "light" });
}

test("gate part 1: a planned strength workout, logged with a superset, a warm-up and the rest timer", async ({
  page,
  baseURL,
  browserName,
  clientAddress,
}) => {
  test.setTimeout(120_000);
  const gale = {
    name: "Gale",
    email: newAddress("gale-gate", browserName),
    password: "a long password for gale",
  };
  await acceptInvitation(page, await invite(baseURL ?? "", gale.email, clientAddress), gale);
  const write = writer(page, baseURL);
  await useMetric(page, baseURL);
  const today = await phoneToday(page);

  // Two exercises of Gale's own, a routine of both, and a plan with it on every day.
  const benchId = uuidv7();
  const rowId = uuidv7();
  for (const [id, name, muscle] of [
    [benchId, "Gate bench press", "chest"],
    [rowId, "Gate barbell row", "lats"],
  ] as const) {
    await write("POST", "/exercises", {
      id,
      name,
      visibility: "private",
      category: "strength",
      equipment: "barbell",
      records: "weight_reps",
      primaryMuscles: [muscle],
      secondaryMuscles: [],
      instructions: "",
    });
  }
  const planned = (kg: number, reps: number) =>
    [1, 2].map(() => ({
      id: uuidv7(),
      kind: "work",
      weightKg: kg,
      reps,
      durationS: null,
      distanceM: null,
    }));
  const routineId = uuidv7();
  await write("POST", "/routines", {
    id: routineId,
    name: "Push and pull",
    note: null,
    timer: null,
    items: [
      {
        id: uuidv7(),
        exerciseRef: `own:${benchId}`,
        name: "Gate bench press",
        records: "weight_reps",
        superset: null,
        note: null,
        rule: { kind: "none" },
        sets: planned(60, 8),
      },
      {
        id: uuidv7(),
        exerciseRef: `own:${rowId}`,
        name: "Gate barbell row",
        records: "weight_reps",
        superset: null,
        note: null,
        rule: { kind: "none" },
        sets: planned(50, 10),
      },
    ],
  });
  const everyDay = Object.fromEntries(
    ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"].map((d) => [
      d,
      routineId,
    ]),
  );
  await write("POST", "/training-plans", {
    id: uuidv7(),
    name: "Gate plan",
    weeks: [everyDay],
    startsOn: daysBefore(today, 7),
    endsOn: null,
  });

  // The same routine done three days ago, lighter, so today's sets are records against it.
  const earlierDay = daysBefore(today, 3);
  const earlierId = uuidv7();
  const benchEarlier = uuidv7();
  const rowEarlier = uuidv7();
  const earlierStart = `${earlierDay}T07:00:00.000Z`;
  const earlierEnd = `${earlierDay}T07:45:00.000Z`;
  const doneSet = (exerciseId: string, sort: number, kg: number, reps: number) => ({
    id: uuidv7(),
    rev: 1,
    deletedAt: null,
    workoutExerciseId: exerciseId,
    sort,
    kind: "work",
    weightKg: kg,
    reps,
    durationS: null,
    distanceM: null,
    effort: null,
    doneAt: earlierEnd,
  });
  await write("PUT", `/workouts/${earlierId}`, {
    workout: {
      id: earlierId,
      rev: 1,
      deletedAt: null,
      localDate: earlierDay,
      startedAt: earlierStart,
      endedAt: earlierEnd,
      name: "Push and pull",
      kind: "strength",
      routineId,
      result: null,
      note: null,
    },
    exercises: [
      [benchEarlier, benchId, "Gate bench press", 0],
      [rowEarlier, rowId, "Gate barbell row", 1],
    ].map(([id, ref, name, sort]) => ({
      id,
      rev: 1,
      deletedAt: null,
      sort,
      exerciseRef: `own:${ref}`,
      name,
      records: "weight_reps",
      superset: null,
      note: null,
    })),
    sets: [
      doneSet(benchEarlier, 0, 55, 8),
      doneSet(benchEarlier, 1, 55, 8),
      doneSet(rowEarlier, 0, 45, 10),
      doneSet(rowEarlier, 1, 45, 10),
    ],
  });

  // Today offers the plan's routine, and starting it there opens the workout.
  await page.goto("/today");
  const card = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { level: 2, name: "Training" }) });
  await expect(card.getByText("From your plan")).toBeVisible();
  await expect(card.getByText("Push and pull")).toBeVisible();
  await card.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page).toHaveURL(/\/training\/workout\//);
  await expect(page.getByRole("heading", { level: 1, name: "Push and pull" })).toBeVisible();
  const workoutId = new URL(page.url()).pathname.split("/").pop() ?? "";

  const bench = page.getByLabel("Sets of Gate bench press");
  const row = page.getByLabel("Sets of Gate barbell row");
  const logIn = async (list: typeof bench, setName: RegExp) => {
    await list.getByRole("button", { name: setName }).click();
    await expect(
      list.getByRole("button", { name: /done\. Mark it planned again$/ }),
    ).not.toHaveCount(0);
  };

  // Each set is planned as it was done last time ("Same as last time"): today's
  // heavier weights are typed in.
  // A field is kept when it is left (Enter, or the next tap).
  for (const n of [1, 2]) {
    for (const [list, kg] of [
      [bench, "60"],
      [row, "50"],
    ] as const) {
      const field = list.getByRole("textbox", { name: `Set ${n}, weight, kilograms` });
      await field.fill(kg);
      await field.press("Enter");
    }
  }
  await expect(bench.getByRole("button", { name: "Log Set 2: 60 kg × 8" })).toBeVisible();
  await expect(row.getByRole("button", { name: "Log Set 2: 50 kg × 10" })).toBeVisible();

  // Warm-ups for the bench from its first work set (60 kg, a 20 kg bar, 2.5 kg steps):
  // 30 kg × 8, 42.5 kg × 5 and 50 kg × 2. One is logged.
  await page.getByRole("button", { name: "Gate bench press: more" }).click();
  await page.getByRole("button", { name: "Add warm-ups" }).click();
  await expect(bench.getByRole("button", { name: /^Log Warm-up/ })).toHaveCount(3);
  await expect(
    bench.getByRole("textbox", { name: /^Warm-up.*, weight, kilograms$/ }).first(),
  ).toHaveValue("30");
  await bench
    .getByRole("button", { name: /^Log Warm-up/ })
    .first()
    .click();
  await expect(
    bench.getByRole("button", { name: /^Warm-up.*done\. Mark it planned again$/ }),
  ).toHaveCount(1);

  // The bench and the row made a superset: a set of each, then the rest.
  await page.getByRole("button", { name: "Gate bench press: more" }).click();
  await page.getByRole("button", { name: "Superset with…" }).click();
  await expect(page.getByRole("dialog", { name: "Superset with…" })).toBeVisible();
  await page.getByRole("checkbox", { name: "Gate barbell row" }).check();
  await page.getByRole("button", { name: "Make superset" }).click();
  await expect(page.getByRole("region", { name: "Superset A" })).toBeVisible();
  await bothThemes(page, "the workout with a superset");

  // The workout's sheets, read by axe in passing: the card's menu, plates, a set's menu.
  const sheet = async (open: () => Promise<void>, what: string) => {
    await open();
    await expect(page.getByRole("dialog")).toBeVisible();
    await bothThemes(page, what);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  };
  await sheet(
    () => page.getByRole("button", { name: "Gate barbell row: more" }).click(),
    "an exercise's menu",
  );
  await sheet(async () => {
    await page.getByRole("button", { name: "Gate barbell row: more" }).click();
    await page.getByRole("button", { name: "Plates", exact: true }).click();
  }, "the plates sheet");
  await sheet(
    () => row.getByRole("button", { name: "Set 1: kind or remove" }).click(),
    "a set's menu",
  );
  await sheet(
    () => page.getByRole("button", { name: "Workout menu" }).click(),
    "the workout's menu",
  );

  // Round 1: the bench's set, then the row's; the rest starts after the round.
  await logIn(bench, /^Log Set 1/);
  await expect(page.getByText("Rest left")).toHaveCount(0);
  await logIn(row, /^Log Set 1/);
  await expect(page.getByText("Rest left")).toBeVisible();
  await bothThemes(page, "the rest band");
  await page.getByRole("button", { name: "Skip", exact: true }).click();
  await expect(page.getByText("Rest left")).toHaveCount(0);

  // Round 2.
  await logIn(bench, /^Log Set 2/);
  await logIn(row, /^Log Set 2/);

  // Finished, with the two warm-ups not done left out.
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await bothThemes(page, "finishing with sets left");
  await page.getByRole("button", { name: "Finish without them" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Workout finished" })).toBeVisible();
  // By hand (§47: warm-ups count in neither): four sets, and a volume of
  // 2 × 60 × 8 + 2 × 50 × 10 = 960 + 1,000 = 1,960 kg.
  await expect(page.getByText("Sets", { exact: true }).locator("..")).toContainText("4");
  await expect(page.getByText("Volume", { exact: true }).locator("..")).toContainText("1,960 kg");
  // Records against three days ago (55 kg × 8 and 45 kg × 10): both heaviest weights.
  await expect(page.getByText(/Heaviest weight/).first()).toBeVisible();
  await bothThemes(page, "the summary");
  await page.getByRole("button", { name: "Done", exact: true }).click();

  // Sent with no press: the server holds it finished, with the same numbers.
  const held = async () => {
    const answer = await page.request.get(`/api/v1/profiles/me/workouts?from=${today}&to=${today}`);
    const body = (await answer.json()) as {
      workouts: {
        workout: { id: string; endedAt: string | null; setsDone: number; volumeKg: number };
      }[];
    };
    const found = body.workouts.find((one) => one.workout.id === workoutId)?.workout;
    return found
      ? { ended: found.endedAt !== null, sets: found.setsDone, volume: found.volumeKg }
      : null;
  };
  await expect.poll(held, { timeout: 45_000 }).toEqual({ ended: true, sets: 4, volume: 1960 });

  // History shows it.
  await page.goto("/training/history");
  await expect(page.getByText(/4 sets · 1,960 kg/).first()).toBeVisible();

  // The bench's records, as the exercise shows them, worked by hand: the heaviest
  // 60 kg; the best estimated max by Epley, 60 × (1 + 8 ÷ 30) = 76 kg; the most volume
  // in one workout 2 × 60 × 8 = 960 kg.
  await page.goto(`/training/exercises/own:${benchId}`);
  const records = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { level: 2, name: "Records" }) });
  await expect(records).toContainText("60 kg");
  await expect(records).toContainText("76 kg");
  await expect(records).toContainText("960 kg");
  await expect(page.getByRole("heading", { level: 2, name: "Your history" })).toBeVisible();
  await bothThemes(page, "an exercise's records and history");

  // Trends' Strength section has the week: two workouts, eight work sets,
  // 1,960 + (2 × 55 × 8 + 2 × 45 × 10 = 1,780) = 3,740 kg.
  await page.goto("/trends/strength?range=7");
  const table = page.getByRole("table");
  await expect(table).toContainText("1,960 kg");
  await expect(table).toContainText("1,780 kg");
  await expect(table).toContainText("3,740 kg");
});

/**
 * An invented run north along a meridian, as a watch app would write it: 3 km
 * in 15 minutes, a point every 5 seconds, the heart rate 140 and 160 by
 * turns, two days ago.
 */
function runGpx(start: number): { gpx: string; metres: number } {
  const points = 181;
  const metres = 3000;
  const degrees = (metres / 6_371_008.8) * (180 / Math.PI);
  const lines = Array.from({ length: points }, (_, i) => {
    const time = new Date(start + i * 5000).toISOString();
    const lat = (51.5 + (degrees * i) / (points - 1)).toFixed(7);
    const hr = i % 2 === 0 ? 140 : 160;
    return `<trkpt lat="${lat}" lon="-0.1000000"><ele>20</ele><time>${time}</time><extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>${hr}</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions></trkpt>`;
  });
  const gpx = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="invented watch" xmlns="http://www.topografix.com/GPX/1/1" xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1">',
    "<trk><name>Gate morning run</name><type>running</type><trkseg>",
    ...lines,
    "</trkseg></trk></gpx>",
  ].join("\n");
  return { gpx, metres };
}

test("gate part 2: an imported run shows its distance, time, heart rate, track, splits and zones", async ({
  page,
  baseURL,
  browserName,
  clientAddress,
}) => {
  test.setTimeout(120_000);
  const rory = {
    name: "Rory",
    email: newAddress("rory-gate", browserName),
    password: "a long password for rory",
  };
  await acceptInvitation(page, await invite(baseURL ?? "", rory.email, clientAddress), rory);
  await useMetric(page, baseURL);
  const today = await phoneToday(page);
  // A birth date, so the zones are worked out from an estimated maximum.
  await writer(page, baseURL)("PUT", "/profile", {
    id: uuidv7(),
    effectiveFrom: today,
    birthDate: "1990-05-01",
    sex: "male",
    heightCm: 180,
    goalWeightKg: null,
  });

  const start = Date.now() - 2 * 86_400_000;
  const { gpx } = runGpx(start);
  await page.goto("/training/history");
  await page.getByRole("button", { name: "Add activity" }).click();
  await page.getByLabel("Choose FIT or GPX files").setInputFiles({
    name: "Gate_Morning_Run.gpx",
    mimeType: "application/gpx+xml",
    buffer: Buffer.from(gpx),
  });
  await expect(page.getByText("Ready to review")).toBeVisible({ timeout: 30_000 });
  await page.getByRole("link", { name: "Review" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Review" })).toBeVisible();
  await expect(page.getByLabel("Name")).toHaveValue("Gate morning run");
  await page.getByRole("button", { name: "Save" }).click();

  // What the watch's own app would show for it: 3.00 km, 15:00, an average of 150 bpm.
  await expect(page.getByText("Gate morning run").first()).toBeVisible({ timeout: 20_000 });
  const main = page.locator("main");
  await expect(main).toContainText("3.00 km");
  await expect(main).toContainText("15:00");
  await expect(main).toContainText("150");
  // Its track drawn, its splits (three of 5:00 a kilometre) and its time in zones.
  await expect(page.getByRole("img", { name: /./ }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Splits" })).toBeVisible();
  await expect(page.getByText("5:00").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Time in zones" })).toBeVisible();
  await bothThemes(page, "the run");

  // Trends' Distance section has it, for running.
  await page.goto("/trends/distance?range=7");
  await expect(page.getByRole("table")).toContainText("3.0 km");
});
