import { ChevronRight, Droplet } from "lucide-react";
import { strings } from "../../strings";
import { Card } from "../../ui/Card";
import { waterAmount, waterNumber } from "./format";
import { barShare, waterButtons } from "./reading";
import type { WaterContainer, WaterLog, WaterUnit } from "./types";

const t = strings.today.water;

/**
 * Water, under the meals (feature spec §3.6): what was drunk against the
 * goal, a quick-add button per container (three at most, the rest under
 * More), and another amount. Pressing the total lists the day's water.
 */
export function WaterCard({
  entries,
  goalMl,
  containers,
  unit,
  offline,
  onAdd,
  onOther,
  onEntries,
}: {
  entries: WaterLog[];
  goalMl: number | null;
  containers: WaterContainer[];
  unit: WaterUnit;
  offline: boolean;
  /** Logs one of a container at once; the built-in one has the ID "built-in". */
  onAdd: (container: WaterContainer) => void;
  /** Opens the sheet with another amount, and the containers past the first three. */
  onOther: () => void;
  onEntries: () => void;
}) {
  const drunk = entries.reduce((sum, entry) => sum + entry.amountMl, 0);
  const { buttons, more } = waterButtons(containers, unit);
  const drunkText = waterAmount(drunk, unit);
  const reached = goalMl !== null && drunk >= goalMl;
  const lineId = "water-needs-connection";
  return (
    <Card label={t.title} flush>
      <button
        type="button"
        onClick={onEntries}
        className="transition-ff flex min-h-touch w-full items-center gap-3 rounded-t-md px-4 pt-4 pb-3 text-left hover:bg-surface-sunk"
      >
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-3">
            <span className="text-body font-bold">{t.title}</span>
            <span className="text-subhead text-ink-secondary">
              {goalMl === null
                ? drunkText
                : t.of(waterNumber(drunk, unit), waterAmount(goalMl, unit))}
            </span>
          </span>
          {goalMl !== null ? (
            <span
              aria-hidden="true"
              className="mt-2 block h-1.5 overflow-hidden rounded-pill bg-rule"
            >
              <span
                className="block h-full rounded-pill bg-accent"
                style={{ width: `${barShare(drunk, goalMl) * 100}%` }}
              />
            </span>
          ) : null}
          {reached ? (
            <span className="mt-1 block text-footnote font-semibold text-accent">{t.reached}</span>
          ) : null}
        </span>
        <span className="sr-only">{t.showEntries}</span>
        <ChevronRight aria-hidden="true" size={20} className="flex-none text-ink-secondary" />
      </button>
      <div className="flex flex-wrap gap-2 px-4 pb-4">
        {buttons.map((container) => {
          const size = waterAmount(container.sizeMl, unit);
          return (
            <button
              key={container.id}
              type="button"
              disabled={offline}
              aria-describedby={offline ? lineId : undefined}
              onClick={() => onAdd(container)}
              className="transition-ff inline-flex min-h-touch items-center gap-1.5 rounded-pill border border-rule-strong px-3 text-subhead font-semibold text-accent hover:bg-surface-sunk disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Droplet aria-hidden="true" size={18} />
              <span className="sr-only">{t.addPrefix}</span>
              <span>{container.name ? t.add(container.name, size) : size}</span>
              {container.name ? null : <span className="sr-only">{t.ofWater}</span>}
            </button>
          );
        })}
        <button
          type="button"
          disabled={offline}
          aria-describedby={offline ? lineId : undefined}
          onClick={onOther}
          className="transition-ff inline-flex min-h-touch items-center rounded-pill px-3 text-subhead font-semibold text-accent hover:bg-surface-sunk disabled:cursor-not-allowed disabled:opacity-40"
        >
          {more.length > 0 ? t.more : t.other}
        </button>
        {offline ? (
          <p id={lineId} className="w-full text-footnote text-ink-secondary">
            {t.needsConnection}
          </p>
        ) : null}
      </div>
    </Card>
  );
}
