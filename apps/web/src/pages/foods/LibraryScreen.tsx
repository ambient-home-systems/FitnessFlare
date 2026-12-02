import { ChevronRight, Plus, Search, Star } from "lucide-react";
import { strings } from "../../strings";
import { AppLink, type Target } from "../../ui/AppLink";
import { BUTTON_BASE, BUTTON_VARIANTS } from "../../ui/Button";
import { Card, Rows } from "../../ui/Card";
import { FIELD } from "../../ui/Field";
import { ScreenProblem } from "../../ui/ScreenProblem";
import { Segmented } from "../../ui/Segmented";
import { Skeleton } from "../../ui/Skeleton";
import { basisLabel } from "../log/ChoiceRow";
import { energyAmount } from "../today/format";
import type { EnergyUnit } from "../today/types";
import { mealTotals } from "./meals";
import type { LibraryFood, LibraryMark, Meal } from "./types";

const t = strings.foods.library;

export const LIBRARY_KINDS = ["foods", "meals"] as const;
export type LibraryKind = (typeof LIBRARY_KINDS)[number];
export const LIBRARY_FILTERS = ["all", "yours", "household", "favourites"] as const;
export type LibraryFilter = (typeof LIBRARY_FILTERS)[number];

/** Whose it is, for the filters: Yours holds the member's private ones too. */
const isYours = (mark: LibraryMark) => mark !== "household";

/**
 * The library as a filter and a search show it (feature spec §7): by name;
 * with a search, the member's own first, then the household's. The page
 * uses it on what the phone has saved; T1.8's search does the same on the
 * server.
 */
export function filterLibrary<T extends { mark: LibraryMark; favourite: boolean }>(
  list: T[],
  nameOf: (item: T) => string,
  filter: LibraryFilter,
  query: string,
): T[] {
  const words = query.trim().toLowerCase();
  const kept = list.filter(
    (item) =>
      (filter === "all" ||
        (filter === "yours" && isYours(item.mark)) ||
        (filter === "household" && !isYours(item.mark)) ||
        (filter === "favourites" && item.favourite)) &&
      (words === "" || nameOf(item).toLowerCase().includes(words)),
  );
  return kept.sort((a, b) => {
    if (words !== "" && isYours(a.mark) !== isYours(b.mark)) return isYours(a.mark) ? -1 : 1;
    return nameOf(a).localeCompare(nameOf(b));
  });
}

function Row({
  link,
  name,
  line,
  mark,
  favourite,
}: {
  link: Target;
  name: string;
  line: string;
  mark: LibraryMark;
  favourite: boolean;
}) {
  return (
    <AppLink
      link={link}
      className="transition-ff flex min-h-touch items-center gap-3 py-3 pr-4 text-ink no-underline hover:bg-surface-sunk"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-body">{name}</span>
        <span className="block text-footnote text-ink-secondary">{line}</span>
      </span>
      {favourite ? (
        <Star
          aria-label={strings.log.rows.favourite}
          size={16}
          className="flex-none fill-accent text-accent"
        />
      ) : null}
      <span className="flex-none text-footnote text-ink-secondary">{strings.log.marks[mark]}</span>
      <ChevronRight aria-hidden="true" size={18} className="flex-none text-ink-secondary" />
    </AppLink>
  );
}

/**
 * The Foods place (feature spec §7): Foods and Meals, a search and a filter,
 * and New food or New meal at the top. A row names the food and its mark,
 * never another member.
 */
export function LibraryScreen({
  kind,
  filter,
  query,
  foods,
  meals,
  unit,
  links,
  onKind,
  onFilter,
  onQuery,
  onRetry,
}: {
  kind: LibraryKind;
  filter: LibraryFilter;
  query: string;
  /** What the filter and search leave, in order. */
  foods: LibraryFood[] | "loading" | "failed";
  meals: Meal[] | "loading" | "failed";
  unit: EnergyUnit;
  links: {
    newFood: Target;
    newMeal: Target;
    food: (id: string) => Target;
    meal: (id: string) => Target;
  };
  onKind: (kind: LibraryKind) => void;
  onFilter: (filter: LibraryFilter) => void;
  onQuery: (query: string) => void;
  onRetry: () => void;
}) {
  const list = kind === "foods" ? foods : meals;
  const searchLabel = t.search[kind];
  return (
    <>
      <Segmented
        label={t.kinds.label}
        value={kind}
        options={LIBRARY_KINDS.map((k) => ({ value: k, label: t.kinds[k] }))}
        onChange={onKind}
      />
      <div className="relative">
        <label htmlFor="library-search" className="sr-only">
          {searchLabel}
        </label>
        <Search
          aria-hidden="true"
          size={20}
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-secondary"
        />
        <input
          id="library-search"
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          value={query}
          placeholder={searchLabel}
          onChange={(event) => onQuery(event.target.value)}
          className={`${FIELD} pl-10`}
        />
      </div>
      <Segmented
        label={t.filters.label}
        value={filter}
        options={LIBRARY_FILTERS.map((f) => ({ value: f, label: t.filters[f] }))}
        onChange={onFilter}
      />
      <AppLink
        link={kind === "foods" ? links.newFood : links.newMeal}
        className={`${BUTTON_BASE} ${BUTTON_VARIANTS.secondary} w-full`}
      >
        <Plus aria-hidden="true" size={20} />
        {kind === "foods" ? t.newFood : t.newMeal}
      </AppLink>

      {list === "loading" ? (
        <Card>
          <p className="sr-only">{strings.common.loading}</p>
          <div aria-hidden="true" className="flex flex-col gap-5">
            {[0, 1, 2, 3].map((n) => (
              <div key={n}>
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="mt-2 h-3 w-1/3" />
              </div>
            ))}
          </div>
        </Card>
      ) : list === "failed" ? (
        <ScreenProblem title={t.loadFailed.title} body={t.loadFailed.body} onRetry={onRetry} />
      ) : list.length === 0 ? (
        <Card>
          <p className="text-subhead text-ink-secondary">
            {query.trim() !== ""
              ? t.empty.search(query.trim())
              : filter !== "all"
                ? t.empty.filtered
                : t.empty[kind]}
          </p>
        </Card>
      ) : (
        <Card flush label={t.kinds[kind]}>
          <Rows>
            {kind === "foods"
              ? (list as LibraryFood[]).map((food) => {
                  const energy = food.food.nutrients.energy;
                  const rest = strings.log.rows.perBasis(
                    energy === undefined ? strings.today.unknown : energyAmount(energy, unit),
                    basisLabel(food.food),
                  );
                  return (
                    <li key={food.id}>
                      <Row
                        link={links.food(food.id)}
                        name={food.food.name}
                        line={
                          food.food.brand ? strings.log.rows.withBrand(food.food.brand, rest) : rest
                        }
                        mark={food.mark}
                        favourite={food.favourite}
                      />
                    </li>
                  );
                })
              : (list as Meal[]).map((meal) => (
                  <li key={meal.id}>
                    <Row
                      link={links.meal(meal.id)}
                      name={meal.name}
                      line={strings.log.rows.mealItems(
                        meal.items.length,
                        energyAmount(mealTotals(meal).energy ?? 0, unit),
                      )}
                      mark={meal.mark}
                      favourite={meal.favourite}
                    />
                  </li>
                ))}
          </Rows>
        </Card>
      )}
    </>
  );
}
