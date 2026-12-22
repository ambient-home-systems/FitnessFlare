import {
  addDays,
  type DayResponse,
  DEFAULT_SETTINGS,
  type DiaryEntry,
  localDateIn,
  type MeResponse,
  NEW_MEMBER_GOAL,
} from "@fitnessflare/schema";
import {
  alexMe,
  FIXTURE_TIME,
  fixtureId,
  sam,
  strengthDay,
  twoWeekPlan,
} from "@fitnessflare/schema/fixtures";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createPersister, STORAGE_KEY, storageCacheStore } from "../../api/persist";
import { keys } from "../../api/queries";
import { markSignedIn } from "../../api/session";
import { RECENT_DAYS } from "../../api/today";
import { strings } from "../../strings";
import { renderAt, type StubAnswer, stubApi } from "../../test-utils";
import { phoneTimeZone } from "./useToday";

// T1.15's checks: Today on real data; a session that has ended shows
// "Sign in again" and recovers; another member never sees the last one's data.

afterEach(() => {
  cleanup();
  markSignedIn();
});

const DATE = "2026-11-30";
const T = FIXTURE_TIME;
const samMe: MeResponse = {
  ...alexMe,
  member: sam,
  profiles: [{ id: sam.id, displayName: sam.displayName }],
};

function dayOf(member: string, food: string): DayResponse {
  const typeId = fixtureId(0x70, member === sam.id ? 2 : 1);
  const entry: DiaryEntry = {
    id: fixtureId(0x71, member === sam.id ? 2 : 1),
    localDate: DATE,
    mealTypeId: typeId,
    sort: 0,
    foodId: null,
    mealLogId: null,
    meal: null,
    name: food,
    brand: null,
    quantity: 60,
    measure: { kind: "unit", unit: "g" },
    factor: 0.6,
    snapshot: {
      basis: { amount: 100, unit: "g" },
      nutrients: { energy: 380, protein: 13 },
      portions: [],
    },
    totals: { energy: 228, protein: 7.8 },
    note: null,
    loggedAt: T,
    version: 1,
    createdAt: T,
    updatedAt: T,
  };
  return {
    date: DATE,
    mealTypes: [
      {
        id: typeId,
        name: "Breakfast",
        systemKey: "breakfast",
        defaultTime: "06:00",
        sort: 0,
        hidden: false,
        version: 1,
        createdAt: T,
        updatedAt: T,
      },
    ],
    entries: [entry],
    water: { entries: [], totalMl: 0, containers: [] },
    totals: entry.totals,
    goal: {
      values: { ...NEW_MEMBER_GOAL, energy: { kind: "typed", kcal: 2000 } },
      source: { kind: "usual", since: null },
      energy: {
        age: null,
        under18: false,
        held: [],
        standardFloor: { kcal: 1200, by: "minimum" },
        calculation: { kind: "missing", formula: "mifflin", missing: ["weight"] },
        typed: { kcal: 2000, underFloor: false, raisedTo: null },
        target: 2000,
        setBy: "typed",
      },
      macros: { protein: 100, carbs: 250, fat: 66.7 },
    },
    customNutrients: [],
  };
}

const ok = (body: unknown): StubAnswer => ({ status: 200, body });
const signedOut: StubAnswer = {
  status: 401,
  body: { error: { code: "unauthenticated", message: "No" } },
};

/** The answers for one member's Today. */
function answersFor(me: MeResponse, day: () => StubAnswer) {
  const p = `/profiles/${me.member.id}`;
  return {
    "GET /me": ok(me),
    [`GET ${p}/days/${DATE}`]: day,
    [`GET ${p}/settings`]: ok({ settings: DEFAULT_SETTINGS, version: 0 }),
    [`GET ${p}/foods/recent`]: ok({ foods: [] }),
  };
}

describe("Today for a member who does not track food (T3.12)", () => {
  it("draws water and no meals, and the tab bar has Log and Training", async () => {
    const p = `/profiles/${alexMe.member.id}`;
    stubApi({
      ...answersFor(alexMe, () => ok(dayOf(alexMe.member.id, "Porridge oats"))),
      [`GET ${p}/settings`]: ok({ settings: { ...DEFAULT_SETTINGS, food: false }, version: 0 }),
    });
    await renderAt(`/today?date=${DATE}`);
    const nav = await screen.findByRole("navigation");
    await waitFor(() =>
      expect(within(nav).getByRole("link", { name: strings.shell.logNoFood })).toBeTruthy(),
    );
    expect(nav.textContent).toContain(strings.shell.places.training);
    expect(nav.textContent).not.toContain(strings.shell.places.foods);
    await waitFor(() => expect(screen.queryByText("Porridge oats")).toBeNull());
    expect(screen.queryByRole("heading", { level: 2, name: /Breakfast/ })).toBeNull();
  });
});

describe("Today on real data", () => {
  it("draws the member's own day", async () => {
    stubApi(answersFor(alexMe, () => ok(dayOf(alexMe.member.id, "Porridge oats"))));
    await renderAt(`/today?date=${DATE}`);

    expect(await screen.findByText("Porridge oats")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: /Breakfast/ })).toBeTruthy();
    // 2,000 kcal typed, 228 eaten: 1,772 left.
    expect(screen.getAllByText("1,772").length).toBeGreaterThan(0);
  });

  it("asks before an entry's sheet is closed with a change, and keeps what was typed", async () => {
    stubApi(answersFor(alexMe, () => ok(dayOf(alexMe.member.id, "Porridge oats"))));
    await renderAt(`/today?date=${DATE}`);
    fireEvent.click(await screen.findByRole("button", { name: /Porridge oats/ }));
    const amount = await screen.findByLabelText(strings.today.entry.amount);
    fireEvent.change(amount, { target: { value: "90" } });
    fireEvent.click(screen.getByRole("button", { name: strings.common.close }));

    expect(await screen.findByText(strings.today.entry.discard.title)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: strings.today.entry.discard.keep }));
    await waitFor(() => expect(screen.queryByText(strings.today.entry.discard.title)).toBeNull());
    expect((screen.getByLabelText(strings.today.entry.amount) as HTMLInputElement).value).toBe(
      "90",
    );

    fireEvent.click(screen.getByRole("button", { name: strings.common.close }));
    fireEvent.click(
      await screen.findByRole("button", { name: strings.today.entry.discard.discard }),
    );
    await waitFor(() => expect(screen.queryByLabelText(strings.today.entry.amount)).toBeNull());
  });

  it("keeps the day on screen when the session ends, offers to sign in again, and recovers", async () => {
    let answer = ok(dayOf(alexMe.member.id, "Porridge oats"));
    stubApi(answersFor(alexMe, () => answer));
    const { queryClient } = await renderAt(`/today?date=${DATE}`);
    expect(await screen.findByText("Porridge oats")).toBeTruthy();

    answer = signedOut;
    await act(() => queryClient.refetchQueries({ queryKey: keys.day(alexMe.member.id, DATE) }));
    expect(await screen.findByRole("link", { name: strings.shell.signInAgain })).toBeTruthy();
    expect(screen.getByText("Porridge oats")).toBeTruthy();

    // Signed in again: the next answer that needed a session takes the band away.
    answer = ok(dayOf(alexMe.member.id, "Porridge oats"));
    await act(() => queryClient.refetchQueries({ queryKey: keys.day(alexMe.member.id, DATE) }));
    await waitFor(() =>
      expect(screen.queryByRole("link", { name: strings.shell.signInAgain })).toBeNull(),
    );
    expect(screen.getByText("Porridge oats")).toBeTruthy();
  });

  it("never shows the last member's day to the next one on the same phone", async () => {
    stubApi(answersFor(alexMe, () => ok(dayOf(alexMe.member.id, "Alex's porridge"))));
    const { queryClient } = await renderAt(`/today?date=${DATE}`);
    expect(await screen.findByText("Alex's porridge")).toBeTruthy();

    // Someone else signs in, and their day has not answered yet. Even with
    // the cache left as it was, Alex's day is under Alex's ID and is not read.
    let samDay: StubAnswer = { status: 503, body: { error: { code: "x", message: "x" } } };
    stubApi(answersFor(samMe, () => samDay));
    await act(() => queryClient.refetchQueries({ queryKey: keys.me }));
    // Sam's page settles on their own day, which did not arrive: it says so.
    expect(await screen.findByText(strings.today.loadFailed.title)).toBeTruthy();
    expect(screen.queryByText("Alex's porridge")).toBeNull();

    samDay = ok(dayOf(sam.id, "Sam's toast"));
    await act(() => queryClient.refetchQueries({ queryKey: keys.day(sam.id, DATE) }));
    expect(await screen.findByText("Sam's toast")).toBeTruthy();
    expect(screen.queryByText("Alex's porridge")).toBeNull();
  });
});

/** A phone's storage, in memory. */
function memoryStorage(): Storage {
  const items = new Map<string, string>();
  return {
    get length() {
      return items.size;
    },
    clear: () => items.clear(),
    getItem: (key) => items.get(key) ?? null,
    key: (i) => [...items.keys()][i] ?? null,
    removeItem: (key) => void items.delete(key),
    setItem: (key, value) => void items.set(key, value),
  };
}

/** Opens Today once with a connection, so its answers are saved on the phone, and closes it. */
async function openOnceOnline(storage: Storage) {
  stubApi(answersFor(alexMe, () => ok(dayOf(alexMe.member.id, "Porridge oats"))));
  await renderAt(`/today?date=${DATE}`, {
    persister: createPersister(storageCacheStore(storage), 0),
  });
  expect(await screen.findByText("Porridge oats")).toBeTruthy();
  await waitFor(() => expect(storage.getItem(STORAGE_KEY)).toContain("Porridge oats"));
  cleanup();
}

describe("Today with no connection (T1.21)", () => {
  it("opens the shell and the day from the copy saved on the phone", async () => {
    const storage = memoryStorage();
    await openOnceOnline(storage);

    // Every request now fails, as with no connection.
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("Failed to fetch")));
    await renderAt(`/today?date=${DATE}`, {
      persister: createPersister(storageCacheStore(storage), 0),
    });
    expect(await screen.findByText("Porridge oats")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: /Breakfast/ })).toBeTruthy();
  });

  it("fetches the days before today ahead, so that they open too", async () => {
    const calls = stubApi(answersFor(alexMe, () => ok(dayOf(alexMe.member.id, "Porridge oats"))));
    await renderAt(`/today?date=${DATE}`);
    expect(await screen.findByText("Porridge oats")).toBeTruthy();
    const today = localDateIn(phoneTimeZone(), new Date());
    for (let back = 1; back <= RECENT_DAYS; back++) {
      const day = addDays(today, -back);
      await waitFor(() => expect(calls).toContain(`GET /profiles/${alexMe.member.id}/days/${day}`));
    }
  });

  it("clears a saved copy whose session has ended and shows the sign-in screen", async () => {
    const storage = memoryStorage();
    await openOnceOnline(storage);
    // Saved before this page was opened, as a copy from an earlier visit is.
    const saved = JSON.parse(storage.getItem(STORAGE_KEY) ?? "{}") as {
      clientState: { queries: { state: { dataUpdatedAt: number } }[] };
    };
    for (const query of saved.clientState.queries) query.state.dataUpdatedAt = 1;
    storage.setItem(STORAGE_KEY, JSON.stringify(saved));

    stubApi({ "GET /me": signedOut });
    const { router } = await renderAt(`/today?date=${DATE}`, {
      persister: createPersister(storageCacheStore(storage), 0),
    });
    await waitFor(() => expect(router.state.location.pathname).toBe("/sign-in"));
    expect(screen.queryByText("Porridge oats")).toBeNull();
    await waitFor(() => expect(storage.getItem(STORAGE_KEY) ?? "").not.toContain("Porridge oats"));
  });
});

describe("the Goal row (T1.22)", () => {
  it("is not a button when there is no calculation to show", async () => {
    // A typed goal and no profile: nothing to work out, so nothing to open.
    stubApi(answersFor(alexMe, () => ok(dayOf(alexMe.member.id, "Porridge oats"))));
    await renderAt(`/today?date=${DATE}`);
    expect(await screen.findByText("Porridge oats")).toBeTruthy();
    expect(screen.getAllByText("2,000").length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: /^Goal/ })).toBeNull();
  });
});

describe("no target yet (T1.24)", () => {
  it("leads to the first-run profile, which asks for the weight the target needs", async () => {
    // A profile with no weight and no typed goal: the gate found More, Profile
    // could not finish it, as it has no weight field.
    const day = dayOf(alexMe.member.id, "Porridge oats");
    const noTarget: DayResponse = {
      ...day,
      goal: {
        ...day.goal,
        values: NEW_MEMBER_GOAL,
        energy: { ...day.goal.energy, typed: null, target: null, setBy: null },
      },
    };
    stubApi(answersFor(alexMe, () => ok(noTarget)));
    await renderAt(`/today?date=${DATE}`);
    const link = await screen.findByRole("link", { name: strings.today.energy.setUpProfile });
    expect(link.getAttribute("href")).toBe("/welcome/profile");
  });
});

describe("the Training card (T3.13)", () => {
  it("offers the plan's routine for today, and Start", async () => {
    // A plan with the routine on every day, so whatever today is, it is on it.
    const today = localDateIn(phoneTimeZone(), new Date());
    const p = `/profiles/${alexMe.member.id}`;
    const every = Object.fromEntries(
      ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"].map((d) => [
        d,
        strengthDay.id,
      ]),
    );
    stubApi({
      ...answersFor(alexMe, () => ok({ ...dayOf(alexMe.member.id, "Porridge oats"), date: today })),
      [`GET ${p}/days/${today}`]: ok({ ...dayOf(alexMe.member.id, "Porridge oats"), date: today }),
      [`GET ${p}/routines`]: ok({ routines: [strengthDay] }),
      [`GET ${p}/training-plans`]: ok({
        plans: [{ ...twoWeekPlan, weeks: [every], startsOn: addDays(today, -10) }],
      }),
      [`GET ${p}/workouts`]: ok({ workouts: [] }),
    });
    await renderAt("/today");
    expect(await screen.findByText(strengthDay.name)).toBeTruthy();
    expect(screen.getByText(strings.workout.today.fromPlan)).toBeTruthy();
    expect(screen.getByRole("button", { name: strings.workout.today.start })).toBeTruthy();
  });
});
