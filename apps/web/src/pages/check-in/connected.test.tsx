import {
  addDays,
  type CheckInDayResponse,
  type DayResponse,
  DEFAULT_SETTINGS,
  localDateOf,
  type Measurement,
  type MeasurementCategory,
  NEW_MEMBER_GOAL,
  type Profile,
  type PutSettingsRequest,
  type Settings,
  type WeightEntry,
} from "@fitnessflare/schema";
import { alexMe, FIXTURE_TIME, fixtureId } from "@fitnessflare/schema/fixtures";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { markSignedIn } from "../../api/session";
import { strings } from "../../strings";
import { renderAt, type StubAnswer, type StubRequest, stubApi } from "../../test-utils";

// T2.18's checks on real data: a weight, a waist and a blood pressure are
// logged from Today; an estimate fills body fat; a custom category is made
// and logged; last week's weight is corrected. The phone's check is the
// owner's; these drive the same pages against a stubbed API.

afterEach(() => {
  cleanup();
  markSignedIn();
});

const T = FIXTURE_TIME;
const P = `/profiles/${alexMe.member.id}`;
const TODAY = localDateOf(new Date());
const c = strings.checkIn;
const ok = (body: unknown): StubAnswer => ({ status: 200, body });
type Answers = Record<string, StubAnswer | ((r: StubRequest) => StubAnswer)>;

function weight(n: number, date: string, kg: number): WeightEntry {
  return {
    id: fixtureId(0x80, n),
    localDate: date,
    weightKg: kg,
    loggedAt: T,
    version: 1,
    createdAt: T,
    updatedAt: T,
  };
}

function reading(n: number, kind: string, value: number, fields: Partial<Measurement> = {}) {
  return {
    id: fixtureId(0x81, n),
    localDate: TODAY,
    localTime: null,
    kind,
    value,
    value2: null,
    text: null,
    method: null,
    note: null,
    version: 1,
    createdAt: T,
    updatedAt: T,
    ...fields,
  } satisfies Measurement;
}

function answer(fields: Partial<CheckInDayResponse> = {}): CheckInDayResponse {
  return {
    date: TODAY,
    weight: null,
    lastWeight: null,
    measurements: [],
    last: [],
    categories: [],
    fasts: [],
    openFast: null,
    mood: [],
    mindfulness: [],
    sleep: [],
    photos: [],
    ...fields,
  };
}

function day(): DayResponse {
  return {
    date: TODAY,
    mealTypes: [],
    entries: [],
    water: { entries: [], totalMl: 0, containers: [] },
    totals: {},
    goal: {
      values: NEW_MEMBER_GOAL,
      source: { kind: "usual", since: null },
      energy: {
        age: null,
        under18: false,
        held: [],
        standardFloor: { kcal: 1200, by: "minimum" },
        calculation: { kind: "missing", formula: "mifflin", missing: ["weight"] },
        typed: null,
        target: null,
        setBy: "missing",
      },
      macros: null,
    },
    customNutrients: [],
  } as unknown as DayResponse;
}

const PROFILE: Profile = {
  id: fixtureId(0x82, 1),
  effectiveFrom: "2026-01-01",
  birthDate: "1985-03-14",
  sex: "male",
  heightCm: 180,
  goalWeightKg: null,
  version: 1,
  createdAt: T,
  updatedAt: T,
};

function withCheckIn(change: Partial<Settings["checkIn"]>): Settings {
  return { ...DEFAULT_SETTINGS, checkIn: { ...DEFAULT_SETTINGS.checkIn, ...change } };
}

/** Today with Check-in: the day view, settings, profile and the day's Check-in. */
function today(checkIn: CheckInDayResponse, settings: Settings, more: Answers = {}): Answers {
  return {
    "GET /me": ok(alexMe),
    [`GET ${P}/days/${TODAY}`]: ok(day()),
    [`GET ${P}/settings`]: ok({ settings, version: 2 }),
    [`GET ${P}/foods/recent`]: ok({ foods: [] }),
    [`GET ${P}/profile`]: ok({ profile: PROFILE }),
    [`GET ${P}/check-in/${TODAY}`]: ok(checkIn),
    ...more,
  };
}

/** A row's button: its name, what the day holds, and "Add" said with the thing's name. */
async function addRow(name: string) {
  return await screen.findByRole("button", { name: new RegExp(c.card.addLabel(name)) });
}

async function card() {
  return await screen.findByRole("heading", { name: c.title });
}

describe("Check-in on Today", () => {
  it("logs a weight from the card, in the member's unit, for the day on screen", async () => {
    const sent: unknown[] = [];
    stubApi(
      today(answer({ lastWeight: weight(1, addDays(TODAY, -3), 82) }), DEFAULT_SETTINGS, {
        [`POST ${P}/weight-entries`]: ({ body }) => {
          sent.push(body);
          return { status: 201, body: { entry: weight(2, TODAY, 81) } };
        },
      }),
    );
    await renderAt("/today");
    await card();
    fireEvent.click(await addRow(c.things.weight));
    fireEvent.change(await screen.findByLabelText(c.weight.field("lb")), {
      target: { value: "180" },
    });
    fireEvent.click(screen.getByRole("button", { name: c.sheet.save }));
    await waitFor(() => expect(sent).toHaveLength(1));
    const body = sent[0] as { localDate: string; weightKg: number; id: string };
    expect(body.localDate).toBe(TODAY);
    expect(body.weightKg).toBeCloseTo(81.6466, 3);
  });

  it("saves a waist with the sheet's Save, in centimetres, with an idempotency key", async () => {
    const sent: { body: unknown; key: string | null }[] = [];
    stubApi(
      today(answer(), withCheckIn({ on: ["weight", "measurements"], measurements: ["waist"] }), {
        [`POST ${P}/measurements/days/${TODAY}`]: ({ body, headers }) => {
          sent.push({ body, key: headers.get("Idempotency-Key") });
          return ok({ measurements: [] });
        },
      }),
    );
    await renderAt("/today");
    fireEvent.click(await addRow(c.things.measurements));
    fireEvent.change(await screen.findByLabelText(c.measure.field(c.measurements.waist, "in")), {
      target: { value: "34" },
    });
    fireEvent.click(screen.getByRole("button", { name: c.sheet.save }));
    await waitFor(() => expect(sent).toHaveLength(1));
    const body = sent[0]?.body as { set: { kind: string; value: number }[]; remove: string[] };
    expect(body.set).toHaveLength(1);
    expect(body.set[0]?.kind).toBe("waist");
    expect(body.set[0]?.value).toBeCloseTo(86.36, 6);
    expect(body.remove).toEqual([]);
    expect(sent[0]?.key).toBeTruthy();
  });

  it("logs a blood pressure as one reading with both numbers", async () => {
    const sent: unknown[] = [];
    stubApi(
      today(answer(), withCheckIn({ on: ["weight", "vitals"], vitals: ["bloodPressure"] }), {
        [`POST ${P}/measurements`]: ({ body }) => {
          sent.push(body);
          return { status: 201, body: { measurement: reading(9, "bloodPressure", 118) } };
        },
      }),
    );
    await renderAt("/today");
    fireEvent.click(await addRow(c.things.vitals));
    fireEvent.click(
      await screen.findByRole("button", { name: c.vital.addReadingOf(c.vitals.bloodPressure) }),
    );
    fireEvent.change(await screen.findByLabelText(c.vital.systolic), { target: { value: "118" } });
    fireEvent.change(screen.getByLabelText(c.vital.diastolic), { target: { value: "76" } });
    // A reading on today takes the phone's time now; one minute earlier is always allowed.
    fireEvent.change(screen.getByLabelText(c.vital.time), { target: { value: "00:00" } });
    fireEvent.click(screen.getByRole("button", { name: c.sheet.save }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({
      localDate: TODAY,
      localTime: "00:00",
      kind: "bloodPressure",
      value: 118,
      value2: 76,
    });
  });

  it("fills body fat from an estimate and saves it with its method", async () => {
    const sent: unknown[] = [];
    stubApi(
      today(
        answer({
          weight: weight(3, TODAY, 85),
          measurements: [reading(1, "neck", 39), reading(2, "waist", 92)],
        }),
        withCheckIn({ on: ["measurements"], measurements: ["neck", "waist", "bodyFat"] }),
        {
          [`POST ${P}/measurements/days/${TODAY}`]: ({ body }) => {
            sent.push(body);
            return ok({ measurements: [] });
          },
        },
      ),
    );
    await renderAt("/today");
    fireEvent.click(await screen.findByRole("button", { name: /^Measurements/ }));
    fireEvent.click(await screen.findByRole("button", { name: c.measure.estimate }));
    fireEvent.click(await screen.findByRole("button", { name: c.estimate.useToday }));
    await screen.findByText(c.measure.estimated);
    fireEvent.click(screen.getByRole("button", { name: c.sheet.save }));
    await waitFor(() => expect(sent).toHaveLength(1));
    const set = (sent[0] as { set: { kind: string; value: number; method: string }[] }).set;
    const fat = set.find((item) => item.kind === "bodyFat");
    expect(fat?.method).toBe("hodgdonBeckett");
    expect(fat?.value).toBeGreaterThan(5);
    expect(fat?.value).toBeLessThan(40);
  });
});

describe("the weight history", () => {
  it("corrects last week's weight, naming the version it read", async () => {
    const lastWeek = addDays(TODAY, -7);
    const sent: { path: string; body: unknown }[] = [];
    const entries = [weight(1, TODAY, 80), weight(2, lastWeek, 81)];
    stubApi({
      "GET /me": ok(alexMe),
      [`GET ${P}/settings`]: ok({ settings: DEFAULT_SETTINGS, version: 2 }),
      [`GET ${P}/measurement-categories`]: ok({ categories: [] }),
      [`GET ${P}/weight-entries`]: ok({ entries }),
      [`GET ${P}/profile`]: ok({ profile: PROFILE }),
      [`GET ${P}/check-in/${lastWeek}`]: ok(
        answer({ date: lastWeek, weight: weight(2, lastWeek, 81) }),
      ),
      [`PATCH ${P}/weight-entries/${fixtureId(0x80, 2)}`]: ({ url, body }) => {
        sent.push({ path: url.pathname, body });
        return ok({ entry: { ...weight(2, lastWeek, 80.5), version: 2 } });
      },
    });
    await renderAt("/check-in/weight");
    const rows = await screen.findAllByRole("button", { name: /lb/ });
    // The newest first: last week's is the second row.
    fireEvent.click(rows[1] as HTMLElement);
    const field = await screen.findByLabelText(c.weight.field("lb"));
    expect(screen.getByText(c.weight.earlier)).toBeTruthy();
    fireEvent.change(field, { target: { value: "177.5" } });
    fireEvent.click(screen.getByRole("button", { name: c.sheet.save }));
    await waitFor(() => expect(sent).toHaveLength(1));
    const patch = sent[0]?.body as { version: number; weightKg: number };
    expect(patch.version).toBe(1);
    expect(patch.weightKg).toBeCloseTo(80.5129, 3);
  });
});

describe("Check-in's settings", () => {
  it("turning Measurements on turns on Waist and Body fat, and lists all eight", async () => {
    const sent: PutSettingsRequest[] = [];
    stubApi({
      "GET /me": ok(alexMe),
      [`GET ${P}/settings`]: ok({ settings: DEFAULT_SETTINGS, version: 2 }),
      [`GET ${P}/measurement-categories`]: ok({ categories: [] }),
      [`GET ${P}/profile`]: ok({ profile: PROFILE }),
      [`PUT ${P}/settings`]: ({ body }) => {
        sent.push(body as PutSettingsRequest);
        return ok({ settings: (body as PutSettingsRequest).settings, version: 3 });
      },
    });
    await renderAt("/more/check-in");
    const list = await screen.findByRole("list", { name: c.settings.whatToShow });
    for (const thing of ["fasting", "mood", "mindfulness", "sleep", "photos"] as const) {
      expect(within(list).getByRole("switch", { name: c.things[thing] })).toBeTruthy();
    }
    fireEvent.click(within(list).getByRole("switch", { name: c.things.measurements }));
    fireEvent.click(screen.getByRole("button", { name: c.sheet.save }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]?.version).toBe(2);
    expect(sent[0]?.settings.checkIn.on).toEqual(["weight", "measurements"]);
    expect(sent[0]?.settings.checkIn.measurements).toEqual(["waist", "bodyFat"]);
    // Nothing else in the settings changes.
    expect({ ...sent[0]?.settings, checkIn: undefined }).toEqual({
      ...DEFAULT_SETTINGS,
      checkIn: undefined,
    });
  });

  it("makes a category of the member's own, adds it to the sheet, and logs it from Today", async () => {
    const made: { id: string }[] = [];
    const saved: PutSettingsRequest[] = [];
    let settings: Settings = withCheckIn({ on: ["measurements"] });
    let categories: MeasurementCategory[] = [];
    const logged: unknown[] = [];
    const answers: Answers = {
      "GET /me": ok(alexMe),
      [`GET ${P}/settings`]: () => ok({ settings, version: 2 + saved.length }),
      [`GET ${P}/measurement-categories`]: () => ok({ categories }),
      [`POST ${P}/measurement-categories`]: ({ body }) => {
        const sent = body as { id: string; name: string; unit: string; sort: number };
        made.push(sent);
        const category: MeasurementCategory = {
          id: sent.id,
          kind: `custom:${sent.id}`,
          name: sent.name,
          unit: sent.unit,
          valueType: "number",
          perDay: "one",
          sort: sent.sort,
          archived: false,
          version: 1,
          createdAt: T,
          updatedAt: T,
        };
        categories = [category];
        return { status: 201, body: { category } };
      },
      [`PUT ${P}/settings`]: ({ body }) => {
        saved.push(body as PutSettingsRequest);
        settings = (body as PutSettingsRequest).settings;
        return ok({ settings, version: 2 + saved.length });
      },
    };
    stubApi(answers);
    await renderAt("/more/check-in/categories");
    fireEvent.click(await screen.findByRole("button", { name: c.categories.add }));
    fireEvent.change(await screen.findByLabelText(c.categories.name), {
      target: { value: "Grip" },
    });
    fireEvent.change(screen.getByLabelText(c.categories.unit), { target: { value: "kg" } });
    fireEvent.click(screen.getByRole("button", { name: c.categories.create }));
    await waitFor(() => expect(saved).toHaveLength(1));
    const kind = `custom:${made[0]?.id}`;
    expect(saved[0]?.settings.checkIn.measurements).toEqual([kind]);
    cleanup();

    stubApi({
      ...today(answer({ categories }), settings),
      [`POST ${P}/measurements/days/${TODAY}`]: ({ body }) => {
        logged.push(body);
        return ok({ measurements: [] });
      },
    });
    await renderAt("/today");
    fireEvent.click(await addRow(c.things.measurements));
    fireEvent.change(await screen.findByLabelText(c.measure.field("Grip", "kg")), {
      target: { value: "42.5" },
    });
    fireEvent.click(screen.getByRole("button", { name: c.sheet.save }));
    await waitFor(() => expect(logged).toHaveLength(1));
    expect((logged[0] as { set: unknown[] }).set).toEqual([
      expect.objectContaining({ kind, value: 42.5 }),
    ]);
  });
});
