import {
  type AdaptiveInputs,
  addDays,
  type CalculationSettings,
  type DayResponse,
  DEFAULT_CALCULATION_SETTINGS,
  DEFAULT_SETTINGS,
  energyTarget,
  type Goal,
  type GoalPreset,
  type LocalDate,
  localDateOf,
  NEW_MEMBER_GOAL,
  type Profile,
  type PutCalculationSettingsRequest,
  type PutDayGoalRequest,
  type PutGoalRequest,
  type PutProfileRequest,
  type PutWeeklyPlanRequest,
  type WeightEntry,
} from "@fitnessflare/schema";
import { alexMe, FIXTURE_TIME, fixtureId } from "@fitnessflare/schema/fixtures";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { markSignedIn } from "../../api/session";
import { strings } from "../../strings";
import { renderAt, type StubAnswer, type StubRequest, stubApi } from "../../test-utils";
import { energyAmount } from "../today/format";

// T1.19's checks: a changed setting changes the breakdown at once, and it is
// the one the day view works out; a preset applies; a weekly plan changes
// Tuesday's goal; and the first-run profile, offered once after signing up.

afterEach(() => {
  cleanup();
  markSignedIn();
});

const T = FIXTURE_TIME;
const P = `/profiles/${alexMe.member.id}`;
const TODAY = localDateOf(new Date());
const g = strings.goals;
const ok = (body: unknown): StubAnswer => ({ status: 200, body });
const METRIC = {
  ...DEFAULT_SETTINGS,
  units: { ...DEFAULT_SETTINGS.units, weight: "kg" as const, height: "cm" as const },
};

const PROFILE: Profile = {
  id: fixtureId(0x90, 1),
  effectiveFrom: "2026-01-01",
  birthDate: "1990-05-01",
  sex: "female",
  heightCm: 168,
  goalWeightKg: null,
  version: 1,
  createdAt: T,
  updatedAt: T,
};
const WEIGHT: WeightEntry = {
  id: fixtureId(0x91, 1),
  localDate: "2026-11-01",
  weightKg: 70,
  loggedAt: T,
  version: 1,
  createdAt: T,
  updatedAt: T,
};
const TRAINING: GoalPreset = {
  id: fixtureId(0x92, 1),
  versionId: fixtureId(0x92, 2),
  effectiveFrom: "2026-11-01",
  name: "Training day",
  values: { ...NEW_MEMBER_GOAL, energy: { kind: "typed", kcal: 2600 } },
  version: 1,
  createdAt: T,
  updatedAt: T,
};
const USUAL: Goal = {
  id: fixtureId(0x93, 1),
  effectiveFrom: TODAY,
  forDate: null,
  presetId: null,
  values: NEW_MEMBER_GOAL,
  version: 3,
  createdAt: T,
  updatedAt: T,
};

/** The day view's goal, worked out as the server does, from the same shared function. */
function dayOf(date: LocalDate, settings: CalculationSettings = DEFAULT_CALCULATION_SETTINGS) {
  const energy = energyTarget({
    day: date,
    birthDate: PROFILE.birthDate,
    sex: PROFILE.sex,
    heightCm: PROFILE.heightCm,
    weightKg: WEIGHT.weightKg,
    bodyFatPercent: null,
    settings,
  });
  const day: DayResponse = {
    date,
    mealTypes: [],
    entries: [],
    water: { entries: [], totalMl: 0, containers: [] },
    totals: {},
    goal: {
      values: NEW_MEMBER_GOAL,
      source: { kind: "usual", since: null },
      energy,
      macros: { protein: 100, carbs: 250, fat: 66.7 },
    },
    customNutrients: [],
  };
  return day;
}

/** No food or weight in the 28 days before today, and no measured resting energy. */
const NO_INPUTS: AdaptiveInputs = {
  window: { days: [], weights: [] },
  measuredResting: null,
  exercise: { activities: [], workouts: [] },
};

/**
 * Enough for the adaptive estimate: 24 days logged at 2,200 kcal, and a
 * weight every third day falling 0.05 kg a day, with a resting energy
 * measured ten days ago.
 */
const ENOUGH_INPUTS: AdaptiveInputs = {
  window: {
    days: Array.from({ length: 24 }, (_, i) => ({ date: addDays(TODAY, -28 + i), kcal: 2200 })),
    weights: Array.from({ length: 9 }, (_, i) => ({
      date: addDays(TODAY, -27 + 3 * i),
      kg: 80 - 0.15 * i,
    })),
  },
  measuredResting: { date: addDays(TODAY, -10), kcal: 1650 },
  exercise: { activities: [], workouts: [] },
};

type Answers = Record<string, StubAnswer | ((r: StubRequest) => StubAnswer)>;
const base = (extra: Answers = {}): Answers => ({
  "GET /me": ok(alexMe),
  [`GET ${P}/settings`]: ok({ settings: METRIC, version: 0 }),
  [`GET ${P}/custom-nutrients`]: ok({ nutrients: [] }),
  [`GET ${P}/days/${TODAY}`]: ok(dayOf(TODAY)),
  [`GET ${P}/goal-presets`]: ok({ presets: [TRAINING] }),
  [`GET ${P}/weekly-plan`]: ok({ plan: null }),
  [`GET ${P}/calculation-settings`]: ok({ calculation: null, inputs: NO_INPUTS }),
  [`GET ${P}/profile`]: ok({ profile: PROFILE }),
  [`GET ${P}/weight-entries`]: ok({ entries: [WEIGHT] }),
  [`GET ${P}/goal`]: ok({ goal: USUAL }),
  ...extra,
});

describe("calculation settings on real data", () => {
  it("changes the breakdown at once, as the day view works it out, and saves from today", async () => {
    const sent: PutCalculationSettingsRequest[] = [];
    stubApi(
      base({
        [`PUT ${P}/calculation-settings`]: ({ body }) => {
          sent.push(body as PutCalculationSettingsRequest);
          return ok({ calculation: null });
        },
      }),
    );
    const { router } = await renderAt("/goals/calculation");
    const kcal = (settings: CalculationSettings) =>
      energyAmount(dayOf(TODAY, settings).goal.energy.target as number, "kcal");

    // As saved: the day view's own number.
    expect((await screen.findAllByText(kcal(DEFAULT_CALCULATION_SETTINGS))).length).toBeGreaterThan(
      0,
    );

    // A more active week: the breakdown follows before anything is saved.
    const active = { ...DEFAULT_CALCULATION_SETTINGS, activity: "very" as const };
    expect(kcal(active)).not.toBe(kcal(DEFAULT_CALCULATION_SETTINGS));
    fireEvent.click(
      screen.getByRole("radio", { name: new RegExp(`^${strings.today.breakdown.levels.very}`) }),
    );
    expect(screen.getAllByText(kcal(active)).length).toBeGreaterThan(0);
    expect(screen.queryByText(kcal(DEFAULT_CALCULATION_SETTINGS))).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: g.calc.save }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({ effectiveFrom: TODAY, settings: { activity: "very" } });
    // No row starts today: a new one does, so the days before keep theirs.
    expect(sent[0]?.version).toBeUndefined();
    await waitFor(() => expect(router.state.location.pathname).toBe("/goals"));
  });
});

describe("Energy you use on real data (T2.21)", () => {
  it("works out the adaptive target from the day's inputs, as the day view does, and saves the choice", async () => {
    const sent: PutCalculationSettingsRequest[] = [];
    stubApi(
      base({
        [`GET ${P}/calculation-settings`]: ok({ calculation: null, inputs: ENOUGH_INPUTS }),
        [`PUT ${P}/calculation-settings`]: ({ body }) => {
          sent.push(body as PutCalculationSettingsRequest);
          return ok({ calculation: null });
        },
      }),
    );
    await renderAt("/goals/calculation");
    const adaptive = { ...DEFAULT_CALCULATION_SETTINGS, expenditure: "adaptive" as const };
    const both = { ...adaptive, measuredResting: true };
    const kcal = (settings: CalculationSettings) =>
      energyAmount(
        energyTarget({
          day: TODAY,
          birthDate: PROFILE.birthDate,
          sex: PROFILE.sex,
          heightCm: PROFILE.heightCm,
          weightKg: WEIGHT.weightKg,
          bodyFatPercent: null,
          settings,
          adaptive: ENOUGH_INPUTS.window,
          measuredResting: ENOUGH_INPUTS.measuredResting,
        }).target as number,
        "kcal",
      );
    expect(kcal(adaptive)).not.toBe(kcal(DEFAULT_CALCULATION_SETTINGS));
    expect(kcal(both)).not.toBe(kcal(adaptive));

    await screen.findAllByText(kcal(DEFAULT_CALCULATION_SETTINGS));
    // The reading is offered with its figure and day before the switch is on.
    expect(
      screen.getByText(
        g.calc.measuredWould(
          energyAmount(1650, "kcal"),
          strings.today.shortDay(ENOUGH_INPUTS.measuredResting?.date as LocalDate),
        ),
      ),
    ).toBeTruthy();

    fireEvent.click(
      screen.getByRole("radio", { name: new RegExp(`^${g.calc.energyUses.adaptive}`) }),
    );
    expect(screen.getByText(g.calc.adaptiveUsing(24, 9))).toBeTruthy();
    expect(screen.getAllByText(kcal(adaptive)).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("switch", { name: g.calc.measured }));
    expect(screen.getAllByText(kcal(both)).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: g.calc.save }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({
      effectiveFrom: TODAY,
      settings: { expenditure: "adaptive", measuredResting: true },
    });
  });

  it("says what is still needed when the 28 days hold too little", async () => {
    stubApi(base());
    await renderAt("/goals/calculation");
    fireEvent.click(
      await screen.findByRole("radio", { name: new RegExp(`^${g.calc.energyUses.adaptive}`) }),
    );
    expect(screen.getAllByText(g.calc.adaptiveNeeds(0, 0)).length).toBeGreaterThan(0);
    expect(screen.getAllByText(g.calc.adaptiveUntil).length).toBeGreaterThan(0);
  });
});

describe("exercise and the weekday shift on real data (T3.25)", () => {
  const RUN_INPUTS: AdaptiveInputs = {
    ...NO_INPUTS,
    exercise: {
      activities: [
        {
          id: fixtureId(0x7e, 1),
          name: "Lunch run",
          sport: "run",
          startedAt: FIXTURE_TIME,
          movingS: 1800,
          energyKcal: null,
          energySource: null,
        },
      ],
      workouts: [],
    },
  };

  it("adds half of today's exercise to the breakdown at once, and saves both parts", async () => {
    const sent: PutCalculationSettingsRequest[] = [];
    stubApi(
      base({
        [`GET ${P}/calculation-settings`]: ok({ calculation: null, inputs: RUN_INPUTS }),
        [`PUT ${P}/calculation-settings`]: ({ body }) => {
          sent.push(body as PutCalculationSettingsRequest);
          return ok({ calculation: null });
        },
      }),
    );
    await renderAt("/goals/calculation");
    const kcal = (settings: CalculationSettings) =>
      energyAmount(
        energyTarget({
          day: TODAY,
          birthDate: PROFILE.birthDate,
          sex: PROFILE.sex,
          heightCm: PROFILE.heightCm,
          weightKg: WEIGHT.weightKg,
          bodyFatPercent: null,
          settings,
          exercise: RUN_INPUTS.exercise,
        }).target as number,
        "kcal",
      );
    const half = { ...DEFAULT_CALCULATION_SETTINGS, exercise: "half" as const };
    expect(kcal(half)).not.toBe(kcal(DEFAULT_CALCULATION_SETTINGS));
    await screen.findAllByText(kcal(DEFAULT_CALCULATION_SETTINGS));

    fireEvent.click(
      screen.getByRole("radio", { name: new RegExp(`^${strings.exerciseEnergy.choices.half}`) }),
    );
    expect(screen.getAllByText(kcal(half)).length).toBeGreaterThan(0);
    expect(screen.getByText(/Lunch run/)).toBeTruthy();

    fireEvent.click(screen.getByRole("switch", { name: strings.exerciseEnergy.daysSwitch }));
    fireEvent.click(screen.getByRole("checkbox", { name: g.weekdays.saturday }));
    fireEvent.click(screen.getByRole("button", { name: strings.exerciseEnergy.helperFill }));

    fireEvent.click(screen.getByRole("button", { name: g.calc.save }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]?.settings).toMatchObject({
      exercise: "half",
      weekdayShift: [-2, -2, -2, -2, -1, 10, -1],
    });
  });
});

describe("Goals on real data", () => {
  it("applies a preset from today, changing the usual goal's row that starts today", async () => {
    const sent: PutGoalRequest[] = [];
    stubApi(
      base({
        [`PUT ${P}/goal`]: ({ body }) => {
          sent.push(body as PutGoalRequest);
          return ok({ goal: USUAL });
        },
      }),
    );
    await renderAt("/goals");
    fireEvent.click(await screen.findByRole("button", { name: g.presets.use }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toEqual({
      id: USUAL.id,
      version: USUAL.version,
      effectiveFrom: TODAY,
      presetId: TRAINING.id,
      values: TRAINING.values,
    });
  });

  it("asks before deleting a preset, then deletes it from today", async () => {
    const deleted: string[] = [];
    stubApi(
      base({
        [`DELETE ${P}/goal-presets/${TRAINING.id}`]: ({ url }) => {
          deleted.push(url.searchParams.get("date") ?? "");
          return { status: 204 };
        },
      }),
    );
    await renderAt("/goals");
    fireEvent.click(
      await screen.findByRole("button", { name: g.presets.deleteTitle(TRAINING.name) }),
    );
    expect(deleted).toEqual([]);
    fireEvent.click(await screen.findByRole("button", { name: g.presets.delete }));
    await waitFor(() => expect(deleted).toEqual([TODAY]));
  });
});

describe("the weekly plan on real data", () => {
  it("gives Tuesday a preset from today", async () => {
    const sent: PutWeeklyPlanRequest[] = [];
    stubApi(
      base({
        [`PUT ${P}/weekly-plan`]: ({ body }) => {
          sent.push(body as PutWeeklyPlanRequest);
          return ok({ plan: null });
        },
      }),
    );
    const { router } = await renderAt("/goals/plan");
    fireEvent.click(await screen.findByRole("switch", { name: g.plan.turnOn }));
    fireEvent.change(screen.getByLabelText(g.weekdays.tuesday), {
      target: { value: TRAINING.id },
    });
    fireEvent.click(screen.getByRole("button", { name: g.plan.save }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({
      effectiveFrom: TODAY,
      startDate: TODAY,
      active: true,
      days: { monday: null, tuesday: TRAINING.id, wednesday: null },
    });
    await waitFor(() => expect(router.state.location.pathname).toBe("/goals"));
  });
});

describe("the goal editor on real data", () => {
  it("opened for one day, saves Just this day as that day's goal", async () => {
    const DAY = "2026-11-24";
    const sent: PutDayGoalRequest[] = [];
    stubApi(
      base({
        [`GET ${P}/days/${DAY}`]: ok(dayOf(DAY)),
        [`GET ${P}/day-goals/${DAY}`]: ok({ goal: null }),
        [`PUT ${P}/day-goals/${DAY}`]: ({ body }) => {
          sent.push(body as PutDayGoalRequest);
          return ok({ goal: null });
        },
      }),
    );
    const { router } = await renderAt(`/goals/edit?date=${DAY}`);
    fireEvent.click(await screen.findByRole("button", { name: g.editor.save }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]?.values).toEqual(NEW_MEMBER_GOAL);
    expect(sent[0]?.version).toBeUndefined();
    await waitFor(() => expect(router.state.location.pathname).toBe("/today"));
    expect(router.state.location.search).toEqual({ date: DAY });
  });
});

describe("the first-run profile on real data", () => {
  it("saves the profile, the weight and the activity, then shows the target the day view would", async () => {
    const order: string[] = [];
    const bodies: Record<string, unknown> = {};
    const record =
      (key: string, answer: (body: unknown) => unknown) =>
      ({ body }: StubRequest): StubAnswer => {
        order.push(key);
        bodies[key] = body;
        return ok(answer(body));
      };
    stubApi(
      base({
        [`GET ${P}/profile`]: ok({ profile: null }),
        [`PUT ${P}/profile`]: record("profile", (body) => ({
          profile: {
            ...PROFILE,
            ...(body as PutProfileRequest),
            version: 1,
            createdAt: T,
            updatedAt: T,
          },
        })),
        [`POST ${P}/weight-entries`]: record("weight", (body) => ({
          entry: { ...WEIGHT, ...(body as object) },
        })),
        [`PUT ${P}/calculation-settings`]: record("calculation", () => ({ calculation: null })),
      }),
    );
    await renderAt("/welcome/profile");
    fireEvent.change(await screen.findByLabelText(g.firstRun.birthDate), {
      target: { value: PROFILE.birthDate },
    });
    fireEvent.click(screen.getByRole("radio", { name: g.firstRun.sexes.female }));
    fireEvent.change(screen.getByLabelText(g.firstRun.height(strings.units.cm)), {
      target: { value: "168" },
    });
    fireEvent.change(screen.getByLabelText(g.firstRun.weight(strings.units.kg)), {
      target: { value: "70" },
    });
    fireEvent.change(screen.getByLabelText(g.firstRun.activity), { target: { value: "active" } });
    fireEvent.click(screen.getByRole("button", { name: g.firstRun.save }));

    const settings = { ...DEFAULT_CALCULATION_SETTINGS, activity: "active" as const };
    const target = dayOf(TODAY, settings).goal.energy.target as number;
    expect(await screen.findByText(g.firstRun.resultIs(energyAmount(target, "kcal")))).toBeTruthy();
    // The profile first: the server checks the settings against the age it gives.
    expect(order).toEqual(["profile", "weight", "calculation"]);
    expect(bodies.profile).toMatchObject({
      effectiveFrom: TODAY,
      birthDate: PROFILE.birthDate,
      sex: "female",
      heightCm: 168,
    });
    expect(bodies.weight).toMatchObject({ localDate: TODAY, weightKg: 70 });
    expect(bodies.calculation).toMatchObject({ effectiveFrom: TODAY, settings });
    expect(screen.getByRole("link", { name: g.firstRun.toToday }).getAttribute("href")).toBe(
      "/today",
    );
  });

  it("opened again with a weight kept, counts that weight when the field is left empty (T1.24)", async () => {
    // Today's "Set up your profile" and Goals' "Add them" lead here; a weight
    // already kept is not asked for again, nor saved twice.
    const posted: unknown[] = [];
    stubApi(
      base({
        [`PUT ${P}/profile`]: ({ body }) =>
          ok({ profile: { ...PROFILE, ...(body as PutProfileRequest) } }),
        [`POST ${P}/weight-entries`]: ({ body }) => {
          posted.push(body);
          return ok({ entry: WEIGHT });
        },
        [`PUT ${P}/calculation-settings`]: () => ok({ calculation: null }),
      }),
    );
    await renderAt("/welcome/profile");
    fireEvent.click(await screen.findByRole("button", { name: g.firstRun.save }));
    const target = dayOf(TODAY).goal.energy.target as number;
    expect(await screen.findByText(g.firstRun.resultIs(energyAmount(target, "kcal")))).toBeTruthy();
    expect(posted).toEqual([]);
  });

  it("under 18, saves the formula offered under 18", async () => {
    let sent: PutCalculationSettingsRequest | null = null;
    stubApi(
      base({
        [`GET ${P}/profile`]: ok({ profile: null }),
        [`PUT ${P}/profile`]: ({ body }) =>
          ok({ profile: { ...PROFILE, ...(body as PutProfileRequest) } }),
        [`PUT ${P}/calculation-settings`]: ({ body }) => {
          sent = body as PutCalculationSettingsRequest;
          return ok({ calculation: null });
        },
      }),
    );
    await renderAt("/welcome/profile");
    const year = Number(TODAY.slice(0, 4)) - 14;
    fireEvent.change(await screen.findByLabelText(g.firstRun.birthDate), {
      target: { value: `${year}-01-01` },
    });
    fireEvent.click(screen.getByRole("button", { name: g.firstRun.save }));
    await waitFor(() => expect(sent).not.toBeNull());
    expect(sent).toMatchObject({ settings: { formula: "oxford", mode: "maintain" } });
  });
});
