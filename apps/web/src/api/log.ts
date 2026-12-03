import {
  type CreateDiaryEntryRequest,
  type CreateFoodRequest,
  DiaryEntryResponse,
  FoodResponse,
  FoodsResponse,
  type LocalDate,
  MealsResponse,
  MealTypesResponse,
  type Provider,
  ProviderFoodsResponse,
  RecentMealsResponse,
} from "@fitnessflare/schema";
import { useQuery } from "@tanstack/react-query";
import { api } from "./client";
import { keys } from "./queries";

/*
 * What Add food asks of the API and sends to it (T1.16). Every path names
 * the signed-in member's own profile by ID, and every key begins with it.
 * An online search reads no profile data and saves nothing.
 */

const base = (profileId: string) => `/profiles/${encodeURIComponent(profileId)}`;

/** The member's meal types, with their usual times: what Add food logs to and suggests. */
export function useMealTypes(profileId: string) {
  return useQuery({
    queryKey: keys.mealTypes(profileId),
    queryFn: ({ signal }) =>
      api(`${base(profileId)}/meal-types`, { schema: MealTypesResponse, signal }),
  });
}

/** Meals logged in the 30 days to `today`, each with the servings last logged and when. */
export function useRecentMeals(profileId: string, today: LocalDate) {
  return useQuery({
    queryKey: keys.recentMeals(profileId, today),
    queryFn: ({ signal }) =>
      api(`${base(profileId)}/meals/recent?today=${today}`, {
        schema: RecentMealsResponse,
        signal,
      }),
  });
}

/** The library's foods for a filter, by name. */
export function useFoods(profileId: string, whose: "favourites") {
  return useQuery({
    queryKey: keys.foods(profileId, whose),
    queryFn: ({ signal }) =>
      api(`${base(profileId)}/foods?whose=${whose}`, { schema: FoodsResponse, signal }),
  });
}

/** The member's meals and the household's, or the starred ones, by name. */
export function useMeals(profileId: string, whose: "all" | "favourites") {
  return useQuery({
    queryKey: keys.meals(profileId, whose),
    queryFn: ({ signal }) =>
      api(`${base(profileId)}/meals?whose=${whose}`, { schema: MealsResponse, signal }),
  });
}

/** The library searched as the member types: their own foods first, then the household's. */
export function useFoodSearch(profileId: string, q: string, enabled: boolean) {
  return useQuery({
    queryKey: keys.foodSearch(profileId, q),
    enabled,
    queryFn: ({ signal }) =>
      api(`${base(profileId)}/foods?q=${encodeURIComponent(q)}`, {
        schema: FoodsResponse,
        signal,
      }),
  });
}

/**
 * One provider's answer for a search, asked only once the member presses
 * "Search online" (`enabled`). Kept for the session: the server keeps a
 * provider's answer for a day, and the providers ask not to be asked often.
 */
export function useProviderSearch(
  profileId: string,
  provider: Provider,
  q: string,
  enabled: boolean,
) {
  return useQuery({
    queryKey: keys.providerSearch(profileId, provider, q),
    enabled,
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
    queryFn: ({ signal }) =>
      api(`/providers/foods/search?provider=${provider}&q=${encodeURIComponent(q)}`, {
        schema: ProviderFoodsResponse,
        signal,
      }),
  });
}

/** Saves a food. A provider's food already in the library comes back as it is (200), not again. */
export function saveFood(profileId: string, body: CreateFoodRequest) {
  return api(`${base(profileId)}/foods`, { method: "POST", body, schema: FoodResponse });
}

/** Logs a food with the client's ID, so sending it twice logs it once. */
export function logEntry(profileId: string, body: CreateDiaryEntryRequest) {
  return api(`${base(profileId)}/diary-entries`, {
    method: "POST",
    body,
    schema: DiaryEntryResponse,
  });
}

export function starFood(profileId: string, foodId: string, on: boolean) {
  return api(`${base(profileId)}/favorites/${foodId}`, { method: on ? "PUT" : "DELETE" });
}

/** The member's own foods with a barcode, then the household's (T1.8's order). */
export function libraryByBarcode(profileId: string, code: string) {
  return api(`${base(profileId)}/foods/by-barcode/${code}`, { schema: FoodsResponse });
}

/** One provider's foods for a barcode; one that did not answer says so (`unavailable`). */
export function providerByBarcode(provider: Provider, code: string) {
  return api(`/providers/foods/barcode/${code}?provider=${provider}`, {
    schema: ProviderFoodsResponse,
  });
}
