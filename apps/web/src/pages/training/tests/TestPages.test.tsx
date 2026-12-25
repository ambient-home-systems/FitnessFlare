import {
  type Activity,
  type CreateTestRequest,
  DEFAULT_SETTINGS,
  type FitnessTest,
  localDateOf,
  TEST_KINDS,
  type TestKind,
  type UpdateTestRequest,
} from "@fitnessflare/schema";
import {
  alexMe,
  catalogSummaries,
  FIXTURE_TIME,
  fixtureId,
  ownExercises,
} from "@fitnessflare/schema/fixtures";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { markSignedIn } from "../../../api/session";
import { strings } from "../../../strings";
import { renderAt, type StubAnswer, type StubRequest, stubApi } from "../../../test-utils";

// T3.25's checks of fitness tests on real data: the list with each latest,
// a typed result added and changed at its version, and a result from an
// activity, which the server works out.

const P = `/profiles/${alexMe.member.id}`;
const ok = (body: unknown): StubAnswer => ({ status: 200, body });
const f = strings.fitnessTests;
// The phone's own today, as the pages use it (`useToday()`), not the member's zone.
const TODAY = localDateOf(new Date());

const result = (n: number, kind: TestKind, value: number, extra: Partial<FitnessTest> = {}) =>
  ({
    id: fixtureId(0x7f, n),
    kind,
    localDate: TODAY,
    value,
    activityId: null,
    exerciseRef: null,
    note: null,
    version: 1,
    createdAt: FIXTURE_TIME,
    updatedAt: FIXTURE_TIME,
    ...extra,
  }) satisfies FitnessTest;

const RUN: Activity = {
  id: fixtureId(0x7f, 50),
  localDate: TODAY,
  startedAt: FIXTURE_TIME,
  endedAt: FIXTURE_TIME,
  sport: "run",
  name: "Track Saturday",
  source: "typed",
  hasTrack: false,
  hasPlaces: false,
  distanceM: 5000,
  movingS: 1612,
  elapsedS: 1612,
  ascentM: null,
  descentM: null,
  avgHr: null,
  maxHr: 181,
  avgCadence: null,
  avgPower: null,
  energyKcal: null,
  energySource: "estimate",
  deviceKcal: null,
  energy: null,
  laps: [],
  splits: null,
  zoneSeconds: null,
  weather: null,
  shoeId: null,
  note: null,
  version: 1,
  createdAt: FIXTURE_TIME,
  updatedAt: FIXTURE_TIME,
};

const NONE = Object.fromEntries(TEST_KINDS.map((kind) => [kind, null]));

type Answers = Record<string, StubAnswer | ((r: StubRequest) => StubAnswer)>;
const base = (extra: Answers = {}): Answers => ({
  "GET /me": ok(alexMe),
  [`GET ${P}/settings`]: ok({ settings: DEFAULT_SETTINGS, version: 0 }),
  [`GET ${P}/catalog/exercises`]: ok({ exercises: catalogSummaries }),
  [`GET ${P}/exercises`]: ok({ exercises: ownExercises }),
  [`GET ${P}/exercise-settings`]: ok({ settings: [] }),
  [`GET ${P}/routines`]: ok({ routines: [] }),
  [`GET ${P}/training-plans`]: ok({ plans: [] }),
  [`GET ${P}/workouts`]: ok({ workouts: [] }),
  [`GET ${P}/profile`]: ok({ profile: null }),
  [`GET ${P}/fitness-tests/latest`]: ok({ latest: NONE }),
  [`GET ${P}/fitness-tests`]: ok({ results: [] }),
  ...extra,
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  markSignedIn();
});

describe("fitness tests on real data", () => {
  it("lists each test with its latest result, or not tried yet", async () => {
    stubApi(
      base({
        [`GET ${P}/fitness-tests/latest`]: ok({
          latest: { ...NONE, push_ups: result(1, "push_ups", 32) },
        }),
      }),
    );
    await renderAt("/training/tests");
    expect(await screen.findByText(f.latest("32", strings.today.shortDay(TODAY)))).toBeTruthy();
    expect(screen.getByRole("link", { name: new RegExp(f.names.five_km) })).toBeTruthy();
  });

  it("adds a typed result, then changes it at the version read", async () => {
    const created: CreateTestRequest[] = [];
    const updated: UpdateTestRequest[] = [];
    let rows: FitnessTest[] = [];
    stubApi(
      base({
        [`GET ${P}/fitness-tests`]: ({ url }) => {
          expect(url.searchParams.get("kind")).toBe("push_ups");
          return ok({ results: rows });
        },
        [`POST ${P}/fitness-tests`]: ({ body }) => {
          created.push(body as CreateTestRequest);
          rows = [result(1, "push_ups", 30)];
          return ok({ result: rows[0] });
        },
        [`PUT ${P}/fitness-tests/${fixtureId(0x7f, 1)}`]: ({ body }) => {
          updated.push(body as UpdateTestRequest);
          rows = [result(1, "push_ups", 31, { version: 2 })];
          return ok({ result: rows[0] });
        },
      }),
    );
    await renderAt("/training/tests/push_ups");
    fireEvent.click(await screen.findByRole("button", { name: f.addResult }));
    const sheet = await screen.findByRole("dialog");
    fireEvent.change(within(sheet).getByLabelText(f.value.push_ups()), {
      target: { value: "30" },
    });
    fireEvent.click(within(sheet).getByRole("button", { name: f.save }));
    await waitFor(() => expect(created).toHaveLength(1));
    expect(created[0]).toMatchObject({ kind: "push_ups", value: 30, localDate: TODAY });

    // The list shows it; opened and changed, it is sent with its version.
    fireEvent.click(
      await screen.findByRole("button", { name: new RegExp(`^${strings.today.shortDay(TODAY)}`) }),
    );
    fireEvent.click(await screen.findByRole("button", { name: f.edit }));
    const edit = await screen.findByRole("dialog");
    const field = within(edit).getByLabelText(f.value.push_ups()) as HTMLInputElement;
    expect(field.value).toBe("30");
    fireEvent.change(field, { target: { value: "31" } });
    fireEvent.click(within(edit).getByRole("button", { name: f.save }));
    await waitFor(() => expect(updated).toHaveLength(1));
    expect(updated[0]).toMatchObject({ version: 1, value: 31 });
  });

  it("uses an activity, sending its ID for the server to work the number out", async () => {
    const created: CreateTestRequest[] = [];
    stubApi(
      base({
        [`GET ${P}/activities`]: ok({ activities: [RUN] }),
        [`POST ${P}/fitness-tests`]: ({ body }) => {
          created.push(body as CreateTestRequest);
          return ok({
            result: result(2, "five_km", 1612, { activityId: RUN.id }),
          });
        },
      }),
    );
    await renderAt("/training/tests/five_km");
    fireEvent.click(await screen.findByRole("button", { name: f.addResult }));
    fireEvent.click(await screen.findByRole("button", { name: f.useActivity }));
    const choice = await screen.findByRole("button", { name: /Track Saturday/ });
    // A typed 5 km gives its own time.
    expect(within(choice).getByText("26:52")).toBeTruthy();
    fireEvent.click(choice);
    await waitFor(() => expect(created).toHaveLength(1));
    expect(created[0]).toMatchObject({ kind: "five_km", activityId: RUN.id });
    expect(created[0]).not.toHaveProperty("value");
  });
});
