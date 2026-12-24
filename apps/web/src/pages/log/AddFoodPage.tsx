import {
  DEFAULT_SETTINGS,
  type LocalDate,
  type MeResponse,
  type ProviderFood,
} from "@fitnessflare/schema";
import { useRef, useState } from "react";
import {
  useFoodSearch,
  useFoods,
  useMeals,
  useProviderSearch,
  useRecentMeals,
} from "../../api/log";
import { useRecentFoods, useSettings } from "../../api/today";
import { useOnline } from "../../api/useOnline";
import { isOpen, useWaitingWorkouts } from "../../api/workoutStore";
import { SignedInFrame } from "../../shell/SignedInFrame";
import { strings } from "../../strings";
import { foodsLinks } from "../foods/shared";
import { useToday } from "../today/useToday";
import { trainingLinks } from "../training/links";
import { startLink, workoutLink } from "../training/workout/addresses";
import { AddFoodScreen, type ListName, PROVIDERS } from "./AddFoodScreen";
import {
  favouriteChoices,
  mealChoice,
  providerAnswer,
  recentChoices,
  SERVER_PROVIDER,
  searchChoices,
} from "./fromLibrary";
import { MIN_SEARCH } from "./logging";
import type { Choice, Provider, ProviderAnswer } from "./types";
import { useLogSheet, useLogTarget } from "./useLogSheet";

/** A list as the screen draws it: its choices, or loading, or failed with nothing saved to show. */
function listOf(
  parts: { data?: unknown; isError: boolean }[],
  make: () => Choice[],
): Choice[] | "loading" | "failed" {
  if (parts.every((part) => part.data !== undefined)) return make();
  return parts.some((part) => part.isError) ? "failed" : "loading";
}

function AddFoodContent({
  me,
  asked,
}: {
  me: MeResponse;
  asked: { date?: LocalDate; meal?: string };
}) {
  const profileId = me.member.id;
  const online = useOnline();
  const today = useToday();

  const settings = useSettings(profileId);
  const { mealTypes, meals, target, setTarget } = useLogTarget(profileId, today, asked);
  const recentFoods = useRecentFoods(profileId, today);
  const recentMeals = useRecentMeals(profileId, today);
  const favouriteFoods = useFoods(profileId, "favourites");
  const favouriteMeals = useMeals(profileId, "favourites");
  const allMeals = useMeals(profileId, "all");

  const [query, setQuery] = useState("");
  const [list, setList] = useState<ListName>("recent");
  /** The search the member asked the providers about, or null before they ask. */
  const [askedOnline, setAskedOnline] = useState<string | null>(null);
  const logSheet = useLogSheet(profileId, today);
  const waiting = useWaitingWorkouts(profileId);
  const { sheet } = logSheet;
  const providerFoods = useRef(new Map<string, ProviderFood>());

  const q = query.trim();
  const searching = q.length >= MIN_SEARCH;
  const foodSearch = useFoodSearch(profileId, q, searching);
  const onlineFor = askedOnline !== null && askedOnline === q ? q : null;
  const off = useProviderSearch(profileId, SERVER_PROVIDER.openFoodFacts, q, onlineFor !== null);
  const usda = useProviderSearch(profileId, SERVER_PROVIDER.usda, q, onlineFor !== null);
  const providerQueries = { openFoodFacts: off, usda } as const;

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

  const open = waiting.find(isOpen);
  return (
    <AddFoodScreen
      meals={meals}
      // The Workout row above the search (feature spec §39): the start sheet, or Resume.
      training={{
        workout: open ? workoutLink(open.id, "log") : startLink("log"),
        open: open !== undefined,
        // "Activity" beside it (T3.24, feature spec §61), with food on or off.
        activity: trainingLinks.addActivity("log"),
      }}
      target={target}
      query={query}
      list={list}
      lists={lists}
      library={library}
      online={onlineAnswers}
      offline={!online}
      units={(settings.data?.settings ?? DEFAULT_SETTINGS).units}
      // A member who does not track food is told where to turn it on (T3.12, feature spec §39).
      foodOff={
        settings.data?.settings.food === false
          ? { settings: { to: "/more/food-and-training" } }
          : undefined
      }
      links={{
        scan: { to: "/log/scan", search: { date: target.date, meal: target.mealId } },
        newFood: (name) => foodsLinks.newFood({ name }),
        meal: foodsLinks.meal,
      }}
      sheet={sheet ? { choice: sheet.choice, status: sheet.status } : null}
      actions={{
        onTarget: setTarget,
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
        onPick: (choice) => logSheet.open(choice, providerFoods.current.get(choice.id) ?? null),
        onLog: logSheet.onLog,
        onSave: logSheet.onSave,
        onStar: logSheet.onStar,
        onCloseSheet: logSheet.close,
      }}
    />
  );
}

/** Add food (feature spec §4), on the signed-in member's own data. */
export function AddFoodPage(asked: { date?: LocalDate; meal?: string }) {
  return (
    <SignedInFrame place="log" title={strings.log.title} titleNoFood={strings.shell.logNoFood}>
      {(me) => <AddFoodContent key={me.member.id} me={me} asked={asked} />}
    </SignedInFrame>
  );
}
