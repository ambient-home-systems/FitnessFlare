import { Check } from "lucide-react";
import { useState } from "react";
import { strings } from "../../../strings";
import { Button } from "../../../ui/Button";
import { Sheet } from "../../../ui/Sheet";
import { filterExercises } from "../format";
import type { ExerciseListItem, LibraryFilters } from "../types";
import {
  exerciseLine,
  type FilterKind,
  FilterSheet,
  RowEnd,
  SearchAndFilters,
} from "./LibraryScreen";

const t = strings.training.library;

const ALL: LibraryFilters = { muscle: null, equipment: null, whose: "all" };

function ChoiceRow({
  item,
  ticked,
  onToggle,
}: {
  item: ExerciseListItem;
  ticked: boolean;
  onToggle: () => void;
}) {
  return (
    <li>
      <label className="flex min-h-touch cursor-pointer items-center gap-3 py-3 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-focus">
        <input type="checkbox" checked={ticked} onChange={onToggle} className="sr-only" />
        <span
          aria-hidden="true"
          className={`grid size-6 flex-none place-items-center rounded-pill border-2 ${
            ticked ? "border-accent bg-accent text-on-accent" : "border-rule-strong"
          }`}
        >
          {ticked ? <Check size={16} strokeWidth={3} /> : null}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-body">{item.name}</span>
          <span className="block text-footnote text-ink-secondary">{exerciseLine(item)}</span>
        </span>
        <RowEnd item={item} />
      </label>
    </li>
  );
}

/**
 * The library opened to choose from (feature spec §41.1), from a routine's
 * or a workout's "Add exercise": the same search and filters, a tick on each
 * row so several are added together, and before anything is typed the
 * exercises used most lately first. It searches on the phone, so it works
 * with no connection.
 */
export function ExerciseChooserSheet({
  exercises,
  recent,
  initialTicked = [],
  initialQuery = "",
  onAdd,
  onClose,
}: {
  /** The whole library, as the phone keeps it. */
  exercises: ExerciseListItem[];
  /** The refs of the exercises used most lately, newest first. */
  recent: string[];
  initialTicked?: string[];
  initialQuery?: string;
  onAdd: (refs: string[]) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [filters, setFilters] = useState<LibraryFilters>(ALL);
  const [open, setOpen] = useState<FilterKind | null>(null);
  const [ticked, setTicked] = useState<string[]>(initialTicked);
  const toggle = (ref: string) =>
    setTicked((list) => (list.includes(ref) ? list.filter((r) => r !== ref) : [...list, ref]));

  const found = filterExercises(exercises, filters, query);
  const untouched = query.trim() === "" && filters === ALL;
  const recentRows = untouched
    ? recent
        .map((ref) => exercises.find((item) => item.ref === ref))
        .filter((item): item is ExerciseListItem => item !== undefined)
    : [];
  const rest = found.filter((item) => !recentRows.includes(item));

  const group = (title: string | null, rows: ExerciseListItem[]) =>
    rows.length === 0 ? null : (
      <section aria-label={title ?? t.chooser.all}>
        {title ? (
          <h3 className="px-4 pt-3 text-footnote font-semibold text-ink-secondary">{title}</h3>
        ) : null}
        <ul className="[&>li+li]:border-t [&>li+li]:border-rule [&>li]:ml-4 [&>li]:pr-4">
          {rows.map((item) => (
            <ChoiceRow
              key={item.ref}
              item={item}
              ticked={ticked.includes(item.ref)}
              onToggle={() => toggle(item.ref)}
            />
          ))}
        </ul>
      </section>
    );

  return (
    <Sheet open onClose={onClose} title={t.chooser.title}>
      <div className="flex flex-col gap-3 px-4 pb-2">
        <SearchAndFilters
          id="exercise-chooser-search"
          query={query}
          filters={filters}
          onQuery={setQuery}
          onOpenFilter={setOpen}
        />
      </div>
      <div>
        {found.length === 0 ? (
          <p className="px-4 py-3 text-subhead text-ink-secondary">
            {t.nothingFound(query.trim())}
          </p>
        ) : (
          <>
            {group(t.chooser.recent, recentRows)}
            {group(recentRows.length > 0 ? t.chooser.all : null, rest)}
          </>
        )}
      </div>
      <div className="sticky bottom-0 border-t border-rule bg-surface px-4 pt-3 pb-4">
        <Button full disabled={ticked.length === 0} onClick={() => onAdd(ticked)}>
          {t.chooser.add(ticked.length)}
        </Button>
      </div>
      {open ? (
        <FilterSheet
          kind={open}
          filters={filters}
          onFilters={setFilters}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </Sheet>
  );
}
