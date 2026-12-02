import { TriangleAlert } from "lucide-react";
import { strings } from "../../strings";
import { Sheet } from "../../ui/Sheet";
import { energyAmount, nutrientAmount } from "../today/format";
import { MACROS, type TodayUnits } from "../today/types";
import { basisLabel, markName } from "./ChoiceRow";
import { comparable } from "./logging";
import type { FoodChoice, SourceAnswer } from "./types";

const t = strings.log.sources;

/**
 * Other sources (feature spec §6): what every source says about one barcode,
 * side by side, per 100 g or 100 ml where it can be, each on its own basis
 * where it cannot. A source that is down says so in its own place. Choosing
 * one puts it in the log sheet; looking saves nothing.
 */
export function OtherSourcesSheet({
  code,
  answers,
  current,
  units,
  onChoose,
  onClose,
}: {
  /** The barcode, as printed. */
  code: string;
  answers: SourceAnswer[];
  /** The ID of the food the log sheet has now. */
  current: string;
  units: TodayUnits;
  onChoose: (choice: FoodChoice) => void;
  onClose: () => void;
}) {
  const unknown = (
    <>
      <span aria-hidden="true">{strings.today.unknown}</span>
      <span className="sr-only">{strings.today.unknownLabel}</span>
    </>
  );
  return (
    <Sheet open onClose={onClose} title={t.title}>
      <p className="px-4 text-subhead text-ink-secondary">{t.intro(code)}</p>
      <ul className="mt-3 flex flex-col gap-3 px-4">
        {answers.map(({ source, answer }) => {
          const name = markName(source);
          if (answer === "failed" || answer === "none") {
            return (
              <li key={source} className="rounded-md border border-rule p-3">
                <p className="text-subhead font-semibold">{name}</p>
                <p className="mt-1 flex items-start gap-2 text-subhead text-ink-secondary">
                  {answer === "failed" ? (
                    <TriangleAlert
                      aria-hidden="true"
                      size={18}
                      className="mt-0.5 flex-none text-warn"
                    />
                  ) : null}
                  {answer === "failed" ? t.down(name) : t.none(name)}
                </p>
              </li>
            );
          }
          const { per, nutrients } = comparable(answer);
          const perLabel =
            per === "100g"
              ? t.per100g
              : per === "100ml"
                ? t.per100ml
                : t.perBasis(basisLabel(answer.food));
          const inUse = answer.id === current;
          return (
            <li
              key={source}
              className={`rounded-md border p-3 ${inUse ? "border-accent" : "border-rule"}`}
            >
              <p className="text-subhead font-semibold">{name}</p>
              <p className="text-body">{answer.food.name}</p>
              {answer.food.brand ? (
                <p className="text-footnote text-ink-secondary">{answer.food.brand}</p>
              ) : null}
              <dl className="mt-2 grid grid-cols-4 gap-2">
                <div>
                  <dt className="text-footnote text-ink-secondary">{t.energy}</dt>
                  <dd className="text-subhead font-semibold">
                    {nutrients.energy === undefined
                      ? unknown
                      : energyAmount(nutrients.energy, units.energy)}
                  </dd>
                </div>
                {MACROS.map((key) => {
                  const value = nutrients[key];
                  return (
                    <div key={key}>
                      <dt className="text-footnote text-ink-secondary">{strings.nutrients[key]}</dt>
                      <dd className="text-subhead font-semibold">
                        {value === undefined ? unknown : nutrientAmount(value, "g", units.energy)}
                      </dd>
                    </div>
                  );
                })}
              </dl>
              <div className="mt-1 flex items-center justify-between gap-3">
                <p className="text-footnote text-ink-secondary">{perLabel}</p>
                <button
                  type="button"
                  disabled={inUse}
                  aria-label={inUse ? undefined : t.chooseFrom(name)}
                  onClick={() => onChoose(answer)}
                  className="transition-ff inline-flex min-h-touch items-center rounded-sm px-3 font-semibold text-accent hover:bg-surface-sunk disabled:cursor-default disabled:text-ink-secondary disabled:hover:bg-transparent"
                >
                  {inUse ? t.using : t.use}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}
