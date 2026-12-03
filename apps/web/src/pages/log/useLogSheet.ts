import {
  type Food,
  type LocalDate,
  type LocalTime,
  newId,
  type ProviderFood,
} from "@fitnessflare/schema";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useCallback, useMemo, useState } from "react";
import { logEntry, saveFood, starFood, useMealTypes } from "../../api/log";
import { foodChoice, mealOptions, measureOnSaved, providerFoodRequest } from "./fromLibrary";
import type { LogSheetStatus } from "./LogSheet";
import { suggestedMeal } from "./logging";
import type { FoodChoice, LogRequest, LogTarget } from "./types";

/** The phone's time now, as a meal type's usual time is written. */
export function phoneTime(): LocalTime {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(now.getHours())}:${pad(now.getMinutes())}` as LocalTime;
}

/**
 * Where the next food will be logged (feature spec §4.1): the meal and day
 * the address names, else the meal the phone's time suggests and today,
 * until the member changes either. Add food and scanning share it.
 */
export function useLogTarget(
  profileId: string,
  today: LocalDate,
  asked: { date?: LocalDate; meal?: string },
) {
  const mealTypes = useMealTypes(profileId);
  const [chosen, setChosen] = useState<LogTarget | null>(null);
  const meals = useMemo(
    () => (mealTypes.data ? mealOptions(mealTypes.data.mealTypes, asked.meal) : []),
    [mealTypes.data, asked.meal],
  );
  const known = asked.meal !== undefined && meals.some((m) => m.id === asked.meal);
  const target: LogTarget = chosen ?? {
    mealId: (known ? asked.meal : undefined) ?? suggestedMeal(meals, phoneTime()) ?? "",
    date: asked.date ?? today,
  };
  return { mealTypes, meals, target, setTarget: setChosen };
}

/**
 * The open log sheet: the food it shows, and for a provider's food, the
 * provider's answer and, once saved, the food as saved. The IDs are made
 * when the sheet opens, so pressing again after a dropped answer saves and
 * logs once.
 */
export type OpenSheet = {
  choice: FoodChoice;
  status: LogSheetStatus;
  provider: ProviderFood | null;
  saved: Food | null;
  foodId: string;
  entryId: string;
};

/**
 * The log sheet's work, wherever the food was found (feature spec §5): Add
 * food and scanning share it. Logging a provider's food saves it first, as
 * do Save to my foods and the star; after Log, Today opens on the day.
 */
export function useLogSheet(profileId: string, today: LocalDate) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [sheet, setSheet] = useState<OpenSheet | null>(null);

  /** Everything of the member's but an online search, which the server keeps for a day. */
  const refresh = useCallback(
    () =>
      queryClient.invalidateQueries({
        queryKey: [profileId],
        predicate: (query) => query.queryKey[1] !== "providerSearch",
      }),
    [queryClient, profileId],
  );

  const update = (change: Partial<OpenSheet>) =>
    setSheet((now) => (now ? { ...now, ...change } : now));

  /** A provider's food saved to the library, or the one saved before; null for a library food. */
  const ensureSaved = async (open: OpenSheet): Promise<Food | null> => {
    if (!open.provider) return null;
    if (open.saved) return open.saved;
    const { food } = await saveFood(profileId, providerFoodRequest(open.provider, open.foodId));
    update({
      saved: food,
      choice: { ...open.choice, mark: foodChoice(food).mark, favourite: food.favourite },
    });
    return food;
  };

  const log = async (request: LogRequest) => {
    const open = sheet;
    if (!open) return;
    update({ status: "logging" });
    try {
      const saved = await ensureSaved(open);
      const amount = saved
        ? measureOnSaved(open.provider ?? saved, saved, request.quantity, request.measure)
        : { quantity: request.quantity, measure: request.measure };
      await logEntry(profileId, {
        id: open.entryId,
        localDate: request.date,
        mealTypeId: request.mealId,
        foodId: saved?.id ?? open.choice.id,
        quantity: amount.quantity,
        measure: amount.measure,
        note: request.note,
      });
      void refresh();
      // The sheet closes and Today shows the entry (feature spec §5).
      void navigate({
        to: "/today",
        search: request.date === today ? {} : { date: request.date },
      } as never);
    } catch {
      update({ status: "failed" });
    }
  };

  const open = useCallback(
    (choice: FoodChoice, provider: ProviderFood | null) =>
      setSheet({
        choice,
        status: "ready",
        provider,
        saved: null,
        foodId: newId(),
        entryId: newId(),
      }),
    [],
  );
  const close = useCallback(() => setSheet(null), []);

  return {
    sheet,
    open,
    close,
    onLog: (request: LogRequest) => void log(request),
    onSave: () => {
      const open = sheet;
      if (!open?.provider || open.saved) return;
      update({ status: "saving" });
      ensureSaved(open)
        .then(() => {
          update({ status: "ready" });
          void refresh();
        })
        .catch(() => update({ status: "failed" }));
    },
    onStar: () => {
      const open = sheet;
      if (!open) return;
      const on = !open.choice.favourite;
      // Starring a provider's food saves it first (feature spec §5).
      update({ status: open.provider && !open.saved ? "saving" : open.status });
      ensureSaved(open)
        .then(async (saved) => {
          await starFood(profileId, saved?.id ?? open.choice.id, on);
          setSheet((now) =>
            now ? { ...now, status: "ready", choice: { ...now.choice, favourite: on } } : now,
          );
          void refresh();
        })
        .catch(() => update({ status: "failed" }));
    },
  };
}
