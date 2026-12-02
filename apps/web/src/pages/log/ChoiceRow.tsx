import { ChevronRight, Star } from "lucide-react";
import { strings } from "../../strings";
import { AppLink, type Target } from "../../ui/AppLink";
import { amountLabel, energyAmount } from "../today/format";
import { amountsOf } from "../today/reading";
import type { EnergyUnit, FoodSnapshot } from "../today/types";
import type { Choice, FoodMark } from "./types";

const t = strings.log;

/** A food's basis, as a row names it: "100 g", "250 ml", "1 bar". */
export function basisLabel(food: FoodSnapshot): string {
  const basis = food.basis;
  return basis.unit === "count"
    ? amountLabel(food, basis.amount, { kind: "count" })
    : amountLabel(food, basis.amount, { kind: "unit", unit: basis.unit });
}

export function markName(mark: FoodMark): string {
  return t.marks[mark];
}

/** The line under a food's name: its brand, then its energy for its basis or for what was last logged. */
function foodLine(choice: Extract<Choice, { kind: "food" }>, unit: EnergyUnit, showLast: boolean) {
  const { food } = choice;
  let rest: string;
  if (showLast && choice.last) {
    const energy = amountsOf(food, choice.last.quantity, choice.last.measure).energy;
    rest = t.rows.lastLogged(
      amountLabel(food, choice.last.quantity, choice.last.measure),
      energy === undefined ? strings.today.unknown : energyAmount(energy, unit),
    );
  } else {
    const energy = food.nutrients.energy;
    rest = t.rows.perBasis(
      energy === undefined ? strings.today.unknown : energyAmount(energy, unit),
      basisLabel(food),
    );
  }
  return food.brand ? t.rows.withBrand(food.brand, rest) : rest;
}

const ROW =
  "transition-ff flex min-h-touch w-full items-center gap-3 py-3 pr-4 text-left text-ink no-underline hover:bg-surface-sunk";

/**
 * One food or meal in a list or a search (feature spec §4.2): its name, its
 * brand and energy, and whose it is. A food opens the log sheet; a meal
 * opens its own sheet (T1.4).
 */
export function ChoiceRow({
  choice,
  unit,
  showLast = false,
  onPick,
  mealLink,
}: {
  choice: Choice;
  unit: EnergyUnit;
  /** On Recent: the amount last logged, in place of the basis. */
  showLast?: boolean;
  onPick: (choice: Choice) => void;
  /** Where a meal leads. */
  mealLink: (id: string) => Target;
}) {
  const mark =
    choice.mark === "openFoodFacts" || choice.mark === "usda" ? null : markName(choice.mark);
  const tail = (
    <>
      {choice.kind === "food" && choice.favourite ? (
        <Star
          aria-label={t.rows.favourite}
          size={16}
          className="flex-none fill-accent text-accent"
        />
      ) : null}
      {mark ? <span className="flex-none text-footnote text-ink-secondary">{mark}</span> : null}
      <ChevronRight aria-hidden="true" size={18} className="flex-none text-ink-secondary" />
    </>
  );
  if (choice.kind === "meal") {
    return (
      <AppLink link={mealLink(choice.id)} className={ROW}>
        <span className="min-w-0 flex-1">
          <span className="block text-body">{choice.name}</span>
          <span className="block text-footnote text-ink-secondary">
            {t.rows.mealItems(choice.items, energyAmount(choice.energy, unit))}
          </span>
        </span>
        {tail}
      </AppLink>
    );
  }
  return (
    <button type="button" onClick={() => onPick(choice)} className={ROW}>
      <span className="min-w-0 flex-1">
        <span className="block text-body">{choice.food.name}</span>
        <span className="block text-footnote text-ink-secondary">
          {foodLine(choice, unit, showLast)}
        </span>
      </span>
      {tail}
    </button>
  );
}
