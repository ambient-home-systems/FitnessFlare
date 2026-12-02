import { type LocalDate, WEEKDAYS, type Weekday } from "@fitnessflare/schema";
import { ChevronRight, Trash2 } from "lucide-react";
import { type FormEvent, useState } from "react";
import { strings } from "../../strings";
import { AppLink, type Target } from "../../ui/AppLink";
import { Button } from "../../ui/Button";
import { Card, Rows } from "../../ui/Card";
import { ScreenProblem } from "../../ui/ScreenProblem";
import { Sheet } from "../../ui/Sheet";
import { Skeleton } from "../../ui/Skeleton";
import { weightText } from "../today/BreakdownSheet";
import {
  energyAmount,
  nutrientAmount,
  nutrientName,
  settingFor,
  waterAmount,
} from "../today/format";
import { MACROS, type NutrientSetting, type TodayUnits } from "../today/types";
import { WeightInput, weightRange } from "./BodyFields";
import { macroGrams, RANGES, within } from "./goals";
import type {
  Body,
  CalcSettings,
  GoalSource,
  GoalValues,
  Missing,
  Preset,
  WeeklyPlan,
} from "./types";

const t = strings.goals;

/** A link row inside a card: label on the left, a value, a chevron. */
function LinkRow({ link, label, value }: { link: Target; label: string; value?: string }) {
  return (
    <AppLink
      link={link}
      className="transition-ff flex min-h-touch items-center gap-3 py-3 pr-4 text-ink no-underline hover:bg-surface-sunk"
    >
      <span className="min-w-0 flex-1 text-body">{label}</span>
      {value ? <span className="text-subhead text-ink-secondary">{value}</span> : null}
      <ChevronRight aria-hidden="true" size={18} className="flex-none text-ink-secondary" />
    </AppLink>
  );
}

/** A label and its value, in one row. */
function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-h-touch items-center justify-between gap-3 py-2 pr-4">
      <dt className="text-body">{label}</dt>
      <dd className="text-body text-ink-secondary">{value}</dd>
    </div>
  );
}

export const missingWords = (missing: Missing[]) =>
  t.missing.list(missing.map((m) => t.missing[m]));

/** "Today's weight" (feature spec §10.5): one field, in the member's unit. Saving again today replaces it. */
export function WeightSheet({
  unit,
  kg,
  saving,
  offline,
  onSave,
  onClose,
}: {
  unit: TodayUnits["weight"];
  kg: number | null;
  saving: boolean;
  offline: boolean;
  onSave: (kg: number) => void;
  onClose: () => void;
}) {
  const [value, setValue] = useState<number | null>(kg);
  const [tried, setTried] = useState(false);
  const ok = value !== null && within(value, RANGES.weightKg);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (ok && value !== null) onSave(value);
  };
  return (
    <Sheet open onClose={onClose} title={t.body.sheetTitle}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4 px-4">
        <WeightInput
          label={t.body.field}
          unit={unit}
          kg={kg}
          hint={t.body.sameDay}
          problem={
            tried && !ok ? t.body.outOfRange(...weightRange(unit, RANGES.weightKg)) : undefined
          }
          onChange={setValue}
        />
        {offline ? <p className="text-footnote text-ink-secondary">{t.needsConnection}</p> : null}
        <Button type="submit" full busy={saving ? t.body.saving : false} disabled={offline}>
          {t.body.save}
        </Button>
      </form>
    </Sheet>
  );
}

export type GoalsSheet =
  | { kind: "weight"; saving?: boolean }
  | { kind: "deletePreset"; id: string }
  | null;

/**
 * Goals (feature spec §10.1): today's goal and where it comes from, the
 * presets, the weekly plan, body, and the way to calculation settings.
 */
export function GoalsScreen({
  today,
  date,
  presets,
  plan,
  body,
  calc,
  units,
  nutrients,
  offline,
  sheet,
  links,
  actions,
}: {
  today:
    | { goal: GoalValues; source: GoalSource; target: number | null; missing: Missing[] }
    | "loading"
    | "failed";
  /** The phone's today, for "Weighed" and the weight sheet. */
  date: LocalDate;
  presets: Preset[];
  plan: WeeklyPlan;
  body: Body;
  calc: CalcSettings;
  units: TodayUnits;
  nutrients: NutrientSetting[];
  offline: boolean;
  sheet: GoalsSheet;
  links: {
    edit: Target;
    preset: (id: string) => Target;
    newPreset: Target;
    plan: Target;
    calc: Target;
    profile: Target;
  };
  actions: {
    onWeight: () => void;
    onSaveWeight: (kg: number) => void;
    onUsePreset: (id: string) => void;
    onDeletePreset: (id: string) => void;
    onConfirmDeletePreset: (id: string) => void;
    onCloseSheet: () => void;
    onRetry: () => void;
  };
}) {
  if (today === "loading") {
    return (
      <Card>
        <p className="sr-only">{strings.common.loading}</p>
        <div aria-hidden="true" className="flex flex-col gap-4">
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      </Card>
    );
  }
  if (today === "failed") {
    return (
      <ScreenProblem
        title={t.loadFailed.title}
        body={t.loadFailed.body}
        onRetry={actions.onRetry}
      />
    );
  }
  const { goal, source, target, missing } = today;
  const grams = macroGrams(goal, target);
  const sourceLine =
    source.kind === "usual"
      ? t.today.since(strings.formatDay(source.since))
      : source.kind === "weekly"
        ? t.today.weekly(source.preset)
        : t.today.day;
  const usedOn = (id: string): Weekday[] =>
    plan.on ? WEEKDAYS.filter((d) => plan.days[d] === id) : [];
  const dayNames = (days: Weekday[]) => t.dayList(days.map((d) => t.weekdays[d]));
  const deleting =
    sheet?.kind === "deletePreset" ? presets.find((p) => p.id === sheet.id) : undefined;

  return (
    <>
      <Card flush>
        <div className="flex items-start justify-between gap-3 px-4 pt-4">
          <div>
            <h2 className="text-body font-bold">{t.today.title}</h2>
            <p className="text-footnote text-ink-secondary">{sourceLine}</p>
          </div>
          <AppLink
            link={links.edit}
            className="-mt-2 -mr-2 inline-flex min-h-touch min-w-touch items-center justify-center font-semibold"
          >
            {t.today.edit}
          </AppLink>
        </div>
        <dl className="mt-1 ml-4 [&>div+div]:border-t [&>div+div]:border-rule">
          <Fact
            label={t.today.energy}
            value={target === null ? t.today.noEnergy : energyAmount(target, units.energy)}
          />
          {MACROS.map((key) => (
            <Fact
              key={key}
              label={strings.nutrients[key]}
              value={grams ? nutrientAmount(grams[key], "g", units.energy) : strings.today.unknown}
            />
          ))}
          <Fact
            label={t.today.water}
            value={goal.waterMl === null ? t.today.noWater : waterAmount(goal.waterMl, units.water)}
          />
          {goal.others.map((other) => {
            const setting = settingFor(nutrients, other.key);
            return (
              <Fact
                key={other.key}
                label={setting ? nutrientName(setting) : other.key}
                value={nutrientAmount(other.amount, setting?.unit ?? "g", units.energy)}
              />
            );
          })}
        </dl>
        {missing.length > 0 && goal.energy.kind === "calculated" ? (
          <div className="mx-4 mb-4 rounded-md bg-surface-sunk p-3">
            <p className="text-subhead">{t.today.missing(missingWords(missing))}</p>
            <AppLink
              link={links.profile}
              className="inline-flex min-h-touch items-center font-semibold"
            >
              {t.today.addProfile}
            </AppLink>
          </div>
        ) : source.kind === "usual" &&
          goal.energy.kind === "calculated" &&
          goal.macroMode === "percent" ? (
          <p className="px-4 pb-4 text-footnote text-ink-secondary">{t.today.start}</p>
        ) : (
          <div className="pb-2" />
        )}
      </Card>

      <Card flush>
        <h2 className="px-4 pt-4 text-body font-bold">{t.presets.title}</h2>
        {presets.length === 0 ? (
          <p className="px-4 pt-1 text-subhead text-ink-secondary">{t.presets.none}</p>
        ) : (
          <Rows>
            {presets.map((preset) => {
              const days = usedOn(preset.id);
              const energy =
                preset.goal.energy.kind === "typed"
                  ? energyAmount(preset.goal.energy.kcal, units.energy)
                  : t.today.calculated;
              return (
                <li key={preset.id} className="flex items-center gap-1">
                  <AppLink
                    link={links.preset(preset.id)}
                    className="transition-ff flex min-h-touch min-w-0 flex-1 flex-col justify-center py-2 text-ink no-underline"
                  >
                    <span className="text-body">{preset.name}</span>
                    <span className="text-footnote text-ink-secondary">
                      {days.length > 0 ? t.pair(energy, t.presets.usedBy(dayNames(days))) : energy}
                    </span>
                  </AppLink>
                  <button
                    type="button"
                    disabled={offline}
                    onClick={() => actions.onUsePreset(preset.id)}
                    className="transition-ff inline-flex min-h-touch flex-none items-center rounded-sm px-2 text-subhead font-semibold text-accent hover:bg-surface-sunk disabled:opacity-40"
                  >
                    {t.presets.use}
                  </button>
                  <button
                    type="button"
                    disabled={offline}
                    onClick={() => actions.onDeletePreset(preset.id)}
                    aria-label={t.presets.deleteTitle(preset.name)}
                    className="transition-ff grid min-h-touch min-w-touch flex-none place-items-center rounded-sm text-danger hover:bg-surface-sunk disabled:opacity-40"
                  >
                    <Trash2 aria-hidden="true" size={20} />
                  </button>
                </li>
              );
            })}
          </Rows>
        )}
        <div className="px-4 pb-2">
          <AppLink
            link={links.newPreset}
            className="inline-flex min-h-touch items-center font-semibold"
          >
            {t.presets.new}
          </AppLink>
        </div>
      </Card>

      <Card flush>
        <div className="flex items-start justify-between gap-3 px-4 pt-4">
          <h2 className="text-body font-bold">{t.plan.title}</h2>
          <AppLink
            link={links.plan}
            className="-mt-2 -mr-2 inline-flex min-h-touch min-w-touch items-center justify-center font-semibold"
          >
            {t.plan.edit}
          </AppLink>
        </div>
        {plan.on ? (
          <>
            <p className="px-4 text-footnote text-ink-secondary">
              {t.plan.onFrom(strings.formatDay(plan.start))}
            </p>
            <dl className="ml-4 pb-2 [&>div+div]:border-t [&>div+div]:border-rule">
              {WEEKDAYS.map((day) => (
                <Fact
                  key={day}
                  label={t.weekdays[day]}
                  value={presets.find((p) => p.id === plan.days[day])?.name ?? t.plan.usual}
                />
              ))}
            </dl>
          </>
        ) : (
          <p className="px-4 pb-4 text-subhead text-ink-secondary">{t.plan.off}</p>
        )}
      </Card>

      <Card flush>
        <h2 className="px-4 pt-4 text-body font-bold">{t.body.title}</h2>
        <div className="flex items-center gap-3 py-2 pr-2 pl-4">
          <div className="min-w-0 flex-1">
            <p className="text-body">{t.body.weight}</p>
            <p className="text-footnote text-ink-secondary">
              {body.latest
                ? t.pair(
                    weightText(body.latest.kg, units.weight),
                    t.body.weighed(strings.formatDay(body.latest.date)),
                  )
                : t.body.noWeight}
            </p>
          </div>
          <Button variant="secondary" disabled={offline} onClick={actions.onWeight}>
            {t.body.update}
          </Button>
        </div>
        <dl className="ml-4 border-t border-rule">
          <Fact
            label={t.body.goalWeight}
            value={
              body.goalKg === null ? t.body.noGoalWeight : weightText(body.goalKg, units.weight)
            }
          />
        </dl>
        <p className="px-4 pb-4 text-footnote text-ink-secondary">{t.body.goalWeightHint}</p>
      </Card>

      <Card flush>
        <h2 className="px-4 pt-4 text-body font-bold">{t.how.title}</h2>
        <dl className="ml-4 [&>div+div]:border-t [&>div+div]:border-rule">
          <Fact label={t.how.formula} value={strings.today.breakdown.formulas[calc.formula]} />
          <Fact label={t.how.activity} value={strings.today.breakdown.levels[calc.activity]} />
          <Fact label={t.how.mode} value={strings.today.breakdown.modes[calc.mode]} />
        </dl>
        <ul className="ml-4 border-t border-rule">
          <li>
            <LinkRow link={links.calc} label={t.how.open} />
          </li>
        </ul>
      </Card>

      {offline ? (
        <p className="px-1 text-footnote text-ink-secondary">{t.needsConnection}</p>
      ) : null}

      {sheet?.kind === "weight" ? (
        <WeightSheet
          unit={units.weight}
          kg={body.latest?.date === date ? body.latest.kg : null}
          saving={sheet.saving ?? false}
          offline={offline}
          onSave={actions.onSaveWeight}
          onClose={actions.onCloseSheet}
        />
      ) : null}
      {deleting ? (
        <Sheet open onClose={actions.onCloseSheet} title={t.presets.deleteTitle(deleting.name)}>
          <div className="flex flex-col gap-3 px-4">
            {usedOn(deleting.id).length > 0 ? (
              <p className="text-subhead">{t.presets.deleteInUse(dayNames(usedOn(deleting.id)))}</p>
            ) : null}
            <Button
              variant="danger"
              full
              onClick={() => actions.onConfirmDeletePreset(deleting.id)}
            >
              {t.presets.delete}
            </Button>
            <Button variant="secondary" full onClick={actions.onCloseSheet}>
              {t.presets.keep}
            </Button>
          </div>
        </Sheet>
      ) : null}
    </>
  );
}
