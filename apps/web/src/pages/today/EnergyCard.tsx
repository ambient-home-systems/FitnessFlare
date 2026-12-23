import { formatAmount, type NutrientAmounts, type NutrientKey } from "@fitnessflare/schema";
import { ChevronRight } from "lucide-react";
import { strings } from "../../strings";
import { AppLink, type Target } from "../../ui/AppLink";
import { Card } from "../../ui/Card";
import {
  amountLabel,
  energyAmount,
  energyNumber,
  nutrientAmount,
  nutrientName,
  settingFor,
  waterAmount,
} from "./format";
import { barShare, ringOf } from "./reading";
import {
  type CoachFinding,
  type EnergyUnit,
  MACROS,
  type NutrientSetting,
  type TodayUnits,
} from "./types";

const t = strings.today;

const RING = 132;
const STROKE = 12;
const RADIUS = (RING - STROKE) / 2;
const TURN = 2 * Math.PI * RADIUS;

/** The colour of each macro's bar: that nutrient's own, everywhere (The Fixed Macro Rule). */
const MACRO_FILL = { protein: "bg-protein", carbs: "bg-carbs", fat: "bg-fat" } as const;

/**
 * The ring (apps/web/DESIGN.md, The energy ring): 132 px, a 12 px stroke from
 * the top, clockwise. Over the target it is full, and a second arc in the
 * coach's amber laps it for the amount over; the words inside say so too.
 */
function EnergyRing({ eaten, target, unit }: { eaten: number; target: number; unit: EnergyUnit }) {
  const ring = ringOf(eaten, target);
  const symbol = strings.units[unit];
  const arc = (share: number) => `${share * TURN} ${TURN}`;
  return (
    <div className="relative size-[132px] flex-none">
      <svg
        aria-hidden="true"
        viewBox={`0 0 ${RING} ${RING}`}
        className="size-[132px] -rotate-90"
        fill="none"
        strokeWidth={STROKE}
      >
        <circle cx={RING / 2} cy={RING / 2} r={RADIUS} className="stroke-accent-tint" />
        {ring.arc > 0 ? (
          <circle
            cx={RING / 2}
            cy={RING / 2}
            r={RADIUS}
            className="stroke-accent"
            strokeDasharray={arc(ring.arc)}
            strokeLinecap={ring.arc < 1 ? "round" : "butt"}
            data-testid="energy-arc"
            data-share={ring.arc.toFixed(3)}
          />
        ) : null}
        {ring.state === "over" ? (
          <circle
            cx={RING / 2}
            cy={RING / 2}
            r={RADIUS}
            className="stroke-warn"
            strokeDasharray={arc(ring.overArc)}
            strokeLinecap="round"
            data-testid="energy-arc-over"
            data-share={ring.overArc.toFixed(3)}
          />
        ) : null}
      </svg>
      <p className="absolute inset-0 grid place-content-center text-center">
        <span className="block text-title1 leading-none font-extrabold">
          {energyNumber(ring.value, unit)}
        </span>
        <span className="mt-1 block text-footnote text-ink-secondary">
          {ring.state === "over" ? t.energy.over(symbol) : t.energy.left(symbol)}
        </span>
      </p>
    </div>
  );
}

/** One row beside the ring: the label in secondary ink, the number in ink. */
function Fact({ label, value }: { label: string; value: string }) {
  return (
    <span className="flex min-h-touch items-center justify-between gap-3">
      <span className="text-subhead text-ink-secondary">{label}</span>
      <span className="text-body font-semibold">{value}</span>
    </span>
  );
}

/** Protein, carbs and fat: "eaten / goal g" under a bar that never grows past its track. */
function MacroBars({ eaten, goals }: { eaten: NutrientAmounts; goals: NutrientAmounts }) {
  return (
    <ul aria-label={t.energy.macros} className="mt-4 grid grid-cols-3 gap-4">
      {MACROS.map((key) => {
        const value = eaten[key] ?? 0;
        const goal = goals[key];
        const name = strings.nutrients[key];
        const shown = nutrientAmount(value, "g", "kcal");
        const words =
          goal === undefined
            ? shown
            : t.energy.macroOf(formatAmount(value, "g"), formatAmount(goal, "g"), strings.units.g);
        return (
          <li
            key={key}
            aria-label={
              goal === undefined
                ? t.energy.macroAlone(name, shown)
                : t.energy.macroLabel(name, shown, nutrientAmount(goal, "g", "kcal"))
            }
          >
            <p aria-hidden="true" className="text-footnote font-semibold">
              {name}
            </p>
            <div aria-hidden="true" className="mt-1.5 h-1.5 overflow-hidden rounded-pill bg-rule">
              {goal !== undefined ? (
                <div
                  className={`h-full rounded-pill ${MACRO_FILL[key]}`}
                  style={{ width: `${barShare(value, goal) * 100}%` }}
                />
              ) : null}
            </div>
            <p aria-hidden="true" className="mt-1.5 text-footnote text-ink-secondary">
              {words}
            </p>
          </li>
        );
      })}
    </ul>
  );
}

/** The coach's one finding and, when one fits, a food from the member's own recent ones. */
function CoachLine({
  finding,
  tense,
  units,
  nutrients,
}: {
  finding: CoachFinding;
  tense: "past" | "present";
  units: TodayUnits;
  nutrients: NutrientSetting[];
}) {
  const past = tense === "past";
  const c = t.coach;
  const amountOf = (key: NutrientKey, value: number) =>
    nutrientAmount(value, settingFor(nutrients, key)?.unit ?? "g", units.energy);
  const nameOf = (key: NutrientKey) => nutrientName(settingFor(nutrients, key) ?? { key });
  let words: string;
  let suggestion: string | null = null;
  switch (finding.kind) {
    case "energyOver": {
      const amount = energyAmount(finding.over, units.energy);
      words = past ? c.energyOverPast(amount) : c.energyOver(amount);
      break;
    }
    case "limitOver": {
      const amount = amountOf(finding.nutrient, finding.over);
      const name = nameOf(finding.nutrient);
      words = past ? c.limitOverPast(name, amount) : c.limitOver(name, amount);
      break;
    }
    case "behind": {
      const amount = amountOf(finding.nutrient, finding.behind);
      const name = nameOf(finding.nutrient);
      words = past ? c.behindPast(name, amount) : c.behind(name, amount);
      const s = finding.suggestion;
      if (s && !past) {
        suggestion = c.suggestion(
          s.food.name,
          amountLabel(s.food, s.quantity, s.measure),
          amountOf(finding.nutrient, s.gives),
        );
      }
      break;
    }
    case "onTarget":
      words = past ? c.onTargetPast : c.onTarget;
      break;
  }
  return (
    <p className="mt-4 text-subhead" data-testid="coach">
      <strong
        className={finding.kind === "onTarget" ? "font-bold text-ink" : "font-bold text-warn"}
      >
        {words}
      </strong>
      {suggestion ? <span className="text-ink-secondary"> {suggestion}</span> : null}
    </p>
  );
}

/**
 * The first card on Today (feature spec §3.2): what is left of the day's
 * energy, the goal, food and water beside it, the macro bars and the coach's
 * line. With no target it shows what was eaten and the ways to get one.
 */
export function EnergyCard({
  eaten,
  waterMl,
  target,
  goals,
  units,
  nutrients,
  coach,
  tense,
  links,
  onGoal,
  exerciseKcal,
}: {
  eaten: NutrientAmounts;
  waterMl: number;
  target: number | null;
  goals: NutrientAmounts;
  units: TodayUnits;
  nutrients: NutrientSetting[];
  coach: CoachFinding | null;
  tense: "past" | "present" | "future";
  /** `goals`: Phase 2's link to Goals in the card's header (feature spec §19), once Goals is under More. */
  links: { profile: Target; goal: Target; goals?: Target };
  /**
   * Opens "How today's target is worked out"; absent when there is no
   * calculation to show (a typed goal and no profile), and the row is then
   * not a button.
   */
  onGoal?: () => void;
  /** The energy added to the target for exercise today (feature spec §73.2), when any was. */
  exerciseKcal?: number;
}) {
  const energy = eaten.energy ?? 0;
  const symbol = strings.units[units.energy];
  return (
    <Card label={t.energy.label}>
      {links.goals ? (
        <div className="-mt-2 -mr-2 flex justify-end">
          <AppLink
            link={links.goals}
            className="transition-ff inline-flex min-h-touch items-center gap-1 px-2 text-subhead font-semibold no-underline"
          >
            <span>{strings.shell.places.goals}</span>
            <ChevronRight aria-hidden="true" size={18} />
          </AppLink>
        </div>
      ) : null}
      {target === null ? (
        <div>
          <p>
            <span className="block text-title1 leading-none font-extrabold">
              {energyNumber(energy, units.energy)}
            </span>
            <span className="mt-1 block text-footnote text-ink-secondary">
              {t.energy.eaten(symbol)}
            </span>
          </p>
          <p className="mt-2 text-subhead text-ink-secondary">{t.energy.noTarget}</p>
          <div className="mt-1 flex flex-wrap gap-x-4">
            <AppLink
              link={links.profile}
              className="inline-flex min-h-touch items-center font-semibold"
            >
              {t.energy.setUpProfile}
            </AppLink>
            <AppLink
              link={links.goal}
              className="inline-flex min-h-touch items-center font-semibold"
            >
              {t.energy.typeGoal}
            </AppLink>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-5">
          <EnergyRing eaten={energy} target={target} unit={units.energy} />
          <div className="min-w-0 flex-1">
            {onGoal ? (
              <button
                type="button"
                onClick={onGoal}
                className="transition-ff -mx-2 block min-h-touch w-[calc(100%+16px)] rounded-sm px-2 text-left hover:bg-surface-sunk"
              >
                <Fact label={t.energy.goal} value={energyNumber(target, units.energy)} />
                <span className="sr-only">{t.energy.goalHint(symbol)}</span>
              </button>
            ) : (
              <Fact label={t.energy.goal} value={energyNumber(target, units.energy)} />
            )}
            <Fact label={t.energy.food} value={energyNumber(energy, units.energy)} />
            <Fact label={t.energy.water} value={waterAmount(waterMl, units.water)} />
          </div>
        </div>
      )}
      {target !== null && exerciseKcal ? (
        <p className="mt-2 text-footnote text-ink-secondary">
          {strings.exerciseEnergy.includes(energyAmount(exerciseKcal, units.energy))}
        </p>
      ) : null}
      <MacroBars eaten={eaten} goals={goals} />
      {coach && target !== null && tense !== "future" ? (
        <CoachLine finding={coach} tense={tense} units={units} nutrients={nutrients} />
      ) : null}
    </Card>
  );
}
