import {
  addDays,
  convert,
  type GoalDirection,
  type LocalDate,
  type NutrientAmounts,
  type NutrientKey,
} from "@fitnessflare/schema";
import {
  type DiaryEntry,
  type DiaryItem,
  type FoodSnapshot,
  MASS_UNITS,
  type MealSection,
  type Measure,
  VOLUME_UNITS,
  type WaterContainer,
  type WaterUnit,
} from "./types";

/*
 * The arithmetic behind Today, kept out of the components so it can be tested
 * on its own: what an entry comes to, the day's totals, and how an amount
 * reads against its goal (feature spec §1.3 and §1.4).
 */

/** How close to a target counts as on it, either way (feature spec §1.4, Default). */
export const ON_TARGET_SHARE = 0.05;

/** One of `measure`, in the food's basis unit: grams, millilitres, or a count. */
export function measureSize(food: FoodSnapshot, measure: Measure): number {
  if (measure.kind === "portion") {
    return food.portions.find((portion) => portion.id === measure.id)?.size ?? Number.NaN;
  }
  if (measure.kind === "count" || food.basis.unit === "count") {
    return 1;
  }
  if (food.basis.unit === "g") {
    return (MASS_UNITS as readonly string[]).includes(measure.unit)
      ? convert(1, measure.unit as "g" | "oz", "g")
      : Number.NaN;
  }
  return (VOLUME_UNITS as readonly string[]).includes(measure.unit)
    ? convert(1, measure.unit as (typeof VOLUME_UNITS)[number], "ml")
    : Number.NaN;
}

/**
 * What `quantity` of `measure` of a food comes to, from the food as it was
 * logged. A nutrient the food does not state stays unknown.
 */
export function amountsOf(food: FoodSnapshot, quantity: number, measure: Measure): NutrientAmounts {
  const share = (quantity * measureSize(food, measure)) / food.basis.amount;
  const out: NutrientAmounts = {};
  if (!Number.isFinite(share) || share < 0) {
    return out;
  }
  for (const [key, value] of Object.entries(food.nutrients) as [NutrientKey, number][]) {
    out[key] = value * share;
  }
  return out;
}

/** An entry's nutrients, from its own snapshot. */
export function entryAmounts(entry: DiaryEntry): NutrientAmounts {
  return amountsOf(entry.food, entry.quantity, entry.measure);
}

/**
 * The sum of several sets of amounts. A total adds the amounts that are
 * known; a nutrient no entry states stays unknown, not zero.
 */
export function addAmounts(list: NutrientAmounts[]): NutrientAmounts {
  const out: NutrientAmounts = {};
  for (const amounts of list) {
    for (const [key, value] of Object.entries(amounts) as [NutrientKey, number][]) {
      out[key] = (out[key] ?? 0) + value;
    }
  }
  return out;
}

export function itemEntries(item: DiaryItem): DiaryEntry[] {
  return item.kind === "entry" ? [item.entry] : item.entries;
}

export function itemAmounts(item: DiaryItem): NutrientAmounts {
  return addAmounts(itemEntries(item).map(entryAmounts));
}

export function mealAmounts(meal: MealSection): NutrientAmounts {
  return addAmounts(meal.items.map(itemAmounts));
}

export function dayAmounts(meals: MealSection[]): NutrientAmounts {
  return addAmounts(meals.map(mealAmounts));
}

export function entryCount(meals: MealSection[]): number {
  return meals.reduce(
    (count, meal) => count + meal.items.reduce((sum, item) => sum + itemEntries(item).length, 0),
    0,
  );
}

/** Every entry of the day, a logged meal's included. */
export function findEntry(meals: MealSection[], id: string): DiaryEntry | undefined {
  for (const meal of meals) {
    for (const item of meal.items) {
      const found = itemEntries(item).find((entry) => entry.id === id);
      if (found) return found;
    }
  }
  return undefined;
}

/** The meal type an entry is logged to. */
export function mealOf(meals: MealSection[], id: string): MealSection | undefined {
  return meals.find((meal) =>
    meal.items.some((item) => itemEntries(item).some((e) => e.id === id)),
  );
}

/** What a food can be logged in: its portions, then its basis unit and the others of its kind. */
export function measuresFor(food: FoodSnapshot): Measure[] {
  const portions = food.portions.map((portion): Measure => ({ kind: "portion", id: portion.id }));
  if (food.basis.unit === "count") {
    return [{ kind: "count" }, ...portions];
  }
  const units = food.basis.unit === "g" ? MASS_UNITS : VOLUME_UNITS;
  return [...portions, ...units.map((unit): Measure => ({ kind: "unit", unit }))];
}

/** A measure as a string for a select's value, and back. */
export function measureKey(measure: Measure): string {
  return measure.kind === "unit"
    ? `unit:${measure.unit}`
    : measure.kind === "portion"
      ? `portion:${measure.id}`
      : "count";
}

export function measureFromKey(key: string, food: FoodSnapshot): Measure {
  return (
    measuresFor(food).find((measure) => measureKey(measure) === key) ??
    measuresFor(food)[0] ?? { kind: "count" }
  );
}

/** How an amount reads against its goal (feature spec §1.4). `by` is how far from the goal, never negative. */
export type Reading =
  | { state: "toGo"; by: number }
  | { state: "reached"; by: number }
  | { state: "underLimit"; by: number }
  | { state: "atLimit"; by: 0 }
  | { state: "overLimit"; by: number }
  | { state: "left"; by: number }
  | { state: "onTarget"; by: number }
  | { state: "overTarget"; by: number };

export function readGoal(eaten: number, goal: number, direction: GoalDirection): Reading {
  const gap = goal - eaten;
  if (direction === "minimum") {
    return gap > 0 ? { state: "toGo", by: gap } : { state: "reached", by: -gap };
  }
  if (direction === "maximum") {
    if (gap > 0) return { state: "underLimit", by: gap };
    if (gap === 0) return { state: "atLimit", by: 0 };
    return { state: "overLimit", by: -gap };
  }
  if (Math.abs(gap) <= goal * ON_TARGET_SHARE) {
    return { state: "onTarget", by: Math.abs(gap) };
  }
  return gap > 0 ? { state: "left", by: gap } : { state: "overTarget", by: -gap };
}

/** Whether a reading should catch the eye: over a limit or a target. Said in words as well. */
export function isOver(reading: Reading): boolean {
  return reading.state === "overLimit" || reading.state === "overTarget";
}

/** The share of a bar's track a reading fills: never past the end. */
export function barShare(eaten: number, goal: number): number {
  if (!(goal > 0)) return 0;
  return Math.min(Math.max(eaten / goal, 0), 1);
}

/**
 * The energy ring (feature spec §3.2): left while the target is not passed,
 * the arc as full as the food makes it; once passed, full, with a second arc
 * for the amount over, at most one more turn.
 */
export type Ring =
  | { state: "left"; value: number; arc: number }
  | { state: "over"; value: number; arc: 1; overArc: number };

export function ringOf(eaten: number, target: number): Ring {
  if (eaten <= target) {
    return { state: "left", value: target - eaten, arc: barShare(eaten, target) };
  }
  const over = eaten - target;
  return {
    state: "over",
    value: over,
    arc: 1,
    overArc: target > 0 ? Math.min(over / target, 1) : 1,
  };
}

/** Which word the title is (feature spec §3.1). */
export type DayName = "today" | "yesterday" | "tomorrow" | "weekday";

export function dayName(date: LocalDate, today: LocalDate): DayName {
  if (date === today) return "today";
  if (date === addDays(today, -1)) return "yesterday";
  if (date === addDays(today, 1)) return "tomorrow";
  return "weekday";
}

/** Whether the day is before, on or after the phone's today. */
export function tense(date: LocalDate, today: LocalDate): "past" | "present" | "future" {
  return date < today ? "past" : date > today ? "future" : "present";
}

/** The built-in water button for a member with no container (feature spec §3.6). */
export const BUILT_IN_WATER: Record<"us" | "metric", WaterContainer> = {
  us: { id: "built-in", name: "", sizeMl: convert(8, "floz", "ml"), countsAs: 1 },
  metric: { id: "built-in", name: "", sizeMl: 250, countsAs: 1 },
};

/** The quick-add buttons: the first three containers, or the built-in one; and whether more wait under "More". */
export function waterButtons(
  containers: WaterContainer[],
  unit: WaterUnit,
): { buttons: WaterContainer[]; more: WaterContainer[] } {
  if (containers.length === 0) {
    return { buttons: [BUILT_IN_WATER[unit === "floz" ? "us" : "metric"]], more: [] };
  }
  return { buttons: containers.slice(0, 3), more: containers.slice(3) };
}
