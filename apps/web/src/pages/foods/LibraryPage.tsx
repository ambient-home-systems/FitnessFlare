import type { MeResponse } from "@fitnessflare/schema";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useLibraryFoods } from "../../api/foods";
import { useFoodSearch, useMeals } from "../../api/log";
import { SignedInFrame } from "../../shell/SignedInFrame";
import { strings } from "../../strings";
import { MIN_SEARCH } from "../log/logging";
import { libraryFood, libraryMeal } from "./fromServer";
import {
  filterLibrary,
  type LibraryFilter,
  type LibraryKind,
  LibraryScreen,
} from "./LibraryScreen";
import { foodsLinks, useUnits } from "./shared";
import type { LibraryFood } from "./types";

const isYours = (food: LibraryFood) => food.mark !== "household";

function LibraryContent({ me, kind }: { me: MeResponse; kind: LibraryKind }) {
  const profileId = me.member.id;
  const navigate = useNavigate();
  const { units } = useUnits(profileId);
  const [filter, setFilter] = useState<LibraryFilter>("all");
  const [query, setQuery] = useState("");
  const q = query.trim();
  const searching = q.length >= MIN_SEARCH;
  const all = useLibraryFoods(profileId);
  // A search of two characters or more asks the server, which also reads brands.
  const search = useFoodSearch(profileId, q, searching);
  const meals = useMeals(profileId, "all");

  const foods = (() => {
    const source = searching ? search : all;
    if (!source.data) return source.isError ? ("failed" as const) : ("loading" as const);
    const list = source.data.foods.map((food) => libraryFood(food));
    if (!searching) return filterLibrary(list, (f) => f.food.name, filter, query);
    // The server's matches: the member's own first, then the household's, each by name.
    const kept = filterLibrary(list, (f) => f.food.name, filter, "");
    return [...kept.filter(isYours), ...kept.filter((f) => !isYours(f))];
  })();

  return (
    <LibraryScreen
      kind={kind}
      filter={filter}
      query={query}
      foods={foods}
      meals={
        meals.data
          ? filterLibrary(meals.data.meals.map(libraryMeal), (m) => m.name, filter, query)
          : meals.isError
            ? "failed"
            : "loading"
      }
      unit={units.energy}
      links={{
        newFood: foodsLinks.newFood(),
        newMeal: foodsLinks.newMeal,
        food: foodsLinks.food,
        meal: foodsLinks.meal,
      }}
      onKind={(next) =>
        void navigate({
          ...foodsLinks.library(next === "meals" ? "meals" : undefined),
          replace: true,
        } as never)
      }
      onFilter={setFilter}
      onQuery={setQuery}
      onRetry={() => {
        for (const part of [all, search, meals]) if (part.isError) void part.refetch();
      }}
    />
  );
}

/** The Foods place (feature spec §7), on the signed-in member's library and the household's. */
export function LibraryPage({ kind }: { kind: LibraryKind }) {
  return (
    <SignedInFrame place="foods" title={strings.foods.library.title}>
      {(me) => <LibraryContent key={me.member.id} me={me} kind={kind} />}
    </SignedInFrame>
  );
}
