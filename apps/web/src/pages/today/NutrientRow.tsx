import type { NutrientAmounts } from "@fitnessflare/schema";
import { strings } from "../../strings";
import { nutrientAmount, nutrientName } from "./format";
import { barShare, isOver, type Reading, readGoal } from "./reading";
import type { EnergyUnit, NutrientSetting } from "./types";

const t = strings.today;

/** The three macros keep their own colour wherever they are drawn (The Fixed Macro Rule); the rest are in the accent. */
const FILL: Record<string, string> = { protein: "bg-protein", carbs: "bg-carbs", fat: "bg-fat" };

/** How a reading is said (feature spec §1.4). */
export function readingWords(reading: Reading, amount: (value: number) => string): string {
  const r = t.reading;
  switch (reading.state) {
    case "toGo":
      return r.toGo(amount(reading.by));
    case "reached":
      return r.reached;
    case "underLimit":
      return r.underLimit(amount(reading.by));
    case "atLimit":
      return r.atLimit;
    case "overLimit":
      return r.overLimit(amount(reading.by));
    case "left":
      return r.left(amount(reading.by));
    case "onTarget":
      return r.onTarget;
    case "overTarget":
      return r.overTarget(amount(reading.by));
  }
}

/**
 * One nutrient: its name and the amount eaten, and against a goal the words
 * of feature spec §1.4 over a bar. Over a limit or a target is said in words,
 * in the coach's amber. A day with no entries shows a dash.
 */
export function NutrientRow({
  setting,
  eaten,
  goals,
  energy,
  empty,
}: {
  setting: NutrientSetting;
  eaten: NutrientAmounts;
  goals: NutrientAmounts;
  energy: EnergyUnit;
  /** Nothing is logged on the day. */
  empty: boolean;
}) {
  const value = eaten[setting.key];
  const goal = goals[setting.key];
  const amount = (n: number) => nutrientAmount(n, setting.unit, energy);
  const reading =
    value !== undefined && goal !== undefined ? readGoal(value, goal, setting.direction) : null;
  return (
    <div className="py-3">
      <p className="flex items-baseline justify-between gap-3">
        <span className="text-body">{nutrientName(setting)}</span>
        <span className="text-body text-ink-secondary">
          {empty || value === undefined ? (
            <>
              <span aria-hidden="true">{t.unknown}</span>
              <span className="sr-only">{t.unknownLabel}</span>
            </>
          ) : (
            amount(value)
          )}
        </span>
      </p>
      {goal !== undefined ? (
        <>
          <div aria-hidden="true" className="mt-1.5 h-1.5 overflow-hidden rounded-pill bg-rule">
            <div
              className={`h-full rounded-pill ${FILL[setting.key] ?? "bg-accent"}`}
              style={{ width: `${barShare(value ?? 0, goal) * 100}%` }}
            />
          </div>
          <p className="mt-1 flex justify-between gap-3 text-footnote">
            <span
              className={
                reading && isOver(reading) ? "font-semibold text-warn" : "text-ink-secondary"
              }
            >
              {reading ? readingWords(reading, amount) : null}
            </span>
            <span className="text-ink-secondary">{t.nutrients.goal(amount(goal))}</span>
          </p>
        </>
      ) : null}
    </div>
  );
}
