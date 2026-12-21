import { type LiftUnit, type PlateStock, platesFor } from "@fitnessflare/schema";
import { strings } from "../../../strings";
import { AppLink, type Target } from "../../../ui/AppLink";
import { Button } from "../../../ui/Button";
import { Select } from "../../../ui/Select";
import { Sheet } from "../../../ui/Sheet";
import { liftNumber, liftText } from "./format";
import type { TrainingUnits } from "./types";

const t = strings.workout.plates;

/** A plate's number in its own unit, as the plate is marked: "45", "2.5", "1.25". */
function plateNumber(kg: number, unit: LiftUnit): string {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(liftNumber(kg, unit));
}

/**
 * The plates for a set's weight (§46.2), worked out on the phone by the
 * shared package's one function: the bar, then one side's plates, heaviest
 * first, in words and drawn to scale in one quiet colour. A weight the
 * plates cannot make shows the nearest they can, the lower of two equally
 * near, with a way to use it.
 */
export function PlatesSheet({
  targetKg,
  barKg,
  bars,
  stock,
  plateUnit,
  units,
  setUp,
  settings,
  onUse,
  onBar,
  onClose,
}: {
  /** The set's weight, in kilograms. */
  targetKg: number;
  barKg: number;
  /** The bars that can be chosen for this once, the member's own first. */
  bars: number[];
  stock: readonly PlateStock[];
  /** The unit the plates are marked in, which may differ from the one weights are lifted in. */
  plateUnit: LiftUnit;
  units: TrainingUnits;
  /** False until the member has set up their bar and plates: the usual set is used, and the sheet says so. */
  setUp: boolean;
  settings: Target;
  onUse: (kg: number) => void;
  onBar: (kg: number) => void;
  onClose: () => void;
}) {
  const answer = platesFor(targetKg, barKg, stock);
  const lift = (kg: number) => liftText(kg, units.weight);
  const other = plateUnit !== units.weight;
  const total = other
    ? t.bothUnits(lift(answer.totalKg), liftText(answer.totalKg, plateUnit))
    : lift(answer.totalKg);
  const lighter = targetKg < barKg - 1e-9;
  const gap = Math.abs(answer.totalKg - targetKg);
  const heaviest = Math.max(...stock.map((plate) => plate.kg), 1);

  return (
    <Sheet open title={t.title(lift(targetKg))} onClose={onClose}>
      <div className="flex flex-col gap-4 px-4">
        {setUp ? null : <p className="text-subhead text-ink-secondary">{t.notSetUp}</p>}

        <div>
          <p className="text-body">{t.bar(liftText(barKg, plateUnit))}</p>
          <p className="text-title3 font-bold">
            {answer.perSide.length === 0
              ? t.barAlone
              : t.eachSide(
                  answer.perSide.map((kg) => plateNumber(kg, plateUnit)),
                  t.unit[plateUnit],
                )}
          </p>
          {other ? <p className="text-subhead text-ink-secondary">{t.total(total)}</p> : null}
        </div>

        <PlateDrawing perSide={answer.perSide} heaviest={heaviest} />

        {lighter ? (
          <p className="text-subhead">{t.lighter(lift(barKg))}</p>
        ) : answer.exact ? null : (
          <div className="flex flex-col gap-2">
            <p className="text-subhead">
              {answer.totalKg < targetKg
                ? t.under(lift(answer.totalKg), lift(gap))
                : t.over(lift(answer.totalKg), lift(gap))}
            </p>
            <Button full onClick={() => onUse(answer.totalKg)}>
              {t.use(lift(answer.totalKg))}
            </Button>
          </div>
        )}

        <Select
          label={t.barChoice}
          value={String(barKg)}
          onChange={(value) => onBar(Number(value))}
          options={bars.map((kg, index) => ({
            value: String(kg),
            label: index === 0 ? t.yourBar(liftText(kg, plateUnit)) : liftText(kg, plateUnit),
          }))}
        />
        <p className="-mt-2 text-footnote text-ink-secondary">{t.barOnce}</p>

        <AppLink
          link={settings}
          className="transition-ff inline-flex min-h-touch items-center font-semibold"
        >
          {setUp ? t.settings : t.setUp}
        </AppLink>
      </div>
    </Sheet>
  );
}

/** One side of the bar, drawn to scale: each plate's height by its weight, heaviest nearest the middle. */
function PlateDrawing({ perSide, heaviest }: { perSide: number[]; heaviest: number }) {
  const height = 96;
  const width = 14;
  const gap = 3;
  const sleeve = 24;
  const total = sleeve + perSide.length * (width + gap) + sleeve;
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${Math.max(total, 120)} ${height}`}
      className="h-24 w-full max-w-[320px]"
      preserveAspectRatio="xMinYMid meet"
    >
      <rect
        x={0}
        y={height / 2 - 3}
        width={Math.max(total, 120)}
        height={6}
        rx={3}
        className="fill-rule-strong"
      />
      <rect
        x={sleeve - 6}
        y={height / 2 - 12}
        width={6}
        height={24}
        rx={2}
        className="fill-ink-secondary"
      />
      {perSide.map((kg, index) => {
        const h = Math.max(20, (kg / heaviest) * (height - 4));
        return (
          <rect
            // Plates repeat, so their place is their key.
            // biome-ignore lint/suspicious/noArrayIndexKey: the order is the plates' own
            key={index}
            x={sleeve + index * (width + gap)}
            y={(height - h) / 2}
            width={width}
            height={h}
            rx={3}
            className="fill-ink-secondary"
          />
        );
      })}
    </svg>
  );
}
