import { EQUIPMENT, type Equipment, MUSCLES, type Muscle } from "@fitnessflare/schema";
import { ChevronDown, ChevronRight, Plus, Search, Star } from "lucide-react";
import { strings } from "../../../strings";
import { AppLink, type Target } from "../../../ui/AppLink";
import { BUTTON_BASE, BUTTON_VARIANTS, Button } from "../../../ui/Button";
import { Card, Rows } from "../../../ui/Card";
import { ChoiceList } from "../../../ui/ChoiceList";
import { FIELD } from "../../../ui/Field";
import { Notice } from "../../../ui/Notice";
import { ScreenProblem } from "../../../ui/ScreenProblem";
import { Sheet } from "../../../ui/Sheet";
import { Skeleton } from "../../../ui/Skeleton";
import type { ExerciseListItem, LibraryFilters, WhoseFilter } from "../types";

const t = strings.training;
const l = t.library;

export type FilterKind = "muscle" | "equipment" | "whose";

/** A row's line under the name: the muscle it mainly works, and its equipment. */
export function exerciseLine(item: ExerciseListItem): string {
  const muscle = item.primaryMuscles[0];
  const equipment = t.equipment[item.equipment];
  return muscle ? t.pair(t.musclesTitle[muscle], equipment) : equipment;
}

/** The star and the mark at a row's end; a catalog row has no mark (§38.6). */
export function RowEnd({ item }: { item: ExerciseListItem }) {
  return (
    <>
      {item.starred ? (
        <Star aria-label={t.starred} size={16} className="flex-none fill-accent text-accent" />
      ) : null}
      {item.mark ? (
        <span className="flex-none text-footnote text-ink-secondary">{t.marks[item.mark]}</span>
      ) : null}
    </>
  );
}

function ExerciseRow({ item, link }: { item: ExerciseListItem; link: Target }) {
  return (
    <li>
      <AppLink
        link={link}
        className="transition-ff flex min-h-touch items-center gap-3 py-3 text-ink no-underline"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-body">{item.name}</span>
          <span className="block text-footnote text-ink-secondary">{exerciseLine(item)}</span>
        </span>
        <RowEnd item={item} />
        <ChevronRight aria-hidden="true" size={18} className="flex-none text-ink-secondary" />
      </AppLink>
    </li>
  );
}

/** A filter's button: its name, and what it is set to when it is set. */
function FilterButton({
  label,
  value,
  onOpen,
}: {
  label: string;
  value: string | null;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-haspopup="dialog"
      className={`transition-ff inline-flex min-h-touch min-w-0 flex-1 items-center justify-center gap-1 rounded-pill border px-3 text-subhead font-semibold ${
        value
          ? "border-accent bg-accent text-on-accent"
          : "border-rule-strong bg-surface text-ink hover:bg-surface-sunk"
      }`}
    >
      <span className="truncate">{value ?? label}</span>
      <ChevronDown aria-hidden="true" size={16} className="flex-none" />
      {value ? <span className="sr-only">{`, ${label}`}</span> : null}
    </button>
  );
}

/** One filter's sheet of choices. */
export function FilterSheet({
  kind,
  filters,
  onFilters,
  onClose,
}: {
  kind: FilterKind;
  filters: LibraryFilters;
  onFilters: (filters: LibraryFilters) => void;
  onClose: () => void;
}) {
  const ANY = "any";
  return (
    <Sheet open onClose={onClose} title={l.filters[kind]}>
      <div className="overflow-y-auto px-4 pb-4">
        {kind === "muscle" ? (
          <ChoiceList<Muscle | typeof ANY>
            label={l.filters.muscle}
            value={filters.muscle ?? ANY}
            options={[
              { value: ANY, label: l.filters.anyMuscle },
              ...MUSCLES.map((m) => ({ value: m, label: t.musclesTitle[m] })),
            ]}
            onChange={(value) => {
              onFilters({ ...filters, muscle: value === ANY ? null : value });
              onClose();
            }}
          />
        ) : kind === "equipment" ? (
          <ChoiceList<Equipment | typeof ANY>
            label={l.filters.equipment}
            value={filters.equipment ?? ANY}
            options={[
              { value: ANY, label: l.filters.anyEquipment },
              ...EQUIPMENT.map((e) => ({ value: e, label: t.equipment[e] })),
            ]}
            onChange={(value) => {
              onFilters({ ...filters, equipment: value === ANY ? null : value });
              onClose();
            }}
          />
        ) : (
          <ChoiceList<WhoseFilter>
            label={l.filters.whose}
            value={filters.whose}
            options={(["all", "starred", "yours", "household"] as const).map((w) => ({
              value: w,
              label: l.whose[w],
            }))}
            onChange={(value) => {
              onFilters({ ...filters, whose: value });
              onClose();
            }}
          />
        )}
      </div>
    </Sheet>
  );
}

/** The search field and the three filters, shared by the library and its chooser. */
export function SearchAndFilters({
  id,
  query,
  filters,
  onQuery,
  onOpenFilter,
}: {
  id: string;
  query: string;
  filters: LibraryFilters;
  onQuery: (query: string) => void;
  onOpenFilter: (kind: FilterKind) => void;
}) {
  return (
    <>
      <div className="relative">
        <label htmlFor={id} className="sr-only">
          {l.search}
        </label>
        <Search
          aria-hidden="true"
          size={20}
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-secondary"
        />
        <input
          id={id}
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          value={query}
          placeholder={l.search}
          onChange={(event) => onQuery(event.target.value)}
          className={`${FIELD} pl-10`}
        />
      </div>
      <div className="flex gap-2">
        <FilterButton
          label={l.filters.muscle}
          value={filters.muscle ? t.musclesTitle[filters.muscle] : null}
          onOpen={() => onOpenFilter("muscle")}
        />
        <FilterButton
          label={l.filters.equipment}
          value={filters.equipment ? t.equipment[filters.equipment] : null}
          onOpen={() => onOpenFilter("equipment")}
        />
        <FilterButton
          label={l.filters.whose}
          value={filters.whose === "all" ? null : l.whose[filters.whose]}
          onOpen={() => onOpenFilter("whose")}
        />
      </div>
    </>
  );
}

export function ListLoading() {
  return (
    <Card>
      <p className="sr-only">{strings.common.loading}</p>
      <div aria-hidden="true" className="flex flex-col gap-5">
        {[0, 1, 2, 3, 4].map((n) => (
          <div key={n}>
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="mt-2 h-3 w-1/3" />
          </div>
        ))}
      </div>
    </Card>
  );
}

/**
 * The exercise library (feature spec §41.1): the catalog's exercises and the
 * member's and household's own in one list, searched on the phone as each
 * letter is typed, with three filters and "New exercise" at the top. Before
 * the catalog is brought in it holds only the household's own, and says so.
 */
export function LibraryScreen({
  exercises,
  query,
  filters,
  catalogSetUp,
  offline,
  openFilter,
  links,
  onQuery,
  onFilters,
  onOpenFilter,
  onRetry,
}: {
  /** What the filters and the search leave, in order (`filterExercises()`). */
  exercises: ExerciseListItem[] | "loading" | "failed";
  query: string;
  filters: LibraryFilters;
  /** Whether the catalog has been brought in (§55). */
  catalogSetUp: boolean;
  offline: boolean;
  openFilter: FilterKind | null;
  links: {
    exercise: (ref: string) => Target;
    newExercise: Target;
    /** A new exercise with the name typed filled in. */
    newNamed: (name: string) => Target;
  };
  onQuery: (query: string) => void;
  onFilters: (filters: LibraryFilters) => void;
  onOpenFilter: (kind: FilterKind | null) => void;
  onRetry: () => void;
}) {
  const typed = query.trim();
  const filtered = filters.muscle !== null || filters.equipment !== null || filters.whose !== "all";
  return (
    <>
      <SearchAndFilters
        id="exercise-search"
        query={query}
        filters={filters}
        onQuery={onQuery}
        onOpenFilter={onOpenFilter}
      />
      {offline ? (
        <Button variant="secondary" full disabled icon={<Plus aria-hidden="true" size={20} />}>
          {l.newExercise}
        </Button>
      ) : (
        <AppLink
          link={links.newExercise}
          className={`${BUTTON_BASE} ${BUTTON_VARIANTS.secondary} w-full`}
        >
          <Plus aria-hidden="true" size={20} />
          {l.newExercise}
        </AppLink>
      )}
      {offline ? <p className="px-1 text-footnote text-ink-secondary">{l.offline}</p> : null}
      {catalogSetUp ? null : <Notice>{l.notSetUp}</Notice>}

      {exercises === "loading" ? (
        <ListLoading />
      ) : exercises === "failed" ? (
        <ScreenProblem title={l.loadFailed.title} body={l.loadFailed.body} onRetry={onRetry} />
      ) : exercises.length === 0 ? (
        <Card>
          <p className="text-subhead text-ink-secondary">
            {typed !== ""
              ? l.nothingFound(typed)
              : filtered
                ? l.filtered
                : catalogSetUp
                  ? l.filtered
                  : l.noOwn}
          </p>
          {typed !== "" && !offline ? (
            <AppLink
              link={links.newNamed(typed)}
              className={`${BUTTON_BASE} ${BUTTON_VARIANTS.plain} mt-2 -ml-4`}
            >
              <Plus aria-hidden="true" size={20} />
              {l.newNamed(typed)}
            </AppLink>
          ) : null}
        </Card>
      ) : (
        <>
          <p className="px-1 text-footnote text-ink-secondary">{l.count(exercises.length)}</p>
          <Card flush label={l.title}>
            <Rows>
              {exercises.map((item) => (
                <ExerciseRow key={item.ref} item={item} link={links.exercise(item.ref)} />
              ))}
            </Rows>
          </Card>
        </>
      )}
      {openFilter ? (
        <FilterSheet
          kind={openFilter}
          filters={filters}
          onFilters={onFilters}
          onClose={() => onOpenFilter(null)}
        />
      ) : null}
    </>
  );
}
