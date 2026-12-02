import { ChevronDown, Plus } from "lucide-react";
import { strings } from "../../strings";
import { AppLink, type Target } from "../../ui/AppLink";
import { amountLabel, energyAmount, energyNumber } from "./format";
import { entryAmounts, itemAmounts, mealAmounts } from "./reading";
import type { DiaryEntry, EnergyUnit, MealSection } from "./types";

const t = strings.today;

/** A row's energy, or a dash when the food does not state it. */
function EnergyCell({ kcal, unit }: { kcal: number | undefined; unit: EnergyUnit }) {
  return kcal === undefined ? (
    <span className="flex-none text-body text-ink-secondary">
      <span aria-hidden="true">{t.unknown}</span>
      <span className="sr-only">{t.unknownLabel}</span>
    </span>
  ) : (
    <span className="flex-none text-body text-ink-secondary">{energyNumber(kcal, unit)}</span>
  );
}

/** One entry: the food's name, the amount as logged (and its brand), and its energy. */
function EntryRow({
  entry,
  unit,
  onOpen,
}: {
  entry: DiaryEntry;
  unit: EnergyUnit;
  onOpen: (id: string) => void;
}) {
  const amount = amountLabel(entry.food, entry.quantity, entry.measure);
  return (
    <button
      type="button"
      onClick={() => onOpen(entry.id)}
      className="transition-ff flex min-h-touch w-full items-center gap-3 py-3 pr-4 text-left hover:bg-surface-sunk"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-body">{entry.food.name}</span>
        <span className="block text-footnote text-ink-secondary">
          {entry.food.brand ? t.meals.amountWithBrand(amount, entry.food.brand) : amount}
        </span>
      </span>
      <EnergyCell kcal={entryAmounts(entry).energy} unit={unit} />
    </button>
  );
}

/**
 * One meal type's card (feature spec §3.4): its name and energy for the day
 * with "+" to add to it, then a row per entry. A logged meal is one row that
 * opens to show its entries. An empty card is its header alone.
 */
export function MealCard({
  meal,
  unit,
  addFood,
  open,
  onToggle,
  onOpenEntry,
  onDeleteMeal,
}: {
  meal: MealSection;
  unit: EnergyUnit;
  /** Add food, for this meal and day. */
  addFood: Target;
  /** The logged meals shown open. */
  open: string[];
  onToggle: (id: string) => void;
  onOpenEntry: (id: string) => void;
  onDeleteMeal: (id: string) => void;
}) {
  const energy = mealAmounts(meal).energy ?? 0;
  const headingId = `meal-${meal.id}`;
  return (
    <section aria-labelledby={headingId} className="rounded-md bg-surface shadow-card">
      <header className="flex items-center gap-2 py-1 pr-1 pl-4">
        <h2 id={headingId} className="min-w-0 flex-1 py-2 text-body font-bold">
          {meal.name}{" "}
          <span className="ml-1 text-subhead font-normal text-ink-secondary">
            {energyAmount(energy, unit)}
          </span>
        </h2>
        <AppLink
          link={addFood}
          aria-label={t.meals.add(meal.name)}
          className="transition-ff grid min-h-touch min-w-touch flex-none place-items-center rounded-sm text-accent hover:bg-surface-sunk"
        >
          <Plus aria-hidden="true" size={24} />
        </AppLink>
      </header>
      {meal.items.length > 0 ? (
        <ul className="[&>li]:ml-4 [&>li]:border-t [&>li]:border-rule">
          {meal.items.map((item) => {
            if (item.kind === "entry") {
              return (
                <li key={item.entry.id}>
                  <EntryRow entry={item.entry} unit={unit} onOpen={onOpenEntry} />
                </li>
              );
            }
            const isOpen = open.includes(item.id);
            const listId = `logged-${item.id}`;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onToggle(item.id)}
                  aria-expanded={isOpen}
                  aria-controls={listId}
                  className="transition-ff flex min-h-touch w-full items-center gap-3 py-3 pr-4 text-left hover:bg-surface-sunk"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-body">{item.name}</span>
                    <span className="block text-footnote text-ink-secondary">
                      {t.meals.items(item.entries.length)}
                    </span>
                  </span>
                  <EnergyCell kcal={itemAmounts(item).energy} unit={unit} />
                  <ChevronDown
                    aria-hidden="true"
                    size={20}
                    className={`transition-ff flex-none text-ink-secondary ${isOpen ? "rotate-180" : ""}`}
                  />
                </button>
                {isOpen ? (
                  <div id={listId}>
                    <ul className="[&>li]:border-t [&>li]:border-rule [&>li]:ml-4">
                      {item.entries.map((entry) => (
                        <li key={entry.id}>
                          <EntryRow entry={entry} unit={unit} onOpen={onOpenEntry} />
                        </li>
                      ))}
                    </ul>
                    <div className="ml-4 flex justify-end border-t border-rule py-1 pr-1">
                      <button
                        type="button"
                        onClick={() => onDeleteMeal(item.id)}
                        aria-label={t.meals.deleteAllOf(item.name)}
                        className="transition-ff inline-flex min-h-touch items-center rounded-sm px-3 font-semibold text-danger hover:bg-surface-sunk"
                      >
                        {t.meals.deleteAll}
                      </button>
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
