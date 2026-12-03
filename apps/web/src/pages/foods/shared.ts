import { DEFAULT_SETTINGS } from "@fitnessflare/schema";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { useSettings } from "../../api/today";

/** The member's units, as every Foods screen draws amounts: the US set until their settings arrive. */
export function useUnits(profileId: string) {
  const settings = useSettings(profileId);
  return {
    settings,
    units: (settings.data?.settings ?? DEFAULT_SETTINGS).units,
  };
}

/** After a change to the library: everything of the member's again, but an online search, which the server keeps for a day. */
export function useRefresh(profileId: string) {
  const queryClient = useQueryClient();
  return useCallback(
    () =>
      queryClient.invalidateQueries({
        queryKey: [profileId],
        predicate: (query) => query.queryKey[1] !== "providerSearch",
      }),
    [queryClient, profileId],
  );
}

/** The address of a food or a meal, and of editing or copying one. */
export const foodsLinks = {
  library: (kind?: "meals") => (kind ? { to: "/foods", search: { kind } } : { to: "/foods" }),
  food: (id: string) => ({ to: `/foods/${id}` }),
  editFood: (id: string) => ({ to: `/foods/${id}/edit` }),
  copyFood: (id: string) => ({ to: `/foods/${id}/copy` }),
  newFood: (fill: { name?: string; barcode?: string } = {}) => ({
    to: "/foods/new",
    search: Object.fromEntries(
      Object.entries(fill).filter((entry): entry is [string, string] => Boolean(entry[1])),
    ),
  }),
  meal: (id: string) => ({ to: `/meals/${id}` }),
  editMeal: (id: string) => ({ to: `/meals/${id}/edit` }),
  copyMeal: (id: string) => ({ to: `/meals/${id}/copy` }),
  newMeal: { to: "/meals/new" },
};
