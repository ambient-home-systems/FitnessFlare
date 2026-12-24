import { spreadShift as sharedSpread, WEEKDAYS, type Weekday } from "@fitnessflare/schema";
import { useState } from "react";
import { strings } from "../../strings";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { ChoiceList } from "../../ui/ChoiceList";
import { FieldProblem, TextField } from "../../ui/Field";
import { Notice } from "../../ui/Notice";
import { Select } from "../../ui/Select";
import { Switch } from "../../ui/Switch";
import { energyAmount, percent } from "../today/format";
import type { ActivityLevel, TodayUnits } from "../today/types";

const x = strings.exerciseEnergy;
const DAYS = strings.goals.weekdays;
const LEVELS: ActivityLevel[] = ["sitting", "light", "active", "very", "extreme"];

/*
 * Calculation settings' two Phase 3 parts (feature spec §73): "Exercise",
 * earning energy back, and "Different days of the week". Both are this
 * project's own design, both off until chosen. Drawn by CalculationScreen
 * when it is given `exercise`, as the page does since T3.25.
 */

export type ExerciseChoice = "none" | "half" | "all";
const CHOICES: ExerciseChoice[] = ["none", "half", "all"];

/** A whole percentage a weekday, Monday first; null when the part is off. */
export type WeekdayShift = Record<Weekday, number>;

export type ExerciseSettings = { exercise: ExerciseChoice; shift: WeekdayShift | null };

/** What the two parts are given. */
export type ExerciseOffer = {
  initial: ExerciseSettings;
  /** Today's exercise energy; "nothing" with nothing logged; "noWeight" with no weight to estimate from. */
  today: { kcal: number } | "nothing" | "noWeight";
  /** Where the safety floor raises a lowered day this week, and by how much the week comes to more. */
  floor: { weekday: Weekday; moreKcal: number } | null;
  /** Drawn as just chosen, with the line about the activity level (the mock's). */
  justChosen?: boolean;
  /** The helper drawn with these days and this percentage (the mock's). */
  helper?: { days: Weekday[]; percent: number };
};

export const NO_SHIFT: WeekdayShift = {
  monday: 0,
  tuesday: 0,
  wednesday: 0,
  thursday: 0,
  friday: 0,
  saturday: 0,
  sunday: 0,
};

/**
 * "Higher on these days" (§73.3, Default): the shared `spreadShift()`, as a
 * weekday each. Null when it cannot be done: no day or every day chosen, or
 * a day pushed past 25%.
 */
export function spreadShift(days: Weekday[], by: number): WeekdayShift | null {
  const spread = sharedSpread(days, by);
  return spread === null ? null : shiftOfDays(spread);
}

/** Seven percentages, Monday first, as a weekday each. */
export function shiftOfDays(days: readonly number[]): WeekdayShift {
  return Object.fromEntries(WEEKDAYS.map((d, i) => [d, days[i] ?? 0])) as WeekdayShift;
}

/** A weekday each, as the seven percentages the settings store, Monday first. */
export function daysOfShift(shift: WeekdayShift): number[] {
  return WEEKDAYS.map((d) => shift[d]);
}

export const shiftSum = (shift: WeekdayShift) => WEEKDAYS.reduce((sum, d) => sum + shift[d], 0);

const inRange = (n: number) => Number.isInteger(n) && n >= -25 && n <= 25;

/** Whether the shift can be saved: every day in range and the week summing to zero. */
export function shiftOk(shift: WeekdayShift | null): boolean {
  return shift === null || (WEEKDAYS.every((d) => inRange(shift[d])) && shiftSum(shift) === 0);
}

export function ExerciseCard({
  offer,
  value,
  adaptive,
  activity,
  units,
  onChange,
  onActivity,
}: {
  offer: ExerciseOffer;
  value: ExerciseChoice;
  /** "From your food and weight" is chosen: Exercise is listed and not offered. */
  adaptive: boolean;
  activity: ActivityLevel;
  units: TodayUnits;
  onChange: (choice: ExerciseChoice) => void;
  onActivity: (level: ActivityLevel) => void;
}) {
  const [noted, setNoted] = useState(offer.justChosen ?? false);
  const b = strings.today.breakdown;
  return (
    <Card>
      <h2 className="text-body font-bold">{x.title}</h2>
      <p className="text-footnote text-ink-secondary">{x.intro}</p>
      <ChoiceList
        label={x.title}
        value={adaptive ? "none" : value}
        onChange={(choice) => {
          if (value === "none" && choice !== "none") setNoted(true);
          onChange(choice);
        }}
        options={CHOICES.map((choice) => ({
          value: choice,
          label: x.choices[choice],
          detail: x.choiceDetails[choice],
          disabled: adaptive && choice !== "none" ? x.notWithAdaptive : undefined,
        }))}
      />
      {noted && value !== "none" && !adaptive ? (
        <div className="mt-2 flex flex-col gap-2">
          <Notice>{x.activityNote(b.levels[activity])}</Notice>
          <Select
            label={x.activityPicker}
            value={activity}
            onChange={(level) => onActivity(level as ActivityLevel)}
            options={LEVELS.map((level) => ({ value: level, label: b.levels[level] }))}
          />
        </div>
      ) : null}
      {value !== "none" && !adaptive ? (
        <p className="mt-2 text-subhead">
          {offer.today === "nothing"
            ? x.todayNothing
            : offer.today === "noWeight"
              ? x.noWeight
              : x.todayUsed(energyAmount(offer.today.kcal, units.energy))}
        </p>
      ) : null}
      <p className="mt-2 text-footnote text-ink-secondary">{x.typedNote}</p>
    </Card>
  );
}

export function WeekdaysCard({
  offer,
  value,
  under18,
  adaptive,
  units,
  onChange,
}: {
  offer: ExerciseOffer;
  value: WeekdayShift | null;
  under18: boolean;
  adaptive: boolean;
  units: TodayUnits;
  onChange: (shift: WeekdayShift | null) => void;
}) {
  const [texts, setTexts] = useState<Record<Weekday, string>>(() => textsOf(value ?? NO_SHIFT));
  const [helperDays, setHelperDays] = useState<Weekday[]>(offer.helper?.days ?? []);
  const [helperBy, setHelperBy] = useState(String(offer.helper?.percent ?? 10));
  const on = value !== null && !under18;
  const helperSpread = spreadShift(helperDays, Number(helperBy));
  const sum = value ? shiftSum(value) : 0;
  const bad = value ? WEEKDAYS.filter((d) => !inRange(value[d])) : [];
  const set = (shift: WeekdayShift) => {
    setTexts(textsOf(shift));
    onChange(shift);
  };
  return (
    <Card>
      <h2 className="text-body font-bold">{x.daysTitle}</h2>
      <p className="text-footnote text-ink-secondary">{x.daysIntro}</p>
      <Switch
        label={x.daysSwitch}
        checked={on}
        disabled={under18}
        onChange={(next) => onChange(next ? { ...NO_SHIFT } : null)}
        hint={under18 ? x.daysUnder18 : on ? undefined : x.daysOff}
      />
      {on && value ? (
        <div className="mt-3 flex flex-col gap-3">
          {adaptive ? <p className="text-footnote text-ink-secondary">{x.withAdaptive}</p> : null}
          <div className="grid grid-cols-2 gap-3">
            {WEEKDAYS.map((d) => (
              <TextField
                key={d}
                label={x.dayField(DAYS[d])}
                inputMode="numeric"
                value={texts[d]}
                onChange={(text) => {
                  setTexts((now) => ({ ...now, [d]: text }));
                  const n = Number(text.replace("−", "-"));
                  onChange({ ...value, [d]: Number.isFinite(n) ? n : Number.NaN });
                }}
                problem={bad.includes(d) ? x.outOfRange : undefined}
              />
            ))}
          </div>
          <div aria-live="polite">
            {sum === 0 ? (
              <p className="text-subhead">{x.sumOk}</p>
            ) : (
              <FieldProblem>{x.sum(percent(sum, true))}</FieldProblem>
            )}
          </div>
          {offer.floor ? (
            <Notice>
              {x.floorNote(
                DAYS[offer.floor.weekday],
                energyAmount(offer.floor.moreKcal, units.energy),
              )}
            </Notice>
          ) : null}
          <div className="border-t border-rule pt-3">
            <h3 className="text-subhead font-semibold">{x.helperTitle}</h3>
            <ul className="mt-2 grid grid-cols-4 gap-2">
              {WEEKDAYS.map((d) => {
                const chosen = helperDays.includes(d);
                return (
                  <li key={d}>
                    <label
                      className={`transition-ff flex min-h-touch cursor-pointer items-center justify-center rounded-pill border text-subhead font-semibold has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-focus ${
                        chosen
                          ? "border-accent bg-accent text-on-accent"
                          : "border-rule-strong text-ink"
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="sr-only"
                        checked={chosen}
                        aria-label={DAYS[d]}
                        onChange={() =>
                          setHelperDays((now) =>
                            chosen ? now.filter((n) => n !== d) : [...now, d],
                          )
                        }
                      />
                      <span aria-hidden="true">{strings.programs.weekdayShort[d]}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
            <TextField
              className="mt-3 max-w-48"
              label={x.helperBy}
              inputMode="numeric"
              value={helperBy}
              onChange={setHelperBy}
            />
            <p className="mt-1 text-footnote text-ink-secondary">{x.helperHint}</p>
            <Button
              variant="secondary"
              full
              className="mt-2"
              disabled={
                helperDays.length === 0 || !inRange(Number(helperBy)) || helperSpread === null
              }
              onClick={() => {
                if (helperSpread) set(helperSpread);
              }}
            >
              {x.helperFill}
            </Button>
          </div>
        </div>
      ) : null}
    </Card>
  );
}

function textsOf(shift: WeekdayShift): Record<Weekday, string> {
  return Object.fromEntries(WEEKDAYS.map((d) => [d, String(shift[d])])) as Record<Weekday, string>;
}
