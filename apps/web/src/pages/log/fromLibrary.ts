import type {
  CreateFoodRequest,
  Food,
  Meal,
  MealType,
  Measure,
  ProviderFood,
  ProviderFoodsResponse,
} from "@fitnessflare/schema";
import { amountsOf } from "../today/reading";
import type { FoodSnapshot } from "../today/types";
import type {
  Choice,
  FoodChoice,
  FoodMark,
  MealChoice,
  MealOption,
  Provider,
  ProviderAnswer,
} from "./types";

/*
 * The library and the providers, as Add food draws them (T1.16): foods,
 * meals and a provider's results mapped to the choices T1.3 drew from
 * fixtures, and what logging a provider's food sends. Amounts stay in their
 * stored units.
 */

/** Recent holds at most this many foods and meals (feature spec §4.2). */
export const RECENT_MOST = 50;

/** The provider as the server names it, for each the screens name. */
export const SERVER_PROVIDER: Record<Provider, ProviderFood["provider"]> = {
  openFoodFacts: "off",
  usda: "usda",
};

/** Whose a food or meal is, as its row marks it. A household one made by the member is theirs. */
export function markOf(item: {
  mine: boolean;
  visibility: Food["visibility"];
}): MealChoice["mark"] {
  if (!item.mine) return "household";
  return item.visibility === "private" ? "private" : "yours";
}

export function snapshotOf(
  food: Pick<Food, "name" | "brand" | "basis" | "nutrients" | "portions">,
) {
  return {
    name: food.name,
    brand: food.brand,
    basis: food.basis,
    nutrients: food.nutrients,
    portions: food.portions.map(({ id, name, plural, size }) => ({ id, name, plural, size })),
  } satisfies FoodSnapshot;
}

/** A library food as a row and the log sheet show it, with the amount last logged when there is one. */
export function foodChoice(
  food: Food,
  last: { quantity: number; measure: Measure } | null = null,
): FoodChoice {
  return {
    kind: "food",
    id: food.id,
    food: snapshotOf(food),
    mark: markOf(food),
    favourite: food.favourite,
    note: food.note,
    defaultPortion: food.portions.find((p) => p.isDefault)?.id ?? null,
    last: last ? { quantity: last.quantity, measure: last.measure } : null,
  };
}

/** A provider's food, not saved: its ID on the screen names the provider and its own ID. */
export function providerChoice(food: ProviderFood): FoodChoice {
  const mark: FoodMark = food.provider === "off" ? "openFoodFacts" : "usda";
  return {
    kind: "food",
    id: `${food.provider}:${food.sourceId}`,
    food: snapshotOf(food),
    mark,
    favourite: false,
    note: null,
    defaultPortion: food.portions.find((p) => p.isDefault)?.id ?? null,
    last: null,
  };
}

/** A meal's energy as made, in kilocalories: every food in it, inner meals' included, as they are now. */
export function mealEnergy(meal: Meal, servings = 1): number {
  let kcal = 0;
  for (const item of meal.items) {
    if (item.kind === "food") {
      if (item.food) {
        kcal +=
          (amountsOf(snapshotOf(item.food), item.quantity, item.measure).energy ?? 0) * servings;
      }
    } else if (item.meal) {
      kcal += mealEnergy(item.meal, item.quantity * servings);
    }
  }
  return kcal;
}

export function mealChoice(meal: Meal): MealChoice {
  return {
    kind: "meal",
    id: meal.id,
    name: meal.name,
    items: meal.items.length,
    energy: mealEnergy(meal),
    mark: markOf(meal),
  };
}

/**
 * Recent (feature spec §4.2): foods and meals logged in the last 30 days, the
 * most recent first, each once, at most 50. The server has already left out
 * any since deleted or made private by another member.
 */
export function recentChoices(
  foods: readonly { food: Food; last: { quantity: number; measure: Measure; loggedAt: string } }[],
  meals: readonly { meal: Meal; last: { loggedAt: string } }[],
): Choice[] {
  const timed: { at: string; choice: Choice }[] = [
    ...foods.map(({ food, last }) => ({ at: last.loggedAt, choice: foodChoice(food, last) })),
    ...meals.map(({ meal, last }) => ({ at: last.loggedAt, choice: mealChoice(meal) })),
  ];
  return timed
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, RECENT_MOST)
    .map(({ choice }) => choice);
}

const nameOf = (choice: Choice) => (choice.kind === "food" ? choice.food.name : choice.name);

/** Favourites (feature spec §4.2): starred foods and meals, by name. */
export function favouriteChoices(foods: readonly Food[], meals: readonly Meal[]): Choice[] {
  return [...foods.map((f) => foodChoice(f)), ...meals.map(mealChoice)].sort((a, b) =>
    nameOf(a).localeCompare(nameOf(b), undefined, { sensitivity: "base" }),
  );
}

/**
 * A library search (feature spec §4.3): the foods as the server ordered them
 * (the member's own first), then the meals whose names hold every word typed.
 */
export function searchChoices(foods: readonly Food[], meals: readonly Meal[], q: string): Choice[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const matching = meals.filter((meal) => {
    const name = meal.name.toLowerCase();
    return words.every((word) => name.includes(word));
  });
  return [...foods.map((f) => foodChoice(f)), ...matching.map(mealChoice)];
}

/** A provider's part of an online search: one that did not answer has failed, alone. */
export function providerAnswer(answer: {
  data?: ProviderFoodsResponse;
  isError: boolean;
}): ProviderAnswer {
  if (answer.isError) return "failed";
  if (!answer.data) return "loading";
  return answer.data.status === "ok" ? answer.data.foods.map(providerChoice) : "failed";
}

/**
 * The member's meal types, in their order, as Add food offers them: hidden
 * ones left out, unless it is the one asked for (Today shows a hidden one
 * that has entries, with its "+").
 */
export function mealOptions(types: readonly MealType[], asked?: string): MealOption[] {
  return [...types]
    .sort((a, b) => a.sort - b.sort)
    .filter((type) => !type.hidden || type.id === asked)
    .map((type) => ({ id: type.id, name: type.name, time: type.defaultTime }));
}

/**
 * What saving a provider's food sends (feature spec §4.3): the food as the
 * provider gave it, the household's like any new food. Saving the same
 * product again answers the food already saved.
 */
export function providerFoodRequest(food: ProviderFood, id: string): CreateFoodRequest {
  return {
    id,
    name: food.name,
    brand: food.brand,
    barcode: food.barcode,
    basis: food.basis,
    nutrients: food.nutrients,
    portions: food.portions,
    note: null,
    visibility: "household",
    source: food.provider,
    sourceId: food.sourceId,
  };
}

/**
 * An amount chosen on a provider's food, on the food as saved. A portion is
 * found again by its name and size (a food saved before has its own IDs);
 * one that is not there is logged in the basis unit at the same size.
 */
export function measureOnSaved(
  provider: Pick<ProviderFood, "portions">,
  saved: Pick<Food, "basis" | "portions">,
  quantity: number,
  measure: Measure,
): { quantity: number; measure: Measure } {
  if (measure.kind !== "portion") return { quantity, measure };
  const chosen = provider.portions.find((p) => p.id === measure.id);
  if (!chosen) return { quantity, measure };
  const same = saved.portions.find(
    (p) => p.id === chosen.id || (p.name === chosen.name && p.size === chosen.size),
  );
  if (same) return { quantity, measure: { kind: "portion", id: same.id } };
  const size = quantity * chosen.size;
  return saved.basis.unit === "count"
    ? { quantity: size, measure: { kind: "count" } }
    : { quantity: size, measure: { kind: "unit", unit: saved.basis.unit } };
}
