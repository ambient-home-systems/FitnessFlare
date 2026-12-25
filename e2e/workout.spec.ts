import { expect, test } from "./fixtures";
import { acceptInvitation, blocking, invite, newAddress, savedCopy, uuidv7 } from "./helpers";

// A workout on real data (T3.14): a routine is started on the phone, a set is
// logged and reaches the server, the connection is cut and the app closed part
// way, the rest is logged and finished with no connection, and once the
// connection is back the server holds every set. Doing it on an iPhone is the
// owner's check.

test("a workout from a routine is logged start to finish, part of it offline", async ({
  page,
  context,
  baseURL,
  browserName,
  clientAddress,
}) => {
  // Every write the phone sends for the workout, so the last can be sent again by hand.
  const sent: string[] = [];
  context.on("request", (request) => {
    if (request.method() === "PUT" && /\/workouts\/[^/]+$/.test(new URL(request.url()).pathname)) {
      sent.push(request.postData() ?? "");
    }
  });
  const ari = {
    name: "Ari",
    email: newAddress("ari", browserName),
    password: "a long password for ari",
  };
  await acceptInvitation(page, await invite(baseURL ?? "", ari.email, clientAddress), ari);
  const write = (method: string, path: string, data: unknown) =>
    page.request.fetch(`/api/v1/profiles/me${path}`, {
      method,
      headers: { Origin: baseURL ?? "" },
      data,
    });

  const exerciseId = uuidv7();
  const made = await write("POST", "/exercises", {
    id: exerciseId,
    name: "Goblet squat",
    visibility: "private",
    category: "strength",
    equipment: "dumbbell",
    records: "weight_reps",
    primaryMuscles: ["quadriceps"],
    secondaryMuscles: [],
    instructions: "",
  });
  expect(made.status(), await made.text()).toBe(201);
  const routineId = uuidv7();
  const routine = await write("POST", "/routines", {
    id: routineId,
    name: "Legs",
    note: null,
    timer: null,
    items: [
      {
        id: uuidv7(),
        exerciseRef: `own:${exerciseId}`,
        name: "Goblet squat",
        records: "weight_reps",
        superset: null,
        note: null,
        rule: { kind: "none" },
        sets: [1, 2, 3].map(() => ({
          id: uuidv7(),
          kind: "work",
          weightKg: 20,
          reps: 8,
          durationS: null,
          distanceM: null,
        })),
      },
    ],
  });
  expect(routine.status(), await routine.text()).toBe(201);

  // Training opened once with a connection keeps the routine on the phone.
  await page.goto("/training");
  await expect(page.getByRole("heading", { level: 1, name: "Training" })).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null))
    .toBe(true);

  await page.goto(`/training/start?from=training&routine=${routineId}`);
  await expect(page).toHaveURL(/\/training\/workout\//);
  await expect(page.getByRole("heading", { level: 1, name: "Legs" })).toBeVisible();
  const workoutId = new URL(page.url()).pathname.split("/").pop() ?? "";
  const today = await page.evaluate(() => new Date().toLocaleDateString("en-CA"));
  const onServer = async () => {
    const answer = await page.request.get(`/api/v1/profiles/me/workouts?from=${today}&to=${today}`);
    if (answer.status() !== 200) return null;
    const body = (await answer.json()) as {
      workouts: { workout: { id: string; endedAt: string | null; setsDone: number } }[];
    };
    const found = body.workouts.find((one) => one.workout.id === workoutId)?.workout;
    return found ? { done: found.setsDone, ended: found.endedAt !== null } : null;
  };

  const logNext = async (on = page) => {
    const before = await on.getByRole("button", { name: /done\. Mark it planned again$/ }).count();
    await on.getByRole("button", { name: /^Log / }).first().click();
    await expect(on.getByRole("button", { name: /done\. Mark it planned again$/ })).toHaveCount(
      before + 1,
    );
  };

  // The workout screen as it is used, read by axe.
  await page.waitForFunction(() => document.getAnimations().length === 0);
  expect(await blocking(page), "the workout screen").toEqual([]);

  // The first set is sent with a connection.
  await logNext();
  await expect.poll(onServer).toEqual({ done: 1, ended: false });

  // With no connection the second set is kept on the phone, and the app is
  // closed and opened again (in Chromium).
  await context.setOffline(true);
  await logNext();
  // Playwright's WebKit cannot open a page while its connection is cut ("WebKit
  // encountered an internal error"), as offline.spec.ts found, so closing the
  // app and opening it cold is driven in Chromium; WebKit goes on in the same
  // page. Doing it in Safari is part of the owner's iPhone check.
  let again = page;
  if (browserName === "chromium") {
    await page.close();
    again = await context.newPage();
    await again.goto(`/training/workout/${workoutId}?from=training`);
  }
  await expect(again.getByRole("heading", { level: 1, name: "Legs" })).toBeVisible();
  await expect(again.getByRole("button", { name: /done\. Mark it planned again$/ })).toHaveCount(2);
  await logNext(again);
  await again.getByRole("button", { name: "Finish", exact: true }).click();
  await expect(again.getByRole("heading", { level: 1, name: "Workout finished" })).toBeVisible();
  await again.getByRole("button", { name: "Done", exact: true }).click();

  // Once the connection is back the server holds the workout, finished, with
  // its three sets.
  await context.setOffline(false);
  const check = async () => {
    const answer = await again.request.get(
      `/api/v1/profiles/me/workouts?from=${today}&to=${today}`,
    );
    const body = (await answer.json()) as {
      workouts: { workout: { id: string; endedAt: string | null; setsDone: number } }[];
    };
    const found = body.workouts.find((one) => one.workout.id === workoutId)?.workout;
    return found ? { done: found.setsDone, ended: found.endedAt !== null } : null;
  };
  await expect.poll(check, { timeout: 45_000 }).toEqual({ done: 3, ended: true });

  // The gate's part 4 (plan §12): the same write sent again by hand changes nothing.
  const last = sent.at(-1);
  expect(last, "the phone sent the workout").toBeTruthy();
  const replay = await again.request.fetch(`/api/v1/profiles/me/workouts/${workoutId}`, {
    method: "PUT",
    headers: { Origin: baseURL ?? "", "Content-Type": "application/json" },
    data: last,
  });
  expect(replay.status(), await replay.text()).toBe(200);
  expect(await check()).toEqual({ done: 3, ended: true });
});

// A routine made after the phone saved its copy of the routines (T3.29): the
// start page read that copy back, found no such routine and offered the
// sheet in its place, so the workout never opened. This is what failed now
// and then in CI's Chromium, where Today had saved the routines a moment
// before the routine was made. The page now asks the server before it gives up.
test("a routine made after the phone saved its routines starts from its address", async ({
  page,
  baseURL,
  browserName,
  clientAddress,
}) => {
  const ren = {
    name: "Ren",
    email: newAddress("ren", browserName),
    password: "a long password for ren",
  };
  await acceptInvitation(page, await invite(baseURL ?? "", ren.email, clientAddress), ren);
  // Today has read the routines (none) and saves its copy within a second.
  await expect.poll(async () => (await savedCopy(page)).includes('"routines"')).toBe(true);
  const routineId = uuidv7();
  const made = await page.request.fetch("/api/v1/profiles/me/routines", {
    method: "POST",
    headers: { Origin: baseURL ?? "" },
    data: {
      id: routineId,
      name: "Made just now",
      note: null,
      timer: null,
      items: [],
    },
  });
  expect(made.status(), await made.text()).toBe(201);
  await page.goto(`/training/start?from=today&routine=${routineId}`);
  await expect(page).toHaveURL(/\/training\/workout\//);
  await expect(page.getByRole("heading", { level: 1, name: "Made just now" })).toBeVisible();
});
