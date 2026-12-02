import {
  addDays,
  convert,
  customNutrientKey,
  type LocalDate,
  NUTRIENTS,
  type NutrientAmounts,
  type NutrientKey,
} from "@fitnessflare/schema";
import { alex, fixtureId } from "@fitnessflare/schema/fixtures";
import { dayAmounts } from "../pages/today/reading";
import type {
  Breakdown,
  CoachFinding,
  DiaryEntry,
  DiaryItem,
  FoodSnapshot,
  MealSection,
  Measure,
  NutrientSetting,
  TodayDay,
  WaterContainer,
  WaterLog,
} from "../pages/today/types";

/*
 * Invented days for Today's mock (T1.2): Alex's diary on Monday 30 Nov 2026,
 * the day the approved sketch shows, in each state the feature spec lists
 * (§3.9). The foods and their numbers are made up for review, not taken from
 * any label or database. The coach's findings are the ones the rules of
 * feature spec §3.3 give for each day, worked out by hand; T1.15 builds the
 * rules.
 */

/** ID groups for the mock diary, past the shared fixtures' and the other mocks' own. */
const ENTRY_GROUP = 0x60;
const MEAL_GROUP = 0x61;
const WATER_GROUP = 0x62;
const OTHER_GROUP = 0x63;

/** The phone's today in the mock: the sketch's Monday. */
export const MOCK_TODAY: LocalDate = "2026-11-30";

// The foods, each per its basis.

const g100 = (nutrients: NutrientAmounts) => ({
  basis: { amount: 100, unit: "g" as const },
  nutrients,
});
const ml100 = (nutrients: NutrientAmounts) => ({
  basis: { amount: 100, unit: "ml" as const },
  nutrients,
});
const each = (label: string, nutrients: NutrientAmounts, plural = `${label}s`) => ({
  basis: { amount: 1, unit: "count" as const, label, plural },
  nutrients,
});

function food(
  name: string,
  stated: Pick<FoodSnapshot, "basis" | "nutrients">,
  extra: Partial<Pick<FoodSnapshot, "brand" | "portions">> = {},
): FoodSnapshot {
  return { name, brand: null, portions: [], ...stated, ...extra };
}

export const FOODS = {
  oats: food(
    "Porridge oats",
    g100({ energy: 379, protein: 13, carbs: 60, fat: 6.5, fiber: 10, sugars: 1, sodium: 6 }),
  ),
  milk: food(
    "Semi-skimmed milk",
    ml100({ energy: 47, protein: 3.5, carbs: 4.8, fat: 1.7, sugars: 4.8, sodium: 44 }),
  ),
  banana: food(
    "Banana",
    g100({ energy: 89, protein: 1.1, carbs: 22.8, fat: 0.3, fiber: 2.6, sugars: 12.2, sodium: 1 }),
    { portions: [{ id: "banana-medium", name: "medium", plural: "medium", size: 118 }] },
  ),
  coffee: food(
    "Coffee with milk",
    each("mug", {
      energy: 35,
      protein: 2,
      carbs: 3,
      fat: 1.5,
      sugars: 3,
      sodium: 40,
      caffeine: 95,
    }),
  ),
  wrap: food(
    "Chicken wrap",
    each("wrap", {
      energy: 520,
      protein: 30,
      carbs: 55,
      fat: 18,
      fiber: 4,
      sugars: 5,
      sodium: 1150,
    }),
    { brand: "Corner Deli" },
  ),
  apple: food(
    "Apple",
    g100({ energy: 52, protein: 0.3, carbs: 13.8, fat: 0.2, fiber: 2.4, sugars: 10.4, sodium: 1 }),
    { portions: [{ id: "apple-medium", name: "medium", plural: "medium", size: 182 }] },
  ),
  yoghurt: food(
    "Greek yoghurt",
    g100({ energy: 97, protein: 10, carbs: 3.6, fat: 5, sugars: 3.6, sodium: 36 }),
    { portions: [{ id: "yoghurt-pot", name: "pot", plural: "pots", size: 170 }] },
  ),
  /** A food that states nothing: its energy shows as a dash. */
  tea: food("Peppermint tea", each("cup", {})),
  chicken: food(
    "Chicken breast",
    g100({ energy: 165, protein: 31, carbs: 0, fat: 3.6, sodium: 74 }),
  ),
  rice: food(
    "Boiled rice",
    g100({ energy: 130, protein: 2.7, carbs: 28, fat: 0.3, fiber: 0.4, sugars: 0.1, sodium: 1 }),
  ),
  vegetables: food(
    "Stir-fry vegetables",
    g100({ energy: 35, protein: 2, carbs: 6, fat: 0.3, fiber: 2.5, sugars: 3, sodium: 20 }),
  ),
  nuts: food(
    "Mixed nuts",
    g100({ energy: 607, protein: 20, carbs: 21, fat: 54, fiber: 7, sugars: 4, sodium: 10 }),
  ),
  pizza: food(
    "Margherita pizza",
    g100({ energy: 266, protein: 11, carbs: 33, fat: 10, fiber: 2.3, sugars: 3.6, sodium: 598 }),
    {
      brand: "Stone Oven",
      portions: [{ id: "pizza-slice", name: "slice", plural: "slices", size: 107 }],
    },
  ),
  crisps: food(
    "Sea salt crisps",
    g100({ energy: 536, protein: 6.6, carbs: 53, fat: 34, fiber: 4.4, sugars: 0.6, sodium: 525 }),
    { brand: "Hillside", portions: [{ id: "crisps-bag", name: "bag", plural: "bags", size: 40 }] },
  ),
  dal: food(
    "Lentil dal",
    g100({ energy: 116, protein: 9, carbs: 20, fat: 0.4, fiber: 8, sugars: 1.8, sodium: 240 }),
  ),
  soy: food("Soy sauce", ml100({ energy: 53, protein: 8, carbs: 4.9, fat: 0.6, sodium: 5600 })),
} satisfies Record<string, FoodSnapshot>;

let entryNumber = 0;
function entry(
  f: FoodSnapshot,
  quantity: number,
  measure: Measure,
  note: string | null = null,
): DiaryEntry {
  entryNumber += 1;
  return { id: fixtureId(ENTRY_GROUP, entryNumber), version: 1, food: f, quantity, measure, note };
}
const grams: Measure = { kind: "unit", unit: "g" };
const millilitres: Measure = { kind: "unit", unit: "ml" };
const count: Measure = { kind: "count" };
const portion = (id: string): Measure => ({ kind: "portion", id });
const one = (e: DiaryEntry): DiaryItem => ({ kind: "entry", entry: e });

export const MEAL_IDS = {
  breakfast: fixtureId(MEAL_GROUP, 1),
  lunch: fixtureId(MEAL_GROUP, 2),
  dinner: fixtureId(MEAL_GROUP, 3),
  snack: fixtureId(MEAL_GROUP, 4),
};

/** The logged meal on Monday's dinner: one row, three items. */
export const STIR_FRY_ID = fixtureId(MEAL_GROUP, 10);

const breakfast: DiaryItem[] = [
  one(entry(FOODS.oats, 60, grams)),
  one(entry(FOODS.milk, 200, millilitres)),
  one(entry(FOODS.banana, 1, portion("banana-medium"))),
  one(entry(FOODS.coffee, 1, count, "Oat milk today")),
];
const lunch: DiaryItem[] = [
  one(entry(FOODS.wrap, 1, count)),
  one(entry(FOODS.apple, 1, portion("apple-medium"))),
];
const stirFry: DiaryItem = {
  kind: "meal",
  id: STIR_FRY_ID,
  name: "Chicken stir-fry",
  entries: [
    entry(FOODS.chicken, 150, grams),
    entry(FOODS.rice, 180, grams),
    entry(FOODS.vegetables, 150, grams),
  ],
};
const tea = one(entry(FOODS.tea, 1, count));
const nuts = one(entry(FOODS.nuts, 70, grams));
const pizza = one(entry(FOODS.pizza, 2, portion("pizza-slice")));
const crisps = one(entry(FOODS.crisps, 2, portion("crisps-bag")));
const soy = one(entry(FOODS.soy, 15, millilitres));

/** The first entry on the day: what the entry sheet opens on. */
export const OATS_ID = (breakfast[0] as { entry: DiaryEntry }).entry.id;

function meals(parts: Partial<Record<keyof typeof MEAL_IDS, DiaryItem[]>>): MealSection[] {
  const names = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", snack: "Snack" };
  return (Object.keys(MEAL_IDS) as (keyof typeof MEAL_IDS)[]).map((key) => ({
    id: MEAL_IDS[key],
    name: names[key],
    items: parts[key] ?? [],
  }));
}

// The member's nutrients: the built-in list in label order, and one of their own.

const OMEGA_3 = customNutrientKey(fixtureId(OTHER_GROUP, 1));

export const NUTRIENT_SETTINGS: NutrientSetting[] = [
  ...NUTRIENTS.map(
    (n): NutrientSetting => ({ key: n.key, unit: n.unit, direction: n.direction, group: n.group }),
  ),
  { key: OMEGA_3, name: "Omega-3", unit: "mg", direction: "minimum", group: "custom" },
];

/** Alex's goals, in grams, with a few limits and one of their own nutrients. */
const GOALS: NutrientAmounts = {
  protein: 140,
  carbs: 250,
  fat: 75,
  fiber: 30,
  sugars: 65,
  sodium: 2300,
  [OMEGA_3]: 250,
};

// Water.

const CONTAINERS: WaterContainer[] = [
  { id: fixtureId(OTHER_GROUP, 10), name: "Glass", sizeMl: convert(8, "floz", "ml"), countsAs: 1 },
  { id: fixtureId(OTHER_GROUP, 11), name: "Bottle", sizeMl: 500, countsAs: 1 },
  {
    id: fixtureId(OTHER_GROUP, 12),
    name: "Mug of tea",
    sizeMl: convert(10, "floz", "ml"),
    countsAs: 0.9,
  },
  { id: fixtureId(OTHER_GROUP, 13), name: "Big bottle", sizeMl: 1000, countsAs: 1 },
];

let waterNumber = 0;
function drink(
  date: LocalDate,
  time: string,
  container: WaterContainer | null,
  ml?: number,
): WaterLog {
  waterNumber += 1;
  // New York is five hours behind UTC in winter.
  const [hour = "0", minute = "0"] = time.split(":");
  const utc = `${String(Number(hour) + 5).padStart(2, "0")}:${minute}`;
  return {
    id: fixtureId(WATER_GROUP, waterNumber),
    loggedAt: `${date}T${utc}:00.000Z`,
    amountMl: container ? container.sizeMl * container.countsAs : (ml ?? 0),
    container: container?.name ?? null,
  };
}

const [glass, bottle, mug, bigBottle] = CONTAINERS as [
  WaterContainer,
  WaterContainer,
  WaterContainer,
  WaterContainer,
];

const WATER_GOAL_ML = convert(64, "floz", "ml");
const someWater = [
  drink(MOCK_TODAY, "07:40", glass),
  drink(MOCK_TODAY, "10:15", bottle),
  drink(MOCK_TODAY, "15:05", mug),
];
const lotsOfWater = [
  ...someWater,
  drink(MOCK_TODAY, "17:30", bigBottle),
  drink(MOCK_TODAY, "20:10", null, 350),
];

// "How today's target is worked out": Mifflin-St Jeor for an 80 kg, 178 cm man of 41.

const RESTING = 10 * 80 + 6.25 * 178 - 5 * 41 + 5;
const LIGHT = RESTING * 1.375;
const TARGET = LIGHT * 0.9;

export const BREAKDOWN: Breakdown = {
  source: { kind: "calculated" },
  resting: { formula: "mifflin", weightKg: 80, heightCm: 178, age: 41, kcal: RESTING },
  activity: { level: "light", multiplier: 1.375, kcal: LIGHT },
  goal: { mode: "loseGently", percent: -10, kcal: TARGET },
  floor: null,
  calculated: TARGET,
};

/** Mostly sitting and losing steadily: the floor raises the target to resting energy. */
const SITTING = RESTING * 1.2;
export const FLOOR_BREAKDOWN: Breakdown = {
  source: { kind: "calculated" },
  resting: BREAKDOWN.resting,
  activity: { level: "sitting", multiplier: 1.2, kcal: SITTING },
  goal: { mode: "loseSteadily", percent: -20, kcal: SITTING * 0.8 },
  floor: { from: SITTING * 0.8, to: RESTING, by: "resting" },
  calculated: RESTING,
};

/** A goal Alex typed, 2,000 kcal; the calculation is shown under it. */
export const TYPED_TARGET = 2000;
export const TYPED_BREAKDOWN: Breakdown = { ...BREAKDOWN, source: { kind: "typed" } };

// The days.

function day(fields: Partial<TodayDay> & Pick<TodayDay, "meals">): TodayDay {
  return {
    date: MOCK_TODAY,
    today: MOCK_TODAY,
    timeZone: alex.timeZone,
    units: { energy: "kcal", water: "floz", weight: "lb", height: "ftin" },
    water: { entries: someWater, goalMl: WATER_GOAL_ML, containers: CONTAINERS },
    target: TARGET,
    goals: GOALS,
    nutrients: NUTRIENT_SETTINGS,
    shown: ["fiber", "sugars", "sodium"],
    coach: null,
    breakdown: BREAKDOWN,
    ...fields,
  };
}

const eaten = (m: MealSection[]) => dayAmounts(m);
const gap = (m: MealSection[], key: NutrientKey, goal: number) => goal - (eaten(m)[key] ?? 0);

/** Midday: breakfast and lunch, dinner still to come, the snack a tea. The sketch. */
const middayMeals = meals({ breakfast, lunch, snack: [tea] });
/** The whole day, dinner a logged meal. Nothing for the coach to say. */
const fullMeals = meals({ breakfast, lunch, dinner: [stirFry], snack: [tea] });
const onTargetMeals = meals({
  breakfast,
  lunch,
  dinner: [stirFry, one(entry(FOODS.dal, 250, grams))],
  snack: [tea, one(entry(FOODS.nuts, 30, grams))],
});
const overMeals = meals({ breakfast, lunch, dinner: [stirFry, pizza], snack: [tea, nuts] });
const limitMeals = meals({ breakfast, lunch, dinner: [stirFry, soy], snack: [tea, crisps] });

const behind: CoachFinding = {
  kind: "behind",
  nutrient: "protein",
  behind: gap(middayMeals, "protein", 140),
  // The last Greek yoghurt Alex logged was 250 g; it gives a quarter of what is to go.
  suggestion: { food: FOODS.yoghurt, quantity: 250, measure: grams, gives: 25 },
};

export const MOCK_DAYS = {
  midday: day({ meals: middayMeals, coach: behind }),
  middayNoSuggestion: day({ meals: middayMeals, coach: { ...behind, suggestion: null } }),
  full: day({ meals: fullMeals }),
  onTarget: day({ meals: onTargetMeals, coach: { kind: "onTarget" } }),
  over: day({
    meals: overMeals,
    coach: { kind: "energyOver", over: -gap(overMeals, "energy", TARGET) },
  }),
  limit: day({
    meals: limitMeals,
    coach: { kind: "limitOver", nutrient: "sodium", over: -gap(limitMeals, "sodium", 2300) },
  }),
  past: day({
    date: addDays(MOCK_TODAY, -1),
    meals: overMeals,
    coach: { kind: "energyOver", over: -gap(overMeals, "energy", TARGET) },
    water: { entries: lotsOfWater, goalMl: WATER_GOAL_ML, containers: CONTAINERS },
  }),
  future: day({
    date: addDays(MOCK_TODAY, 1),
    meals: meals({ breakfast: breakfast.slice(0, 2) }),
    water: { entries: [], goalMl: WATER_GOAL_ML, containers: CONTAINERS },
  }),
  weekday: day({ date: addDays(MOCK_TODAY, -3), meals: fullMeals }),
  empty: day({
    meals: meals({}),
    water: { entries: [], goalMl: WATER_GOAL_ML, containers: CONTAINERS },
  }),
  /** A new member: the US units, the four meal types, no profile, no goal, no container. */
  newMember: day({
    meals: meals({}),
    target: null,
    goals: {},
    breakdown: null,
    water: { entries: [], goalMl: null, containers: [] },
  }),
  waterNoGoal: day({
    meals: fullMeals,
    water: { entries: someWater, goalMl: null, containers: CONTAINERS.slice(0, 2) },
  }),
  waterReached: day({
    meals: fullMeals,
    water: { entries: lotsOfWater, goalMl: WATER_GOAL_ML, containers: CONTAINERS },
  }),
  kilojoules: day({
    meals: middayMeals,
    coach: behind,
    units: { energy: "kj", water: "ml", weight: "kg", height: "cm" },
  }),
  floor: day({
    meals: fullMeals,
    target: RESTING,
    breakdown: FLOOR_BREAKDOWN,
    // Protein is behind, and no recent food fits in the little energy left.
    coach: {
      kind: "behind",
      nutrient: "protein",
      behind: gap(fullMeals, "protein", 140),
      suggestion: null,
    },
  }),
  typed: day({ meals: fullMeals, target: TYPED_TARGET, breakdown: TYPED_BREAKDOWN }),
} satisfies Record<string, TodayDay>;

/** The day before Monday, as the copy sheet lists it. */
export const YESTERDAY_MEALS = overMeals;
