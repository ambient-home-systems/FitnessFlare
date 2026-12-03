import {
  DEFAULT_SETTINGS,
  type Food,
  type LocalDate,
  type LocalTime,
  type MeResponse,
  newId,
  type ProviderFood,
} from "@fitnessflare/schema";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useCallback, useMemo, useRef, useState } from "react";
import {
  logEntry,
  saveFood,
  starFood,
  useFoodSearch,
  useFoods,
  useMeals,
  useMealTypes,
  useProviderSearch,
  useRecentMeals,
} from "../../api/log";
import { useRecentFoods, useSettings } from "../../api/today";
import { useOnline } from "../../api/useOnline";
import { SignedInFrame } from "../../shell/SignedInFrame";
import { strings } from "../../strings";
import { useToday } from "../today/useToday";
import { AddFoodScreen, type ListName, PROVIDERS } from "./AddFoodScreen";
import {
  favouriteChoices,
  foodChoice,
  mealChoice,
  mealOptions,
  measureOnSaved,
  providerAnswer,
  providerFoodRequest,
  recentChoices,
  SERVER_PROVIDER,
  searchChoices,
} from "./fromLibrary";
import type { LogSheetStatus } from "./LogSheet";
import { MIN_SEARCH, suggestedMeal } from "./logging";
import type { Choice, FoodChoice, LogRequest, LogTarget, Provider, ProviderAnswer } from "./types";

/** The phone's time now, as a meal type's usual time is written. */
function phoneTime(): LocalTime {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(now.getHours())}:${pad(now.getMinutes())}` as LocalTime;
}

/** A list as the screen draws it: its choices, or loading, or failed with nothing saved to show. */
function listOf(
  parts: { data?: unknown; isError: boolean }[],
  make: () => Choice[],
): Choice[] | "loading" | "failed" {
  if (parts.every((part) => part.data !== undefined)) return make();
  return parts.some((part) => part.isError) ? "failed" : "loading";
}

/**
 * The open log sheet: the food it shows, and for a provider's food, the
 * provider's answer and, once saved, the food as saved. The IDs are made
 * when the sheet opens, so pressing again after a dropped answer saves and
 * logs once.
 */
type OpenSheet = {
  choice: FoodChoice;
  status: LogSheetStatus;
  provider: ProviderFood | null;
  saved: Food | null;
  foodId: string;
  entryId: string;
};

function AddFoodContent({
  me,
  asked,
}: {
  me: MeResponse;
  asked: { date?: LocalDate; meal?: string };
}) {
  const profileId = me.member.id;
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const online = useOnline();
  const today = useToday();

  const settings = useSettings(profileId);
  const mealTypes = useMealTypes(profileId);
  const recentFoods = useRecentFoods(profileId, today);
  const recentMeals = useRecentMeals(profileId, today);
  const favouriteFoods = useFoods(profileId, "favourites");
  const favouriteMeals = useMeals(profileId, "favourites");
  const allMeals = useMeals(profileId, "all");

  const [query, setQuery] = useState("");
  const [list, setList] = useState<ListName>("recent");
  const [chosen, setChosen] = useState<LogTarget | null>(null);
  /** The search the member asked the providers about, or null before they ask. */
  const [askedOnline, setAskedOnline] = useState<string | null>(null);
  const [sheet, setSheet] = useState<OpenSheet | null>(null);
  const providerFoods = useRef(new Map<string, ProviderFood>());

  const q = query.trim();
  const searching = q.length >= MIN_SEARCH;
  const foodSearch = useFoodSearch(profileId, q, searching);
  const onlineFor = askedOnline !== null && askedOnline === q ? q : null;
  const off = useProviderSearch(profileId, SERVER_PROVIDER.openFoodFacts, q, onlineFor !== null);
  const usda = useProviderSearch(profileId, SERVER_PROVIDER.usda, q, onlineFor !== null);
  const providerQueries = { openFoodFacts: off, usda } as const;

  const meals = useMemo(
    () => (mealTypes.data ? mealOptions(mealTypes.data.mealTypes, asked.meal) : []),
    [mealTypes.data, asked.meal],
  );
  const known = (id: string | undefined) =>
    id !== undefined && meals.some((meal) => meal.id === id) ? id : undefined;
  const target: LogTarget = chosen ?? {
    mealId: known(asked.meal) ?? suggestedMeal(meals, phoneTime()) ?? "",
    date: asked.date ?? today,
  };

  const lists = {
    recent: listOf([recentFoods, recentMeals, mealTypes], () =>
      recentChoices(recentFoods.data?.foods ?? [], recentMeals.data?.meals ?? []),
    ),
    favourites: listOf([favouriteFoods, favouriteMeals, mealTypes], () =>
      favouriteChoices(favouriteFoods.data?.foods ?? [], favouriteMeals.data?.meals ?? []),
    ),
    meals: listOf([allMeals, mealTypes], () => (allMeals.data?.meals ?? []).map(mealChoice)),
  };

  const library: Choice[] | "loading" | null = !searching
    ? null
    : foodSearch.data
      ? searchChoices(foodSearch.data.foods, allMeals.data?.meals ?? [], q)
      : // A search that failed says so as nothing found; Search online is still offered.
        foodSearch.isError
        ? []
        : "loading";

  const onlineAnswers: Record<Provider, ProviderAnswer> | null =
    onlineFor === null
      ? null
      : {
          openFoodFacts: providerAnswer(off),
          usda: providerAnswer(usda),
        };
  // Remember each provider food shown, so the sheet can save it as the provider gave it.
  for (const provider of PROVIDERS) {
    const data = providerQueries[provider].data;
    if (onlineFor !== null && data?.status === "ok") {
      for (const food of data.foods) {
        providerFoods.current.set(`${food.provider}:${food.sourceId}`, food);
      }
    }
  }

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

  /** A provider's food saved to the library, or the one saved before; the sheet's own food otherwise. */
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

  return (
    <AddFoodScreen
      meals={meals}
      target={target}
      query={query}
      list={list}
      lists={lists}
      library={library}
      online={onlineAnswers}
      offline={!online}
      units={(settings.data?.settings ?? DEFAULT_SETTINGS).units}
      links={{
        // Scanning is T1.17; until then the link says so.
        scan: { to: "/log/scan" },
        // The food editor and a meal's own screen are connected with T1.18.
        newFood: () => ({ to: "/foods" }),
        meal: () => ({ to: "/foods" }),
      }}
      sheet={sheet ? { choice: sheet.choice, status: sheet.status } : null}
      actions={{
        onTarget: setChosen,
        onQuery: setQuery,
        onList: setList,
        onSearchOnline: () => setAskedOnline(q),
        onRetryProvider: (provider) => void providerQueries[provider].refetch(),
        onRetryLists: () => {
          for (const part of [
            mealTypes,
            recentFoods,
            recentMeals,
            favouriteFoods,
            favouriteMeals,
            allMeals,
          ]) {
            if (part.isError) void part.refetch();
          }
        },
        onPick: (choice) =>
          setSheet({
            choice,
            status: "ready",
            provider: providerFoods.current.get(choice.id) ?? null,
            saved: null,
            foodId: newId(),
            entryId: newId(),
          }),
        onLog: (request) => void log(request),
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
        onCloseSheet: () => setSheet(null),
      }}
    />
  );
}

/** Add food (feature spec §4), on the signed-in member's own data. */
export function AddFoodPage(asked: { date?: LocalDate; meal?: string }) {
  return (
    <SignedInFrame place="log" title={strings.log.title}>
      {(me) => <AddFoodContent key={me.member.id} me={me} asked={asked} />}
    </SignedInFrame>
  );
}
