import {
  type CustomNutrient,
  coach,
  type DayGoal,
  type DayResponse,
  type EnergyTarget,
  type LocalDate,
  NUTRIENTS,
  type NutrientAmounts,
  type NutrientKey,
  type RecentLog,
  type WaterContainer as ServerContainer,
  type DiaryEntry as ServerEntry,
  type Settings,
} from "@fitnessflare/schema";
import { dayAmounts, entryCount } from "./reading";
import {
  type Breakdown,
  type CoachFinding,
  type DiaryEntry,
  type DiaryItem,
  type FoodSnapshot,
  MACROS,
  type MealSection,
  type NutrientSetting,
  type TodayDay,
  type WaterContainer,
} from "./types";

/*
 * The day view, as Today draws it (T1.15): `GET /days/:date` and the
 * member's settings mapped to `TodayDay`, the shape T1.2 drew from fixtures.
 * Every amount stays in its stored unit.
 */

/** A food as the coach and the entry sheet read it. */
export type RecentFood = { food: FoodSnapshot; quantity: number; measure: DiaryEntry["measure"] };

export function entryOf(entry: ServerEntry): DiaryEntry {
  return {
    id: entry.id,
    version: entry.version,
    foodId: entry.foodId,
    food: {
      name: entry.name,
      brand: entry.brand,
      basis: entry.snapshot.basis,
      nutrients: entry.snapshot.nutrients,
      portions: entry.snapshot.portions,
    },
    quantity: entry.quantity,
    measure: entry.measure,
    note: entry.note,
  };
}

/**
 * One card per meal type the member has not hidden, in their order, and a
 * hidden one that has entries on the day (feature spec §3.4). A logged meal's
 * entries are one row, where its first entry is.
 */
export function mealsOf(day: Pick<DayResponse, "mealTypes" | "entries">): MealSection[] {
  const types = [...day.mealTypes].sort((a, b) => a.sort - b.sort);
  return types
    .filter((type) => !type.hidden || day.entries.some((entry) => entry.mealTypeId === type.id))
    .map((type) => {
      const items: DiaryItem[] = [];
      const groups = new Map<string, Extract<DiaryItem, { kind: "meal" }>>();
      const entries = day.entries
        .filter((entry) => entry.mealTypeId === type.id)
        .sort((a, b) => a.sort - b.sort || a.loggedAt.localeCompare(b.loggedAt));
      for (const entry of entries) {
        if (entry.mealLogId === null) {
          items.push({ kind: "entry", entry: entryOf(entry) });
          continue;
        }
        const group = groups.get(entry.mealLogId);
        if (group) {
          group.entries.push(entryOf(entry));
          continue;
        }
        const made: Extract<DiaryItem, { kind: "meal" }> = {
          kind: "meal",
          id: entry.mealLogId,
          name: entry.meal?.name ?? entry.name,
          entries: [entryOf(entry)],
        };
        groups.set(entry.mealLogId, made);
        items.push(made);
      }
      return { id: type.id, name: type.name, items };
    });
}

/** Every nutrient, the member's own after the built-in ones, each with its direction. */
export function nutrientSettings(
  settings: Settings,
  custom: readonly CustomNutrient[],
): NutrientSetting[] {
  const builtIn = NUTRIENTS.map(
    (n): NutrientSetting => ({
      key: n.key,
      unit: n.unit,
      direction: settings.directions[n.key] ?? n.direction,
      group: n.group,
    }),
  );
  const own = [...custom]
    .sort((a, b) => a.sort - b.sort)
    .map(
      (n): NutrientSetting => ({
        key: n.key as NutrientKey,
        name: n.name,
        unit: n.unit,
        // A custom nutrient is something to reach until the member says otherwise (Default).
        direction: settings.directions[n.key] ?? "minimum",
        group: "custom",
      }),
    );
  return [...builtIn, ...own];
}

/** The day's goal for every nutrient but energy, in its own unit: the macros in grams. */
export function goalsOf(goal: DayGoal): NutrientAmounts {
  const out: NutrientAmounts = {};
  if (goal.macros) {
    out.protein = goal.macros.protein;
    out.carbs = goal.macros.carbs;
    out.fat = goal.macros.fat;
  }
  for (const { key, amount } of goal.values.others) out[key as NutrientKey] = amount;
  return out;
}

/**
 * "How today's target is worked out" (feature spec §11.5), from the shared
 * function's answer, or null with no calculation to show. A goal typed for
 * the day, the week's preset or the usual goal set it in place of the
 * calculation only when its energy was typed.
 */
export function breakdownOf(goal: DayGoal, day: LocalDate): Breakdown | null {
  const typed = goal.values.energy.kind === "typed";
  const source: Breakdown["source"] = !typed
    ? { kind: "calculated" }
    : goal.source.kind === "day"
      ? { kind: "day" }
      : goal.source.kind === "weekly"
        ? { kind: "weekly", preset: goal.source.name }
        : { kind: "typed" };
  return breakdownFrom(goal.energy, day, source);
}

/**
 * The breakdown of any answer of the shared function, with what set the
 * target: Today's, from the day view, and calculation settings', worked out
 * live on the phone (T1.19). Null with no calculation to show.
 */
export function breakdownFrom(
  energy: EnergyTarget,
  /** The day the target is for: the adaptive estimate reads the 28 days before it. */
  day: LocalDate,
  source: Breakdown["source"] = { kind: "calculated" },
): Breakdown | null {
  const calculation = energy.calculation;
  if (calculation.kind !== "calculated") return null;
  return {
    source,
    resting: {
      formula: calculation.resting.formula,
      weightKg: calculation.resting.weightKg,
      heightCm: calculation.resting.heightCm,
      age: calculation.resting.age,
      kcal: calculation.resting.kcal,
    },
    activity: calculation.activity,
    goal: {
      mode: calculation.goal.mode,
      percent: calculation.goal.percent,
      kcal: calculation.goal.kcal,
    },
    floor: calculation.floor.moved,
    calculated: calculation.calculated,
    ...expenditureOf(calculation.adaptive, day),
    ...measuredOf(calculation.resting.measured),
  };
}

type Calculated = Extract<EnergyTarget["calculation"], { kind: "calculated" }>;

/**
 * The adaptive estimate's lines (§33.2), when it is chosen. The screen words
 * the trend as a change, negative when weight is lost; the estimate counts it
 * as energy the body gave, positive then. The figures are the same.
 */
function expenditureOf(
  adaptive: Calculated["adaptive"],
  day: LocalDate,
): Pick<Breakdown, "expenditure"> {
  if (adaptive === null) return {};
  if (adaptive.kind === "notEnough") {
    return { expenditure: { kind: "notEnough", have: adaptive.have } };
  }
  return {
    expenditure: {
      kind: "estimate",
      have: adaptive.have,
      before: day,
      meanKcal: adaptive.meanKcal,
      kgPerWeek: adaptive.kgPerWeek,
      trendKcal: -adaptive.trendKcal,
      estimateKcal: adaptive.estimateKcal,
      usedKcal: adaptive.usedKcal,
      share: adaptive.share,
      held: adaptive.held,
    },
  };
}

/** A measured resting energy's line (§33.3), when the switch is on. */
function measuredOf(measured: Calculated["resting"]["measured"]): Pick<Breakdown, "measured"> {
  if (measured === null) return {};
  if (measured.kind === "used") return { measured };
  return {
    measured: measured.date === null ? { kind: "none" } : { kind: "ranOut", date: measured.date },
  };
}

function containerOf(container: ServerContainer): WaterContainer {
  return {
    id: container.id,
    name: container.name,
    sizeMl: container.volumeMl,
    countsAs: container.hydrationFactor,
  };
}

/** The nutrients on Today's card beyond energy, the macros first, each with its direction: what the coach looks at. */
function coachShown(nutrients: readonly NutrientSetting[], shown: readonly NutrientKey[]) {
  return [...MACROS, ...shown].flatMap((key) => {
    const setting = nutrients.find((n) => n.key === key);
    return setting ? [{ key, direction: setting.direction }] : [];
  });
}

/** The coach's finding for a day as Today draws it (feature spec §3.3). */
export function coachFor(
  day: Omit<TodayDay, "coach">,
  recent: readonly RecentLog<FoodSnapshot>[],
): CoachFinding | null {
  return coach({
    date: day.date,
    today: day.today,
    entries: entryCount(day.meals),
    eaten: dayAmounts(day.meals),
    target: day.target,
    goals: day.goals,
    shown: coachShown(day.nutrients, day.shown),
    recent,
  });
}

/** Recent foods, as the coach reads them: each at the amount last logged. */
export function recentOf(
  foods: readonly {
    food: FoodSnapshot & Record<string, unknown>;
    last: { quantity: number; measure: DiaryEntry["measure"] };
  }[],
): RecentFood[] {
  return foods.map(({ food, last }) => ({
    food: {
      name: food.name,
      brand: food.brand,
      basis: food.basis,
      nutrients: food.nutrients,
      portions: food.portions,
    },
    quantity: last.quantity,
    measure: last.measure,
  }));
}

/** Today's whole shape, from the day view, the member's settings and recent foods. */
export function todayDay(input: {
  day: DayResponse;
  settings: Settings;
  /** The phone's today, in the member's calendar. */
  today: LocalDate;
  timeZone: string;
  recent: readonly RecentFood[];
}): TodayDay {
  const { day, settings } = input;
  const nutrients = nutrientSettings(settings, day.customNutrients);
  const known = new Set(nutrients.map((n) => n.key));
  const macros = new Set<string>(["energy", ...MACROS]);
  const containers = [...day.water.containers].sort((a, b) => a.sort - b.sort);
  const names = new Map(containers.map((c) => [c.id, c.name]));
  const shape: Omit<TodayDay, "coach"> = {
    date: day.date,
    today: input.today,
    timeZone: input.timeZone,
    units: settings.units,
    meals: mealsOf(day),
    water: {
      entries: [...day.water.entries]
        .sort((a, b) => a.loggedAt.localeCompare(b.loggedAt))
        .map((entry) => ({
          id: entry.id,
          loggedAt: entry.loggedAt,
          amountMl: entry.amountMl,
          container: entry.containerId ? (names.get(entry.containerId) ?? null) : null,
        })),
      goalMl: day.goal.values.waterMl,
      containers: containers.map(containerOf),
    },
    target: day.goal.energy.target,
    goals: goalsOf(day.goal),
    nutrients,
    // Cast: the settings type a key as a checked string; a key kept here is one of `nutrients`.
    shown: settings.shown.filter(
      (key) => known.has(key as NutrientKey) && !macros.has(key),
    ) as NutrientKey[],
    breakdown: breakdownOf(day.goal, day.date),
  };
  return { ...shape, coach: coachFor(shape, input.recent) };
}
