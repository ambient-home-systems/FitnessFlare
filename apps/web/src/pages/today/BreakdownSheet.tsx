import { convert, formatAmount, toFeetAndInches, toStonesAndPounds } from "@fitnessflare/schema";
import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { strings } from "../../strings";
import { Sheet } from "../../ui/Sheet";
import { energyAmount, percent } from "./format";
import type { Breakdown, HeightUnit, TodayUnits, WeightUnit } from "./types";

const t = strings.today.breakdown;
const x = strings.exerciseEnergy;

export function weightText(kg: number, unit: WeightUnit): string {
  if (unit === "st") {
    const { stones, pounds } = toStonesAndPounds(kg, 0);
    return t.stonesPounds(stones, pounds);
  }
  return strings.today.amount(formatAmount(convert(kg, "kg", unit), unit), strings.units[unit]);
}

export function heightText(cm: number, unit: HeightUnit): string {
  if (unit === "ftin") {
    const { feet, inches } = toFeetAndInches(cm);
    return t.feetInches(feet, inches);
  }
  return strings.today.amount(formatAmount(cm, "cm"), strings.units.cm);
}

/** A change of weight a week, signed: "−0.5 lb". Stones are said in pounds, as a change is small. */
export function weightChangeText(kg: number, unit: WeightUnit): string {
  const shown = unit === "st" ? "lb" : unit;
  const value = formatAmount(convert(Math.abs(kg), "kg", shown), shown);
  const sign = kg > 0 ? "+" : kg < 0 ? "−" : "";
  return `${sign}${strings.today.amount(value, strings.units[shown])}`;
}

/** One numbered line: its name and result, opening to show how it was worked out. */
function Step({
  n,
  name,
  result,
  marked = false,
  open = false,
  children,
}: {
  n: number;
  name: string;
  result: string;
  /** This line set the day's target. */
  marked?: boolean;
  /** Drawn open, for the mock's "the line open". */
  open?: boolean;
  children?: ReactNode;
}) {
  const head = (
    <>
      <span
        aria-hidden="true"
        className={`grid size-7 flex-none place-items-center rounded-pill text-footnote font-bold ${
          marked ? "bg-accent text-on-accent" : "bg-surface-sunk text-ink"
        }`}
      >
        {n}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-body">{name}</span>
        {marked ? (
          <span className="block text-footnote font-semibold text-accent">{t.sets}</span>
        ) : null}
      </span>
      <span className="flex-none text-body font-semibold">{result}</span>
    </>
  );
  if (!children) {
    return <li className="flex min-h-touch items-center gap-3 py-2 pr-4">{head}</li>;
  }
  return (
    <li>
      <details className="group" open={open || undefined}>
        <summary className="transition-ff flex min-h-touch cursor-pointer list-none items-center gap-3 py-2 pr-4 hover:bg-surface-sunk [&::-webkit-details-marker]:hidden">
          {head}
          <ChevronDown
            aria-hidden="true"
            size={18}
            className="transition-ff -ml-1 flex-none text-ink-secondary group-open:rotate-180"
          />
        </summary>
        <p className="pr-4 pb-3 pl-10 text-subhead text-ink-secondary">{children}</p>
      </details>
    </li>
  );
}

/**
 * The lines of "How today's target is worked out" (feature spec §11.5):
 * numbered, each opening to show its formula and numbers, the one that set
 * the target marked. When the day's goal came from something else, that
 * comes first and the calculation follows for comparison. Today shows them
 * in a sheet; calculation settings shows them live (T1.5).
 */
export function BreakdownLines({
  breakdown,
  target,
  units,
  openExercise = false,
}: {
  breakdown: Breakdown;
  /** The day's energy target, in kilocalories. */
  target: number;
  units: TodayUnits;
  /** The exercise line drawn open, listing the day's training (the mock's). */
  openExercise?: boolean;
}) {
  const kcal = (n: number) => energyAmount(n, units.energy);
  const { resting, activity, goal, floor, source, expenditure, measured } = breakdown;
  const a = t.adaptive;
  const formulaText = t.restingDetail(
    t.formulas[resting.formula],
    weightText(resting.weightKg, units.weight),
    resting.heightCm === null ? null : heightText(resting.heightCm, units.height),
    resting.age,
  );
  const signedKcal = (n: number) =>
    `${n > 0 ? "+" : n < 0 ? "−" : ""}${energyAmount(Math.abs(n), units.energy)}`;
  const calculated = source.kind === "calculated";
  const sourceWords =
    source.kind === "typed"
      ? t.source.typed
      : source.kind === "weekly"
        ? t.source.weekly(source.preset)
        : source.kind === "day"
          ? t.source.day
          : null;
  const mode = t.modes[goal.mode];
  let n = 0;
  return (
    <>
      {sourceWords ? (
        <ol className="[&>li]:ml-4">
          <li className="flex min-h-touch items-center gap-3 py-2 pr-4">
            <span className="min-w-0 flex-1">
              <span className="block text-body">{sourceWords}</span>
              <span className="block text-footnote font-semibold text-accent">{t.sets}</span>
            </span>
            <span className="flex-none text-body font-semibold">{kcal(target)}</span>
          </li>
        </ol>
      ) : null}
      {sourceWords && (breakdown.exercise || breakdown.shift || breakdown.kept) ? (
        <p className="px-4 pt-1 text-footnote text-ink-secondary">{x.typedLine}</p>
      ) : null}
      {sourceWords ? (
        <h3 className="px-4 pt-4 pb-1 text-subhead font-semibold text-ink-secondary">
          {t.comparison}
        </h3>
      ) : null}
      <ol className="[&>li+li]:border-t [&>li+li]:border-rule [&>li]:ml-4">
        {measured?.kind === "used" ? (
          <Step
            n={++n}
            name={a.measuredOn(strings.today.shortDay(measured.date))}
            result={kcal(measured.kcal)}
          >
            {a.measuredDetail(formulaText, kcal(measured.formulaKcal))}
          </Step>
        ) : (
          <Step n={++n} name={t.steps.resting} result={kcal(resting.kcal)}>
            {formulaText}
            {measured?.kind === "ranOut" ? (
              <span className="mt-1 block">{a.ranOut(strings.today.shortDay(measured.date))}</span>
            ) : measured?.kind === "none" ? (
              <span className="mt-1 block">{a.noneYet}</span>
            ) : null}
          </Step>
        )}
        <Step
          n={++n}
          name={expenditure ? a.formulaFigure : t.steps.activity}
          result={kcal(activity.kcal)}
        >
          {t.activityDetail(
            t.levels[activity.level],
            new Intl.NumberFormat("en-US", { maximumFractionDigits: 3 }).format(
              activity.multiplier,
            ),
            kcal(resting.kcal),
          )}
        </Step>
        {expenditure?.kind === "notEnough" ? (
          <Step n={++n} name={a.notEnough} result={kcal(activity.kcal)}>
            {a.notEnoughDetail(expenditure.have.days, expenditure.have.weights)}
          </Step>
        ) : null}
        {expenditure?.kind === "estimate" ? (
          <>
            <Step n={++n} name={a.estimate} result={kcal(expenditure.estimateKcal)}>
              {a.estimateDetail(
                strings.today.shortDay(expenditure.before),
                expenditure.have.days,
                kcal(expenditure.meanKcal),
                weightChangeText(expenditure.kgPerWeek, units.weight),
                signedKcal(expenditure.trendKcal),
              )}
            </Step>
            <Step n={++n} name={a.used} result={kcal(expenditure.usedKcal)}>
              {a.usedDetail(percent(expenditure.share * 100))}
              {expenditure.held ? <span className="mt-1 block">{a.held}</span> : null}
            </Step>
          </>
        ) : null}
        <Step
          n={++n}
          name={t.steps.goal}
          result={kcal(goal.kcal)}
          marked={calculated && floor === null}
        >
          {goal.percent === 0 ? t.noChange : t.goalDetail(mode, percent(goal.percent, true))}
        </Step>
        {breakdown.exercise ? (
          breakdown.exercise.items.length === 0 ? (
            <Step n={++n} name={x.steps.exerciseNothing} result={kcal(0)} />
          ) : (
            <Step
              n={++n}
              name={x.steps.exercise(
                signedKcal(breakdown.exercise.addedKcal),
                breakdown.exercise.choice === "half"
                  ? x.half(kcal(breakdown.exercise.dayKcal))
                  : x.all(kcal(breakdown.exercise.dayKcal)),
              )}
              result={kcal(goal.kcal + breakdown.exercise.addedKcal)}
              open={openExercise}
            >
              {breakdown.exercise.items.map((item) => (
                <span key={item.key ?? item.name} className="block">
                  {x.item(item.name, kcal(item.kcal), x.kinds[item.kind])}
                </span>
              ))}
            </Step>
          )
        ) : null}
        {breakdown.shift ? (
          <Step
            n={++n}
            name={x.steps.shift(
              strings.goals.weekdays[breakdown.shift.weekday],
              percent(breakdown.shift.percent, true),
            )}
            result={kcal(breakdown.shift.kcal)}
          />
        ) : null}
        {floor ? (
          <Step n={++n} name={t.steps.floor} result={kcal(floor.to)} marked={calculated}>
            {t.floorDetail[floor.by](kcal(floor.from), kcal(floor.to))}
          </Step>
        ) : null}
        <Step
          n={++n}
          name={calculated ? t.steps.target : t.steps.calculated}
          result={kcal(breakdown.calculated)}
        />
      </ol>
    </>
  );
}

/** "How today's target is worked out", from Today's Goal row. */
export function BreakdownSheet({
  breakdown,
  target,
  units,
  onClose,
}: {
  breakdown: Breakdown;
  target: number;
  units: TodayUnits;
  onClose: () => void;
}) {
  return (
    <Sheet open onClose={onClose} title={t.title}>
      <BreakdownLines breakdown={breakdown} target={target} units={units} />
    </Sheet>
  );
}
