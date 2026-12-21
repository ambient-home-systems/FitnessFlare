import { env } from "cloudflare:workers";
import {
  addDays,
  DayResponse,
  DEFAULT_CALCULATION_SETTINGS,
  EnergyTrendResponse,
  ErrorBody,
  FastingTrendResponse,
  type GoalValues,
  LIMITS,
  MealTypesResponse,
  MeasurementTrendResponse,
  MindfulnessTrendResponse,
  MoodTrendResponse,
  matchHeader,
  NEW_MEMBER_GOAL,
  NutrientTrendResponse,
  newId,
  readCsv,
  readRow,
  SleepTrendResponse,
  TREND_FILES,
  TREND_SECTIONS,
  type TransferFile,
  type TransferRow,
  type TrendSection,
  TrendsStartResponse,
  WaterTrendResponse,
  WEEKDAYS,
  WeightTrendResponse,
  weekdayOf,
} from "@fitnessflare/schema";
import { beforeAll, describe, expect, it } from "vitest";
import { type Cast, type MemberActorName, seedCast } from "../matrix/cast";
import { asMember } from "../matrix/request";

// T2.8's acceptance checks (Phase 2 plan §12): a day's goal in a range
// equals the day view's goal for that day, across a plan change, a preset
// edit and a one-day goal; a range of ten years answers within the batch
// limits on generated data; each `scope.query()` has its matrix case; a CSV
// download reads back equal through this app's own format, as the importer
// (T2.14) will read it. Each member has a part of its own: the owner's goals
// change, the admin has ten years, the install's owner checks in, and the
// other member logs nothing and must see nothing.

let cast: Cast;
const as = (who: MemberActorName, method: string, path: string, body?: unknown) =>
  asMember(cast[who].email, method, `/profiles/me${path}`, body);

async function read<T>(who: MemberActorName, path: string, schema: { parse: (v: unknown) => T }) {
  const answer = await as(who, "GET", path);
  expect(answer.status, path).toBe(200);
  return schema.parse(await answer.json());
}

const typed = (kcal: number, more: Partial<GoalValues> = {}): GoalValues => ({
  ...NEW_MEMBER_GOAL,
  energy: { kind: "typed", kcal },
  ...more,
});

async function ok(response: Response | Promise<Response>, status = 201) {
  const answer = await response;
  expect(answer.status, await answer.clone().text()).toBe(status);
  return answer;
}

let foodId: string;
let breakfast: string;

async function makeFood(who: MemberActorName) {
  const id = newId();
  await ok(
    as(who, "POST", "/foods", {
      id,
      name: "Porridge oats",
      brand: null,
      barcode: null,
      basis: { amount: 100, unit: "g" },
      nutrients: { energy: 380, protein: 13, carbs: 60, fat: 7, fiber: 10, sodium: 6 },
      portions: [],
      note: null,
      visibility: "private",
      source: "custom",
      sourceId: null,
    }),
  );
  return id;
}

async function mealType(who: MemberActorName) {
  const types = MealTypesResponse.parse(await (await as(who, "GET", "/meal-types")).json());
  return types.mealTypes.find((t) => t.systemKey === "breakfast")?.id ?? "";
}

async function eat(who: MemberActorName, localDate: string, grams: number, food = foodId) {
  await ok(
    as(who, "POST", "/diary-entries", {
      id: newId(),
      localDate,
      mealTypeId: breakfast,
      foodId: food,
      quantity: grams,
      measure: { kind: "unit", unit: "g" },
      note: null,
    }),
  );
}

/** A CSV download's rows, read back through this app's own format. */
async function download<F extends TransferFile>(
  who: MemberActorName,
  section: TrendSection,
  query: string,
): Promise<{ rows: TransferRow<F>[]; answer: Response }> {
  const answer = await as(who, "GET", `/trends/${section}/csv?${query}`);
  expect(answer.status).toBe(200);
  const text = await answer.clone().text();
  const [header, ...records] = readCsv(text);
  const match = matchHeader(TREND_FILES[section] as F, header ?? []);
  expect(match.ok).toBe(true);
  expect(match.unknown).toEqual([]);
  const rows = records.map((cells) => {
    const result = readRow(match as typeof match & { file: F }, cells);
    if (!result.ok) throw new Error(JSON.stringify(result.issues));
    return result.row;
  });
  return { rows, answer };
}

beforeAll(async () => {
  cast = await seedCast("trends");
});

describe("a day's goal in a range", () => {
  const start = "2026-03-02"; // A Monday.
  const days = 35;

  beforeAll(async () => {
    const who = "owner";
    foodId = await makeFood(who);
    breakfast = await mealType(who);
    // A woman of 40, 165 cm, so the usual goal is calculated and follows weight and body fat.
    await ok(
      as(who, "PUT", "/profile", {
        id: newId(),
        effectiveFrom: start,
        birthDate: "1986-02-01",
        sex: "female",
        heightCm: 165,
        goalWeightKg: 60,
      }),
    );
    await ok(as(who, "POST", "/weight-entries", { id: newId(), localDate: start, weightKg: 70 }));
    await ok(
      as(who, "POST", "/weight-entries", {
        id: newId(),
        localDate: addDays(start, 9),
        weightKg: 68.5,
      }),
    );
    // The usual goal: calculated, macros as percentages.
    await ok(
      as(who, "PUT", "/goal", {
        id: newId(),
        effectiveFrom: start,
        presetId: null,
        values: NEW_MEMBER_GOAL,
      }),
    );
    // A preset on Wednesdays from the second week, edited from the fourth.
    const presetId = newId();
    await ok(
      as(who, "PUT", `/goal-presets/${presetId}`, {
        versionId: newId(),
        effectiveFrom: start,
        name: "Long run",
        values: typed(2600, { macroMode: "grams", macros: { protein: 140, carbs: 320, fat: 80 } }),
      }),
    );
    const wednesday = addDays(start, 2);
    const planDays = Object.fromEntries(
      WEEKDAYS.map((d) => [d, d === weekdayOf(wednesday) ? presetId : null]),
    );
    await ok(
      as(who, "PUT", "/weekly-plan", {
        id: newId(),
        effectiveFrom: addDays(start, 7),
        startDate: addDays(start, 7),
        days: planDays,
        active: true,
      }),
    );
    await ok(
      as(who, "PUT", `/goal-presets/${presetId}`, {
        versionId: newId(),
        effectiveFrom: addDays(start, 21),
        name: "Long run",
        values: typed(3000),
      }),
    );
    // The plan turned off from the fifth week.
    await ok(
      as(who, "PUT", "/weekly-plan", {
        id: newId(),
        effectiveFrom: addDays(start, 28),
        startDate: addDays(start, 7),
        days: planDays,
        active: false,
      }),
    );
    // A one-day goal, and calculation settings that change part way.
    await ok(
      as(who, "PUT", `/day-goals/${addDays(start, 12)}`, {
        id: newId(),
        values: typed(1800, { waterMl: 2500, others: [{ key: "fiber", amount: 30 }] }),
      }),
      201,
    );
    await ok(
      as(who, "PUT", "/calculation-settings", {
        id: newId(),
        effectiveFrom: addDays(start, 15),
        settings: { ...DEFAULT_CALCULATION_SETTINGS, activity: "active", mode: "loseGently" },
      }),
    );
    // A body fat part way, before Katch-McArdle is chosen from the sixth week.
    await ok(
      as(who, "POST", "/measurements", {
        id: newId(),
        localDate: addDays(start, 20),
        kind: "bodyFat",
        value: 31,
      }),
    );
    await ok(
      as(who, "PUT", "/calculation-settings", {
        id: newId(),
        effectiveFrom: addDays(start, 30),
        settings: { ...DEFAULT_CALCULATION_SETTINGS, formula: "katch" },
      }),
    );
    // Food every day but the sixth, and water on some.
    for (let i = 0; i < days; i++) {
      if (i === 5) continue;
      await eat(who, addDays(start, i), 50 + i * 10);
      if (i % 3 === 0) {
        await ok(
          as(who, "POST", "/water-entries", {
            id: newId(),
            localDate: addDays(start, i),
            amountMl: 500,
          }),
        );
      }
    }
  });

  it("equals the day view's goal and totals for each day", async () => {
    const to = addDays(start, days - 1);
    const energy = await read(
      "owner",
      `/trends/energy?from=${start}&to=${to}`,
      EnergyTrendResponse,
    );
    expect(energy.days.map((d) => d.date)).not.toContain(addDays(start, 5));
    expect(energy.days).toHaveLength(days - 1);
    const sources = new Set<string>();
    for (const row of energy.days) {
      const view = await read("owner", `/days/${row.date}`, DayResponse);
      sources.add(view.goal.source.kind);
      expect(row.goalKcal, row.date).toBe(view.goal.energy.target);
      expect(row.macroGoals, row.date).toEqual(view.goal.macros);
      expect(row.kcal).toBeCloseTo(view.totals.energy ?? 0, 9);
      expect(row.protein).toBeCloseTo(view.totals.protein ?? 0, 9);
      expect(row.fat).toBeCloseTo(view.totals.fat ?? 0, 9);
    }
    // Every way a day's goal is chosen was met.
    expect([...sources].sort()).toEqual(["day", "usual", "weekly"]);
    // The preset's edit and the plan's end are each seen.
    const goalOn = (i: number) => energy.days.find((d) => d.date === addDays(start, i))?.goalKcal;
    expect(goalOn(9)).toBe(2600);
    expect(goalOn(23)).toBe(3000);
    expect(goalOn(30)).not.toBe(3000);
    expect(goalOn(12)).toBe(1800);
  });

  it("gives one nutrient and water against each day's goal, as Today reads them", async () => {
    const to = addDays(start, days - 1);
    const fibre = await read(
      "owner",
      `/trends/nutrients?from=${start}&to=${to}&nutrient=fiber`,
      NutrientTrendResponse,
    );
    const water = await read("owner", `/trends/water?from=${start}&to=${to}`, WaterTrendResponse);
    for (const row of fibre.days) {
      const view = await read("owner", `/days/${row.date}`, DayResponse);
      expect(row.value).toBeCloseTo(view.totals.fiber ?? 0, 9);
      const goal = view.goal.values.others.find((o) => o.key === "fiber")?.amount ?? null;
      expect(row.goal).toBe(goal);
    }
    expect(fibre.days.find((d) => d.date === addDays(start, 12))?.goal).toBe(30);
    const protein = await read(
      "owner",
      `/trends/nutrients?from=${start}&to=${to}&nutrient=protein`,
      NutrientTrendResponse,
    );
    const view = await read("owner", `/days/${addDays(start, 9)}`, DayResponse);
    expect(protein.days.find((d) => d.date === addDays(start, 9))?.goal).toBe(
      view.goal.macros?.protein,
    );
    for (const row of water.days) {
      const day = await read("owner", `/days/${row.date}`, DayResponse);
      expect(row.ml).toBe(day.water.totalMl);
      expect(row.goalMl).toBe(day.goal.values.waterMl);
    }
    expect(water.days.find((d) => d.date === addDays(start, 12))?.goalMl).toBe(2500);
  });

  it("refuses a nutrient that is not the member's, and a range past ten years or out of order", async () => {
    const theirs = await as("otherMember", "POST", "/custom-nutrients", {
      id: newId(),
      name: "Theirs",
      unit: "mg",
      sort: 0,
    });
    expect(theirs.status).toBe(201);
    const { nutrient } = (await theirs.json()) as { nutrient: { key: string } };
    const refused = await as(
      "owner",
      "GET",
      `/trends/nutrients?from=${start}&to=${start}&nutrient=${nutrient.key}`,
    );
    expect(refused.status).toBe(422);
    expect(ErrorBody.parse(await refused.json()).error.code).toBe("unknown_nutrient");

    const tooLong = addDays(start, LIMITS.trendRangeDays);
    expect((await as("owner", "GET", `/trends/energy?from=${start}&to=${tooLong}`)).status).toBe(
      400,
    );
    const longest = addDays(start, LIMITS.trendRangeDays - 1);
    expect((await as("owner", "GET", `/trends/energy?from=${start}&to=${longest}`)).status).toBe(
      200,
    );
    expect(
      (await as("owner", "GET", `/trends/water?from=${start}&to=${addDays(start, -1)}`)).status,
    ).toBe(400);
  });

  it("gives the weights, the six days before, and the goal weight", async () => {
    const weight = await read(
      "owner",
      `/trends/weight?from=${addDays(start, 3)}&to=${addDays(start, 20)}`,
      WeightTrendResponse,
    );
    expect(weight.days).toEqual([{ date: addDays(start, 9), kg: 68.5 }]);
    expect(weight.leadIn).toEqual([{ date: start, kg: 70 }]);
    expect(weight.goalKg).toBe(60);
  });

  it("downloads the diary for the range, which reads back equal", async () => {
    const to = addDays(start, 6);
    const { rows, answer } = await download<"diary">("owner", "energy", `from=${start}&to=${to}`);
    expect(answer.headers.get("Content-Type")).toBe("text/csv; charset=utf-8");
    expect(answer.headers.get("Content-Disposition")).toBe(
      `attachment; filename="fitnessflare-energy-${start}-to-${to}.csv"`,
    );
    expect(answer.headers.get("Cache-Control")).toBe("no-store");
    expect(rows).toHaveLength(6);
    for (const row of rows) {
      const view = await read("owner", `/days/${row.date}`, DayResponse);
      const [entry] = view.entries;
      expect(row).toMatchObject({
        meal: "Breakfast",
        food: "Porridge oats",
        amount: entry?.quantity,
        unit: "g",
        foodId: null,
        loggedAt: entry?.loggedAt,
      });
      // Full precision: the same numbers the day view gives.
      expect(row.nutrients).toEqual(entry?.totals);
    }
  });
});

describe("a range of ten years", () => {
  const first = "2016-12-12";
  const count = LIMITS.trendRangeDays;
  const last = addDays(first, count - 1);

  beforeAll(async () => {
    // Generated straight into the database: a row a day of food, water,
    // weight, a vital twice, mood, mindfulness and sleep, for ten years.
    const member = cast.admin.id;
    const mealTypeId = await mealType("admin");
    const now = new Date().toISOString();
    const days = `WITH RECURSIVE d(n) AS (SELECT 0 UNION ALL SELECT n + 1 FROM d WHERE n < ${count - 1})`;
    const day = `date('${first}', '+' || n || ' days')`;
    const id = "lower(hex(randomblob(16)))";
    const run = (sql: string, ...values: unknown[]) => env.DB.prepare(sql).bind(...values);
    await env.DB.batch([
      run(
        `${days} INSERT INTO diary_entries (id, member_id, local_date, meal_type_id, sort, quantity, unit_label, factor, name, basis, energy_kcal, protein_g, carbs_g, fat_g, logged_at, created_at, updated_at)
         SELECT ${id}, ?1, ${day}, ?2, 0, 100, 'g', 1, 'Rice', ?3, 1800 + n % 400, 90, 200, 60, ?4, ?4, ?4 FROM d`,
        member,
        mealTypeId,
        JSON.stringify({
          basis: { amount: 100, unit: "g" },
          portions: [],
          nutrients: { energy: 1800, protein: 90, carbs: 200, fat: 60, fiber: 25 },
        }),
        now,
      ),
      run(
        `${days} INSERT INTO water_entries (id, member_id, local_date, amount_ml, logged_at, created_at, updated_at)
         SELECT ${id}, ?1, ${day}, 2000, ?2, ?2, ?2 FROM d`,
        member,
        now,
      ),
      run(
        `${days} INSERT INTO weight_entries (id, member_id, local_date, weight_kg, logged_at, created_at, updated_at)
         SELECT ${id}, ?1, ${day}, 80 - n / 1000.0, ?2, ?2, ?2 FROM d`,
        member,
        now,
      ),
      run(
        `${days}, t(k) AS (SELECT 0 UNION ALL SELECT 1) INSERT INTO measurements (id, member_id, local_date, kind, value, created_at, updated_at)
         SELECT ${id}, ?1, ${day}, 'restingHeartRate', 60 + k * 10, ?2, ?2 FROM d, t`,
        member,
        now,
      ),
      run(
        `${days} INSERT INTO mood_entries (id, member_id, local_date, local_time, mood, energy, tags, created_at, updated_at)
         SELECT ${id}, ?1, ${day}, '08:00', 1 + n % 5, 3, '[]', ?2, ?2 FROM d`,
        member,
        now,
      ),
      run(
        `${days} INSERT INTO mindful_sessions (id, member_id, local_date, local_time, minutes, kind, created_at, updated_at)
         SELECT ${id}, ?1, ${day}, '07:00', 10, 'meditation', ?2, ?2 FROM d`,
        member,
        now,
      ),
      run(
        `${days} INSERT INTO sleep_sessions (id, member_id, local_date, started_at, ended_at, asleep_minutes, created_at, updated_at)
         SELECT ${id}, ?1, ${day}, date(${day}, '-1 day') || 'T23:00:00.000Z', ${day} || 'T07:00:00.000Z', 450, ?2, ?2 FROM d`,
        member,
        now,
      ),
    ]);
  });

  it("answers every section with a row a day", async () => {
    const range = `from=${first}&to=${last}`;
    const energy = await read("admin", `/trends/energy?${range}`, EnergyTrendResponse);
    expect(energy.days).toHaveLength(count);
    expect(energy.days[0]?.goalKcal).toBeNull();
    const nutrients = await read(
      "admin",
      `/trends/nutrients?${range}&nutrient=fiber`,
      NutrientTrendResponse,
    );
    expect(nutrients.days).toHaveLength(count);
    expect(nutrients.days[0]?.value).toBe(25);
    expect((await read("admin", `/trends/water?${range}`, WaterTrendResponse)).days).toHaveLength(
      count,
    );
    expect((await read("admin", `/trends/weight?${range}`, WeightTrendResponse)).days).toHaveLength(
      count,
    );
    const vitals = await read("admin", `/trends/measurements?${range}`, MeasurementTrendResponse);
    expect(vitals.kinds).toEqual(["restingHeartRate"]);
    expect(vitals.rows?.shape).toBe("line");
    expect(vitals.rows?.days).toHaveLength(count);
    expect(vitals.rows?.days[0]).toEqual({
      date: first,
      mean: 65,
      low: 60,
      high: 70,
      count: 2,
      estimated: false,
    });
    const sleep = await read("admin", `/trends/sleep?${range}`, SleepTrendResponse);
    expect(sleep.days).toHaveLength(count);
    expect(sleep.days[0]).toEqual({ date: first, minutes: 450, stages: null });
    expect((await read("admin", `/trends/mood?${range}`, MoodTrendResponse)).days).toHaveLength(
      count,
    );
    expect(
      (await read("admin", `/trends/mindfulness?${range}`, MindfulnessTrendResponse)).days,
    ).toHaveLength(count);
    expect((await read("admin", "/trends", TrendsStartResponse)).first).toBe(first);
  });

  it("downloads ten years a page at a time", async () => {
    const { rows } = await download<"diary">("admin", "energy", `from=${first}&to=${last}`);
    expect(rows).toHaveLength(count);
    expect(count).toBeGreaterThan(LIMITS.csvPageRows * 3);
    // Oldest first, each day once.
    expect(rows[0]?.date).toBe(first);
    expect(rows.at(-1)?.date).toBe(last);
    expect(new Set(rows.map((r) => r.date)).size).toBe(count);
    const measured = await download<"measurements">(
      "admin",
      "measurements",
      `from=${first}&to=${last}`,
    );
    expect(measured.rows).toHaveLength(count * 2);
  });
});

describe("check-in sections", () => {
  const day = "2026-10-05";
  const next = addDays(day, 1);
  let category: string;
  let notes: string;

  beforeAll(async () => {
    const who = "installOwner";
    // An adult, so a body fat may be an estimate (feature spec §22.3).
    await ok(
      as(who, "PUT", "/profile", {
        id: newId(),
        effectiveFrom: "2026-01-01",
        birthDate: "1980-05-05",
        sex: "male",
        heightCm: 180,
        goalWeightKg: null,
      }),
    );
    category = newId();
    await ok(
      as(who, "POST", "/measurement-categories", {
        id: category,
        name: "Grip strength",
        unit: "kg",
        valueType: "number",
        perDay: "many",
        sort: 0,
      }),
    );
    notes = newId();
    await ok(
      as(who, "POST", "/measurement-categories", {
        id: notes,
        name: "How my knee feels",
        unit: "",
        valueType: "text",
        perDay: "many",
        sort: 1,
      }),
    );
    const reading = (localDate: string, kind: string, more: Record<string, unknown>) =>
      ok(as(who, "POST", "/measurements", { id: newId(), localDate, kind, ...more }));
    await reading(day, "bloodPressure", { value: 120, value2: 80, localTime: "07:00" });
    await reading(day, "bloodPressure", { value: 130, value2: 84, localTime: "19:00" });
    await reading(day, "bodyFat", { value: 24.5, method: "deurenberg" });
    await reading(next, "bodyFat", { value: 24.1 });
    await reading(day, "waist", { value: 81.25, note: "=after lunch" });
    await reading(day, `custom:${category}`, { value: 41 });
    await reading(day, `custom:${category}`, { value: 45 });
    await reading(day, `custom:${notes}`, { text: "Stiff, better by noon", localTime: "09:00" });
    await reading(next, `custom:${notes}`, { text: "Fine" });

    await ok(
      as(who, "POST", "/sleep-sessions", {
        id: newId(),
        localDate: day,
        startedAt: `${addDays(day, -1)}T22:30:00.000Z`,
        endedAt: `${day}T06:45:00.000Z`,
        asleepMinutes: 460,
        awakeMinutes: 35,
        lightMinutes: 250,
        deepMinutes: 90,
        remMinutes: 120,
        stages: [{ stage: "light", startedAt: `${addDays(day, -1)}T22:40:00.000Z`, minutes: 60 }],
        note: "Late night",
      }),
    );
    await ok(
      as(who, "POST", "/sleep-sessions", {
        id: newId(),
        localDate: day,
        startedAt: `${day}T13:00:00.000Z`,
        endedAt: `${day}T13:25:30.000Z`,
      }),
    );
    for (const [time, mood, energy] of [
      ["08:00", 4, 3],
      ["20:00", 3, null],
    ] as const) {
      await ok(
        as(who, "POST", "/mood-entries", {
          id: newId(),
          localDate: day,
          localTime: time,
          mood,
          energy,
          tags: ["work"],
        }),
      );
    }
    await ok(
      as(who, "POST", "/mood-entries", {
        id: newId(),
        localDate: next,
        localTime: "09:00",
        note: "Just a note",
      }),
    );
    await ok(
      as(who, "POST", "/mindful-sessions", {
        id: newId(),
        localDate: day,
        localTime: "07:30",
        minutes: 12.5,
        kind: "breathing",
      }),
    );
    await ok(
      as(who, "POST", "/mindful-sessions", {
        id: newId(),
        localDate: day,
        localTime: "21:00",
        minutes: 10,
        kind: "meditation",
        note: "Body scan",
      }),
    );
    // A fast that started the day before and ended on the day, and one still open.
    await ok(
      as(who, "POST", "/fasts", {
        id: newId(),
        localDate: addDays(day, -1),
        startedAt: `${addDays(day, -1)}T20:00:00.000Z`,
        endedAt: `${day}T12:30:00.000Z`,
        targetHours: 16,
      }),
    );
  });

  const range = `from=${day}&to=${next}`;

  it("gives a kind's day: means, the pair, estimates hollow, a text category's words", async () => {
    const pick = (kind: string) =>
      read("installOwner", `/trends/measurements?${range}&kind=${kind}`, MeasurementTrendResponse);
    const all = await read(
      "installOwner",
      `/trends/measurements?${range}`,
      MeasurementTrendResponse,
    );
    expect(all.kinds).toEqual([
      "waist",
      "bodyFat",
      "bloodPressure",
      `custom:${category}`,
      `custom:${notes}`,
    ]);
    expect(all.kind).toBe("waist");
    expect((await pick("bloodPressure")).rows).toEqual({
      shape: "pair",
      days: [{ date: day, systolic: 125, diastolic: 82, count: 2 }],
    });
    expect((await pick("bodyFat")).rows).toEqual({
      shape: "line",
      days: [
        { date: day, mean: 24.5, low: 24.5, high: 24.5, count: 1, estimated: true },
        { date: next, mean: 24.1, low: 24.1, high: 24.1, count: 1, estimated: false },
      ],
    });
    expect((await pick(`custom:${category}`)).rows).toEqual({
      shape: "line",
      days: [{ date: day, mean: 43, low: 41, high: 45, count: 2, estimated: false }],
    });
    expect((await pick(`custom:${notes}`)).rows).toEqual({
      shape: "text",
      days: [
        { date: day, texts: ["Stiff, better by noon"] },
        { date: next, texts: ["Fine"] },
      ],
    });
    // A kind with nothing in the range has no days; another member's category is refused.
    expect((await pick("neck")).rows).toEqual({ shape: "line", days: [] });
    const theirs = newId();
    await ok(
      as("otherMember", "POST", "/measurement-categories", {
        id: theirs,
        name: "Theirs",
        unit: "",
        valueType: "number",
        perDay: "one",
        sort: 0,
      }),
    );
    const refused = await as(
      "installOwner",
      "GET",
      `/trends/measurements?${range}&kind=custom:${theirs}`,
    );
    expect(refused.status).toBe(422);
  });

  it("gives sleep, mood, mindfulness and fasting by day", async () => {
    const sleep = await read("installOwner", `/trends/sleep?${range}`, SleepTrendResponse);
    // 460 asleep, and a nap of 25.5 minutes with no summary counted by its length.
    expect(sleep.days).toEqual([
      { date: day, minutes: 485.5, stages: { awake: 35, light: 250, deep: 90, rem: 120 } },
    ]);
    const mood = await read("installOwner", `/trends/mood?${range}`, MoodTrendResponse);
    // A note alone is no mood and no energy: that day is a gap.
    expect(mood.days).toEqual([{ date: day, mood: 3.5, energy: 3 }]);
    const mindful = await read(
      "installOwner",
      `/trends/mindfulness?${range}`,
      MindfulnessTrendResponse,
    );
    expect(mindful.days).toEqual([{ date: day, minutes: 22.5 }]);
    const fasting = await read("installOwner", `/trends/fasting?${range}`, FastingTrendResponse);
    expect(fasting.days).toMatchObject([{ date: day, minutes: 990, targetMinutes: 960 }]);
    // Before the day it ended, the fast is not in the range.
    const before = await read(
      "installOwner",
      `/trends/fasting?from=${addDays(day, -1)}&to=${addDays(day, -1)}`,
      FastingTrendResponse,
    );
    expect(before.days).toEqual([]);
  });

  it("gives a night with minutes asleep and awake but no stages as a total alone", async () => {
    const later = addDays(day, 3);
    await ok(
      as("installOwner", "POST", "/sleep-sessions", {
        id: newId(),
        localDate: later,
        startedAt: `${addDays(later, -1)}T22:45:00.000Z`,
        endedAt: `${later}T06:30:00.000Z`,
        asleepMinutes: 450,
        awakeMinutes: 15,
      }),
    );
    const sleep = await read(
      "installOwner",
      `/trends/sleep?from=${later}&to=${later}`,
      SleepTrendResponse,
    );
    expect(sleep.days).toEqual([{ date: later, minutes: 450, stages: null }]);
  });

  it("downloads each check-in file, which reads back equal", async () => {
    const sleep = await download<"sleep">("installOwner", "sleep", range);
    expect(sleep.rows).toHaveLength(2);
    expect(sleep.rows.find((r) => r.note === "Late night")).toEqual({
      date: day,
      startedAt: `${addDays(day, -1)}T22:30:00.000Z`,
      endedAt: `${day}T06:45:00.000Z`,
      asleepMinutes: 460,
      awakeMinutes: 35,
      lightMinutes: 250,
      deepMinutes: 90,
      remMinutes: 120,
      stages: [{ stage: "light", startedAt: `${addDays(day, -1)}T22:40:00.000Z`, minutes: 60 }],
      note: "Late night",
    });
    const mood = await download<"mood">("installOwner", "mood", range);
    expect(mood.rows).toEqual([
      { date: day, time: "08:00", mood: 4, energy: 3, tags: ["work"], note: null },
      { date: day, time: "20:00", mood: 3, energy: null, tags: ["work"], note: null },
      { date: next, time: "09:00", mood: null, energy: null, tags: null, note: "Just a note" },
    ]);
    const mindful = await download<"mindfulness">("installOwner", "mindfulness", range);
    expect(mindful.rows.map((r) => [r.minutes, r.kind, r.note]).sort()).toEqual(
      [
        [10, "meditation", "Body scan"],
        [12.5, "breathing", null],
      ].sort(),
    );
    const fasts = await download<"fasts">(
      "installOwner",
      "fasting",
      `from=${addDays(day, -1)}&to=${day}`,
    );
    expect(fasts.rows).toEqual([
      {
        date: addDays(day, -1),
        startedAt: `${addDays(day, -1)}T20:00:00.000Z`,
        endedAt: `${day}T12:30:00.000Z`,
        targetHours: 16,
        note: null,
      },
    ]);
    const measured = await download<"measurements">("installOwner", "measurements", range);
    expect(measured.rows).toHaveLength(9);
    // A note that looks like a formula is guarded in the file and read back as typed.
    expect(measured.rows.find((r) => r.kind === "waist")).toEqual({
      date: day,
      time: null,
      kind: "waist",
      category: null,
      unit: "cm",
      value: 81.25,
      value2: null,
      text: null,
      method: null,
      note: "=after lunch",
    });
    expect(measured.rows.find((r) => r.kind === "bodyFat" && r.date === day)?.method).toBe(
      "deurenberg",
    );
    expect(
      measured.rows.filter((r) => r.category === "How my knee feels").map((r) => [r.unit, r.text]),
    ).toEqual([
      [null, "Stiff, better by noon"],
      [null, "Fine"],
    ]);
    const one = await download<"measurements">(
      "installOwner",
      "measurements",
      `${range}&kind=bloodPressure`,
    );
    expect(one.rows.map((r) => [r.value, r.value2])).toEqual(
      expect.arrayContaining([
        [120, 80],
        [130, 84],
      ]),
    );
    expect(one.rows).toHaveLength(2);
  });
});

describe("the matrix cases of each scope.query()", () => {
  // Every section's aggregate is a scope.query(); another member reading the
  // same days through their own profile gets none of the rows the others
  // logged above, in any section or download.
  it("gives another member nothing of anyone else's, in any section or download", async () => {
    const ranges = [
      "from=2016-12-12&to=2026-12-11",
      "from=2026-03-02&to=2026-04-05",
      "from=2026-10-04&to=2026-10-06",
    ];
    for (const range of ranges) {
      for (const section of TREND_SECTIONS) {
        const extra = section === "nutrients" ? "&nutrient=energy" : "";
        const answer = await as("otherMember", "GET", `/trends/${section}?${range}${extra}`);
        expect(answer.status, section).toBe(200);
        const body = (await answer.json()) as {
          days?: unknown[];
          kinds?: unknown[];
          leadIn?: unknown[];
        };
        if (section === "measurements") expect(body.kinds, section).toEqual([]);
        else expect(body.days, section).toEqual([]);
        if (section === "weight") expect(body.leadIn).toEqual([]);
        const csv = await (
          await as("otherMember", "GET", `/trends/${section}/csv?${range}`)
        ).text();
        expect(readCsv(csv), section).toHaveLength(1);
      }
    }
    expect((await read("otherMember", "/trends", TrendsStartResponse)).first).toBeNull();
  });
});
