import {
  type CreateFoodRequest,
  type CreateMealRequest,
  CustomNutrientsResponse,
  FoodResponse,
  FoodsResponse,
  type LogMealRequest,
  LogMealResponse,
  MealResponse,
  type UpdateFoodRequest,
  type UpdateMealRequest,
} from "@fitnessflare/schema";
import { useQuery } from "@tanstack/react-query";
import { ApiError, api } from "./client";
import { keys } from "./queries";

/*
 * What the Foods place, the food editor and meals ask of the API (T1.18).
 * Every path names the signed-in member's own profile by ID, and every key
 * begins with it. Starring a food, the meal types and the meals list are
 * Add food's, in `log.ts`.
 */

const base = (profileId: string) => `/profiles/${encodeURIComponent(profileId)}`;

/** The library's foods, the member's own and the household's, by name. */
export function useLibraryFoods(profileId: string) {
  return useQuery({
    queryKey: keys.foods(profileId, "all"),
    queryFn: ({ signal }) =>
      api(`${base(profileId)}/foods?whose=all`, { schema: FoodsResponse, signal }),
  });
}

/** Asks for something that may no longer be there: null when the server says it is not (404). */
async function orGone<T>(request: Promise<T>): Promise<T | null> {
  try {
    return await request;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

/** One food, with how many of the member's meals hold it; null when it is gone or not theirs to see. */
export function useFood(profileId: string, id: string, enabled = true) {
  return useQuery({
    enabled,
    queryKey: keys.food(profileId, id),
    queryFn: ({ signal }) =>
      orGone(
        api(`${base(profileId)}/foods/${encodeURIComponent(id)}`, { schema: FoodResponse, signal }),
      ),
  });
}

/** One meal, its items as they are now; null when it is gone or not theirs to see. */
export function useMeal(profileId: string, id: string, enabled = true) {
  return useQuery({
    enabled,
    queryKey: keys.meal(profileId, id),
    queryFn: ({ signal }) =>
      orGone(
        api(`${base(profileId)}/meals/${encodeURIComponent(id)}`, { schema: MealResponse, signal }),
      ),
  });
}

/** The member's own nutrients, which the food editor lists after the built-in ones. */
export function useCustomNutrients(profileId: string) {
  return useQuery({
    queryKey: keys.customNutrients(profileId),
    queryFn: ({ signal }) =>
      api(`${base(profileId)}/custom-nutrients`, { schema: CustomNutrientsResponse, signal }),
  });
}

/** A new food, with the client's ID: sending it again answers the food already made. */
export function createFood(profileId: string, body: CreateFoodRequest) {
  return api(`${base(profileId)}/foods`, { method: "POST", body, schema: FoodResponse });
}

/**
 * The whole food, naming the version read. A food changed elsewhere since is
 * refused (409), and the answer carries it as it now stands: see `conflictOf`.
 */
export function updateFood(profileId: string, id: string, body: UpdateFoodRequest) {
  return api(`${base(profileId)}/foods/${id}`, { method: "PUT", body, schema: FoodResponse });
}

export function deleteFood(profileId: string, id: string) {
  return api(`${base(profileId)}/foods/${id}`, { method: "DELETE" });
}

export function createMeal(profileId: string, body: CreateMealRequest) {
  return api(`${base(profileId)}/meals`, { method: "POST", body, schema: MealResponse });
}

/** As `updateFood`, for a meal. */
export function updateMeal(profileId: string, id: string, body: UpdateMealRequest) {
  return api(`${base(profileId)}/meals/${id}`, { method: "PUT", body, schema: MealResponse });
}

export function deleteMeal(profileId: string, id: string) {
  return api(`${base(profileId)}/meals/${id}`, { method: "DELETE" });
}

/** Logs every food in a meal as one group. The key is made when the sheet opens, so sending again logs once. */
export function logMeal(profileId: string, id: string, body: LogMealRequest, key: string) {
  return api(`${base(profileId)}/meals/${id}/log`, {
    method: "POST",
    body,
    headers: { "Idempotency-Key": key },
    schema: LogMealResponse,
  });
}

export function starMeal(profileId: string, mealId: string, on: boolean) {
  return api(`${base(profileId)}/meal-favorites/${mealId}`, { method: on ? "PUT" : "DELETE" });
}

/** What a refused save says is there now, when it was refused because it changed elsewhere (409). */
export function conflictOf<T>(error: unknown, read: (body: unknown) => T | null): T | null {
  if (!(error instanceof ApiError) || error.status !== 409) return null;
  return read(error.body);
}
