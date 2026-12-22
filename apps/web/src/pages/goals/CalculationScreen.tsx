import { convert, formatAmount, type LocalDate } from "@fitnessflare/schema";
import { type FormEvent, useState } from "react";
import { strings } from "../../strings";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { ChoiceList } from "../../ui/ChoiceList";
import { TextField } from "../../ui/Field";
import { Notice } from "../../ui/Notice";
import { Segmented } from "../../ui/Segmented";
import { Switch } from "../../ui/Switch";
import type { EditorStatus } from "../foods/FoodEditorScreen";
import { BreakdownLines } from "../today/BreakdownSheet";
import { energyAmount, percent } from "../today/format";
import type {
  ActivityLevel,
  AdaptiveCount,
  Breakdown,
  Formula,
  GoalMode,
  TodayUnits,
} from "../today/types";
import {
  ExerciseCard,
  type ExerciseOffer,
  type ExerciseSettings,
  shiftOk,
  WeekdaysCard,
} from "./ExerciseCards";
import { missingWords } from "./GoalsScreen";
import {
  formulaOffered,
  MODE_PERCENT,
  modeOffered,
  RANGES,
  weeklyDailyKcal,
  within,
} from "./goals";
import type { CalcSettings, FloorSetting, Missing } from "./types";

const t = strings.goals.calc;
const b = strings.today.breakdown;

const FORMULAS: Formula[] = ["mifflin", "harris", "oxford", "katch", "cunningham"];
const LEVELS: ActivityLevel[] = ["sitting", "light", "active", "very", "extreme"];
const MODES: GoalMode[] = [
  "maintain",
  "loseGently",
  "loseSteadily",
  "gainGently",
  "gainSteadily",
  "custom",
  "weekly",
];
const FLOORS: FloorSetting[] = ["standard", "custom", "off"];

/** Where the energy a member uses comes from (feature spec §33.1). */
export type EnergySource = "formula" | "adaptive";

/** The two Phase 2 additions, as chosen (§33). T2.16 stores them with the calculation settings. */
export type AdaptiveChoice = { source: EnergySource; measured: boolean };

/** What the Phase 2 additions are given (§33); the owner accepted T2.16's trial on 12 Dec 2026. */
export type AdaptiveOffer = {
  initial: AdaptiveChoice;
  /** What "From your food and weight" has to go on in the last 28 days. */
  have: AdaptiveCount;
  enough: boolean;
  /** The latest measured resting energy, and whether it is within 90 days. */
  reading: { date: LocalDate; kcal: number; current: boolean } | null;
};

const SOURCES: EnergySource[] = ["formula", "adaptive"];

const num = (text: string) => Number(text.trim().replace(",", "."));

/**
 * Calculation settings (feature spec §11): the resting energy formula, the
 * activity level, the goal mode and the safety floor, with the breakdown
 * under them. A member under 18 sees every choice, the ones not offered
 * listed with why. A change applies from today.
 *
 * The breakdown is given: T1.13's `energy.ts` works it out live from what
 * is chosen. The mock draws it from fixtures.
 */
export function CalculationScreen({
  initial,
  missing,
  under18,
  sexGiven,
  standardFloor,
  breakdown,
  target,
  units,
  status,
  offline,
  adaptive,
  exercise,
  openExercise = false,
  onChange,
  onSave,
  onExercise,
}: {
  initial: CalcSettings;
  /** What each formula needs that the member has not given. */
  missing: Record<Formula, Missing[]>;
  under18: boolean;
  sexGiven: boolean;
  /** The standard floor for the member today, in kilocalories. */
  standardFloor: number;
  /** The breakdown for what is chosen; null when the chosen formula cannot give a number. */
  breakdown: Breakdown | null;
  target: number | null;
  units: TodayUnits;
  status: EditorStatus;
  offline: boolean;
  /**
   * "Energy you use" and "Use my measured resting energy" (§33). Left out,
   * neither is drawn (the first-run profile, for one).
   */
  adaptive?: AdaptiveOffer;
  /**
   * "Exercise" and "Different days of the week" (§73, T3.22). Left out,
   * neither is drawn: nothing is connected before the design gate (T3.23).
   */
  exercise?: ExerciseOffer;
  /** The breakdown's exercise line drawn open (the mock's). */
  openExercise?: boolean;
  /** Each change, so the page can work the breakdown out again. */
  onChange?: (settings: CalcSettings, choice?: AdaptiveChoice) => void;
  onSave: (settings: CalcSettings, choice?: AdaptiveChoice, exercise?: ExerciseSettings) => void;
  /** Each change to the exercise parts. */
  onExercise?: (exercise: ExerciseSettings) => void;
}) {
  const [settings, setSettings] = useState(initial);
  const [ex, setEx] = useState<ExerciseSettings>(
    exercise?.initial ?? { exercise: "none", shift: null },
  );
  const [setBack, setSetBack] = useState(false);
  const changeEx = (next: Partial<ExerciseSettings>) => {
    const merged = { ...ex, ...next };
    setEx(merged);
    onExercise?.(merged);
  };
  const [choice, setChoice] = useState<AdaptiveChoice>(
    adaptive?.initial ?? { source: "formula", measured: false },
  );
  const choose = (next: Partial<AdaptiveChoice>) => {
    const merged = { ...choice, ...next };
    setChoice(merged);
    onChange?.(settings, merged);
    // Not with the adaptive figure (§73.2): exercise goes back to none in the same save.
    if (merged.source === "adaptive" && ex.exercise !== "none") {
      changeEx({ exercise: "none" });
      setSetBack(true);
    }
  };
  const weekUnit = units.weight === "kg" ? "kg" : "lb";
  const [custom, setCustom] = useState(String(initial.customPercent));
  const [weekly, setWeekly] = useState(
    formatAmount(convert(initial.weeklyKg, "kg", weekUnit), weekUnit).replace(/,/g, ""),
  );
  const [floorText, setFloorText] = useState(
    formatAmount(convert(initial.floorKcal, "kcal", units.energy), units.energy).replace(/,/g, ""),
  );
  const set = (next: Partial<CalcSettings>) => {
    const merged = { ...settings, ...next };
    setSettings(merged);
    onChange?.(merged, adaptive ? choice : undefined);
  };
  const customBad =
    settings.mode === "custom" &&
    (!within(num(custom), RANGES.customPercent) || (under18 && num(custom) < 0));
  const weeklyKg = convert(num(weekly), weekUnit, "kg");
  const weeklyBad =
    settings.mode === "weekly" && (!within(weeklyKg, RANGES.weeklyKg) || (under18 && weeklyKg < 0));
  const floorBad = settings.floor === "custom" && !(num(floorText) > 0);
  const chosenMissing = missing[settings.formula];
  const weekAmount = (kg: number) =>
    strings.today.amount(
      formatAmount(convert(kg, "kg", weekUnit), weekUnit),
      strings.units[weekUnit],
    );

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (customBad || weeklyBad || floorBad || (exercise && !shiftOk(ex.shift))) return;
    onSave(
      {
        ...settings,
        customPercent: num(custom),
        weeklyKg,
        floorKcal: convert(num(floorText), units.energy, "kcal"),
      },
      adaptive ? choice : undefined,
      exercise ? ex : undefined,
    );
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      <p className="px-1 text-subhead text-ink-secondary">{t.intro}</p>
      {under18 ? <Notice>{t.under18}</Notice> : null}
      {status === "failed" ? <Notice problem>{strings.goals.editor.failed}</Notice> : null}

      <Card>
        <h2 className="text-body font-bold">{t.formula}</h2>
        <ChoiceList
          label={t.formula}
          value={settings.formula}
          onChange={(formula) => set({ formula })}
          options={FORMULAS.map((formula) => {
            const gaps = missing[formula];
            return {
              value: formula,
              label: b.formulas[formula],
              detail:
                (formula === "katch" || formula === "cunningham") && gaps.includes("bodyFat")
                  ? t.needsBodyFat
                  : gaps.length > 0
                    ? t.formulaMissing(missingWords(gaps))
                    : formula === "mifflin"
                      ? t.defaultFormula
                      : formula === "oxford"
                        ? t.under18Only
                        : undefined,
              disabled: formulaOffered(formula, under18) ? undefined : t.notOffered,
            };
          })}
        />
        {adaptive ? (
          <div className="mt-2 border-t border-rule pt-2">
            <Switch
              label={t.measured}
              checked={choice.measured && !under18}
              disabled={under18}
              onChange={(measured) => choose({ measured })}
              hint={
                under18
                  ? t.notOffered
                  : adaptive.reading === null
                    ? t.measuredNone
                    : adaptive.reading.current
                      ? t.measuredWould(
                          energyAmount(adaptive.reading.kcal, units.energy),
                          strings.today.shortDay(adaptive.reading.date),
                        )
                      : t.measuredOld(strings.today.shortDay(adaptive.reading.date))
              }
            />
            <p className="text-footnote text-ink-secondary">{t.measuredHint}</p>
          </div>
        ) : null}
      </Card>

      <Card>
        <h2 className="text-body font-bold">{t.activity}</h2>
        <p className="text-footnote text-ink-secondary">{t.activityHint}</p>
        <ChoiceList
          label={t.activity}
          value={settings.activity}
          onChange={(activity) => set({ activity })}
          options={LEVELS.map((level) => ({
            value: level,
            label: b.levels[level],
            detail: t.levelDescriptions[level],
          }))}
        />
      </Card>

      {adaptive ? (
        <Card>
          <h2 className="text-body font-bold">{t.energyUse}</h2>
          <ChoiceList
            label={t.energyUse}
            value={under18 ? "formula" : choice.source}
            onChange={(source) => choose({ source })}
            options={SOURCES.map((source) => ({
              value: source,
              label: t.energyUses[source],
              detail: t.energyUseDetails[source],
              disabled: source === "adaptive" && under18 ? t.notOffered : undefined,
            }))}
          />
          {choice.source === "adaptive" && !under18 ? (
            <div className="mt-2 flex flex-col gap-1 text-subhead">
              <p className={adaptive.enough ? "" : "font-semibold"}>
                {adaptive.enough
                  ? t.adaptiveUsing(adaptive.have.days, adaptive.have.weights)
                  : t.adaptiveNeeds(adaptive.have.days, adaptive.have.weights)}
              </p>
              {adaptive.enough ? null : <p>{t.adaptiveUntil}</p>}
              <p className="text-footnote text-ink-secondary">{t.loggedDay}</p>
            </div>
          ) : null}
        </Card>
      ) : null}

      <Card>
        <h2 className="text-body font-bold">{t.mode}</h2>
        <ChoiceList
          label={t.mode}
          value={settings.mode}
          onChange={(mode) => set({ mode })}
          options={MODES.map((mode) => ({
            value: mode,
            label: b.modes[mode],
            detail: t.modeChanges[mode],
            disabled:
              modeOffered(mode, under18) || mode === "custom" || mode === "weekly"
                ? undefined
                : t.notOffered,
          }))}
        />
        {settings.mode === "custom" ? (
          <TextField
            className="mt-3"
            label={t.customField}
            hint={under18 ? t.under18 : t.customRange}
            inputMode="numeric"
            value={custom}
            onChange={(text) => {
              setCustom(text);
              set({ customPercent: num(text) });
            }}
            problem={
              customBad
                ? t.outOfRange(percent(RANGES.customPercent[0]), percent(RANGES.customPercent[1]))
                : undefined
            }
          />
        ) : null}
        {settings.mode === "weekly" ? (
          <div className="mt-3">
            <TextField
              label={t.weeklyField(strings.units[weekUnit])}
              hint={t.weeklyRange(weekAmount(1), weekAmount(0.5))}
              inputMode="decimal"
              value={weekly}
              onChange={(text) => {
                setWeekly(text);
                set({ weeklyKg: convert(num(text), weekUnit, "kg") });
              }}
              problem={weeklyBad ? t.outOfRange(weekAmount(-1), weekAmount(0.5)) : undefined}
            />
            {!weeklyBad ? (
              <p className="mt-1 text-footnote text-ink-secondary">
                {t.weeklyEstimate(energyAmount(weeklyDailyKcal(weeklyKg), units.energy))}
              </p>
            ) : null}
          </div>
        ) : null}
        {settings.mode !== "custom" && settings.mode !== "weekly" ? (
          <p className="mt-1 text-footnote text-ink-secondary">
            {percent(MODE_PERCENT[settings.mode], true)}
          </p>
        ) : null}
      </Card>

      {exercise ? (
        <>
          <ExerciseCard
            offer={exercise}
            value={ex.exercise}
            adaptive={choice.source === "adaptive" && !under18}
            activity={settings.activity}
            units={units}
            onChange={(next) => {
              setSetBack(false);
              changeEx({ exercise: next });
            }}
            onActivity={(activity) => set({ activity })}
          />
          {setBack ? <Notice>{strings.exerciseEnergy.setBack}</Notice> : null}
          <WeekdaysCard
            offer={exercise}
            value={ex.shift}
            under18={under18}
            adaptive={choice.source === "adaptive" && !under18}
            units={units}
            onChange={(shift) => changeEx({ shift })}
          />
        </>
      ) : null}

      <Card>
        <h2 className="text-body font-bold">{t.floor}</h2>
        <p className="mb-3 text-footnote text-ink-secondary">{t.floorHint}</p>
        {under18 ? (
          <p className="text-subhead">
            {t.floorStandard(energyAmount(standardFloor, units.energy))}
          </p>
        ) : (
          <>
            <Segmented
              label={t.floor}
              value={settings.floor}
              options={FLOORS.map((f) => ({ value: f, label: t.floors[f] }))}
              onChange={(floor) => set({ floor })}
            />
            <div className="mt-3">
              {settings.floor === "standard" ? (
                <p className="text-subhead">
                  {t.floorStandard(energyAmount(standardFloor, units.energy))}
                </p>
              ) : settings.floor === "custom" ? (
                <TextField
                  label={t.floorCustomField(strings.units[units.energy])}
                  hint={t.floorStandardBeside(energyAmount(standardFloor, units.energy))}
                  inputMode="decimal"
                  value={floorText}
                  onChange={setFloorText}
                  problem={floorBad ? strings.goals.editor.notANumber : undefined}
                />
              ) : (
                <>
                  <p className="text-subhead">
                    {t.floorStandardBeside(energyAmount(standardFloor, units.energy))}
                  </p>
                  <div className="mt-2">
                    <Notice>{t.floorOff}</Notice>
                  </div>
                </>
              )}
            </div>
          </>
        )}
        {!sexGiven ? (
          <p className="mt-2 text-footnote text-ink-secondary">{t.noSexMinimum}</p>
        ) : null}
      </Card>

      <Card flush>
        <h2 className="px-4 pt-4 pb-1 text-body font-bold">{t.breakdown}</h2>
        {breakdown && target !== null && chosenMissing.length === 0 ? (
          <BreakdownLines
            breakdown={breakdown}
            target={target}
            units={units}
            openExercise={openExercise}
          />
        ) : (
          <p className="px-4 pb-4 text-subhead text-ink-secondary">
            {t.noTarget(missingWords(chosenMissing))}
          </p>
        )}
      </Card>

      {offline ? (
        <p className="px-1 text-footnote text-ink-secondary">{t.needsConnection}</p>
      ) : null}
      <Button
        type="submit"
        full
        busy={status === "saving" ? t.saving : false}
        disabled={offline || (exercise !== undefined && !shiftOk(ex.shift))}
      >
        {t.save}
      </Button>
    </form>
  );
}
