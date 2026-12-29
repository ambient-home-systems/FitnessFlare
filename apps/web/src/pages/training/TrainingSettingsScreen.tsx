import {
  KG_BAR,
  KG_PLATES,
  LB_BAR,
  LB_PLATES,
  LIMITS,
  type LiftUnit,
  type OneRepFormula,
  type PlateStock,
  type TrainingSettings,
} from "@fitnessflare/schema";
import { ChevronRight, Minus, Plus, Trash2 } from "lucide-react";
import { type FormEvent, type ReactNode, useState } from "react";
import { strings } from "../../strings";
import type { AlertsState } from "../../strings/alerts";
import { AppLink, type Target } from "../../ui/AppLink";
import { Button } from "../../ui/Button";
import { Card, Rows, SectionTitle } from "../../ui/Card";
import { ChoiceList } from "../../ui/ChoiceList";
import { FIELD, FieldProblem } from "../../ui/Field";
import { ScreenProblem } from "../../ui/ScreenProblem";
import { Segmented } from "../../ui/Segmented";
import { Select } from "../../ui/Select";
import { Skeleton } from "../../ui/Skeleton";
import { Switch } from "../../ui/Switch";

/*
 * Training settings (feature spec §54; T3.11's mock screens). The member's
 * own; each setting saves on its own, the moment it is changed, and needs a
 * connection. Weights are kept in kilograms and shown in the member's unit.
 */

const t = strings.trainingSettings;

const LB_KG = 0.45359237;

/** A weight in a lifting unit, with as many decimal places as it has, up to two (§38.3): "45 lb", "1.25 kg". */
export function liftAmount(kg: number, unit: LiftUnit): string {
  const value = unit === "kg" ? kg : kg / LB_KG;
  return `${(Math.round(value * 100) / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })} ${unit}`;
}

/** Kilograms from a number typed in a lifting unit. */
function kgOf(typed: string, unit: LiftUnit): number | null {
  const n = Number(typed.trim());
  if (typed.trim() === "" || !Number.isFinite(n)) return null;
  return unit === "kg" ? n : n * LB_KG;
}

/** The number a weight is typed as, in its unit. */
function typedOf(kg: number, unit: LiftUnit): string {
  const value = unit === "kg" ? kg : kg / LB_KG;
  return String(Math.round(value * 100) / 100);
}

/** Two weights are the same plate when they agree to the gram. */
const samePlate = (a: number, b: number) => Math.abs(a - b) < 0.001;

/** The usual set of a unit (§54): the bar and the plates a new member has. */
export function usualSetOf(unit: LiftUnit): { barKg: number; plates: PlateStock[] } {
  return {
    barKg: unit === "kg" ? KG_BAR : LB_BAR,
    plates: structuredClone(unit === "kg" ? KG_PLATES : LB_PLATES),
  };
}

/** A setting's name, for saying which one is saving or failed. */
export type SettingKey = keyof TrainingSettings;

/** Where each setting stands: being saved, just saved, or not saved. */
export type SettingStatus = { key: SettingKey; state: "saving" | "saved" | "failed" } | null;

/** The part of the screen on show: the settings, or the plates. */
export type TrainingSettingsView = "main" | "plates";

/** The line beside one setting: saving, saved, or not saved. */
function StatusLine({ status, of }: { status: SettingStatus; of: SettingKey | SettingKey[] }) {
  const keys = Array.isArray(of) ? of : [of];
  if (!status || !keys.includes(status.key)) return null;
  if (status.state === "failed") return <FieldProblem>{t.saveFailed}</FieldProblem>;
  return (
    <p role="status" className="text-footnote text-ink-secondary">
      {status.state === "saving" ? t.saving : t.saved}
    </p>
  );
}

/** A number typed and saved with its own button, shown once it differs from what is saved. */
function SavedNumber({
  label,
  hint,
  unit,
  saved,
  disabled,
  check,
  onSave,
  children,
}: {
  label: string;
  hint?: string;
  unit: string;
  saved: string;
  disabled: boolean;
  /** What is wrong with what was typed, or null. */
  check: (typed: string) => string | null;
  onSave: (typed: string) => void;
  children?: ReactNode;
}) {
  const [typed, setTyped] = useState(saved);
  const [tried, setTried] = useState(false);
  const problem = tried ? check(typed) : null;
  const changed = typed.trim() !== saved;
  const id = `setting-${label.replace(/\W+/g, "-").toLowerCase()}`;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (check(typed) === null) onSave(typed.trim());
  };
  return (
    <form onSubmit={submit} noValidate>
      <label htmlFor={id} className="mb-1 block text-subhead font-semibold">
        {label}
      </label>
      <div className="flex items-center gap-2">
        <input
          id={id}
          inputMode="decimal"
          value={typed}
          disabled={disabled}
          onChange={(event) => setTyped(event.target.value)}
          aria-invalid={problem ? true : undefined}
          aria-describedby={hint ? `${id}-hint` : undefined}
          className={`${FIELD.replace("w-full", "w-28")} text-right tabular-nums disabled:opacity-40`}
        />
        <span className="text-subhead text-ink-secondary">{unit}</span>
        {changed ? (
          <Button type="submit" variant="plain" disabled={disabled} className="ml-auto">
            {strings.checkIn.sheet.save}
          </Button>
        ) : null}
      </div>
      {hint && !problem ? (
        <p id={`${id}-hint`} className="mt-1 text-footnote text-ink-secondary">
          {hint}
        </p>
      ) : null}
      {problem ? <FieldProblem>{problem}</FieldProblem> : null}
      {children}
    </form>
  );
}

/**
 * Alerts on a locked phone (plan §8.1): one switch for this phone. Turning
 * it on asks iOS; what iOS or the install allows is said beneath it. It
 * needs a connection either way.
 */
function AlertsRow({
  alerts,
  offline,
}: {
  alerts: { state: AlertsState; onChange: (on: boolean) => void };
  offline: boolean;
}) {
  const a = strings.alerts;
  const { state } = alerts;
  const blocked = state === "notInstalled" || state === "unsupported" || state === "notSetUp";
  const warn = state === "refused" || state === "failed" || blocked;
  return (
    <li className="py-1">
      <Switch
        label={a.switch}
        checked={state === "on" || state === "asking"}
        disabled={offline || blocked || state === "asking"}
        onChange={alerts.onChange}
        hint={warn ? undefined : a.hint[state]}
      />
      {warn ? (
        <p className="mt-1 text-footnote font-semibold text-warn" role="status">
          {a.hint[state]}
        </p>
      ) : null}
      {state === "on" ? <p className="mt-1 text-footnote text-ink-secondary">{a.covers}</p> : null}
    </li>
  );
}

function Loading() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true">
      <p className="sr-only">{t.loading}</p>
      {[0, 1, 2].map((n) => (
        <Card key={n}>
          <Skeleton className="h-6 w-1/2" />
          <Skeleton className="mt-3 h-11 w-full" />
        </Card>
      ))}
    </div>
  );
}

/**
 * Training settings (`/training/settings`, §54): weights lifted, the bar and
 * the plates; the usual rest and whether one starts after each set; the
 * estimated maximum's formula; effort, the screen kept awake, sound and the
 * card on Today. A setting this phone cannot honour says so beside its
 * switch. Offline, every control is turned off.
 */
export function TrainingSettingsScreen({
  settings,
  view,
  status,
  offline,
  cannot,
  offer,
  links,
  onChange,
  onTakeOffer,
  onDeclineOffer,
  onRetry,
  weather,
  alerts,
}: {
  settings: TrainingSettings | "loading" | "failed";
  view: TrainingSettingsView;
  status: SettingStatus;
  offline: boolean;
  /** What this phone cannot do: play a tone in the background, keep the screen awake. */
  cannot: ("tone" | "awake")[];
  /** Once, after "Weights lifted" changes: switching the plates and bar to that unit's usual set. */
  offer: LiftUnit | null;
  /** `zones`, the heart-rate zones' row with what is set (3B, feature spec §67): drawn only when given. */
  links: { plates: Target; zones?: { target: Target; line: string } };
  onChange: (key: SettingKey, patch: Partial<TrainingSettings>) => void;
  onTakeOffer: () => void;
  onDeclineOffer: () => void;
  onRetry: () => void;
  /**
   * The member's own weather switch (feature spec §75.2, T3.22), drawn only
   * when the install has weather on. Left out, there is no row at all.
   */
  weather?: { on: boolean; onChange: (on: boolean) => void };
  /**
   * Alerts on a locked phone (plan §8.1, T3.33): where they stand on this
   * phone, and turning them on or off. Drawn only when given.
   */
  alerts?: { state: AlertsState; onChange: (on: boolean) => void };
}) {
  if (settings === "loading") return <Loading />;
  if (settings === "failed") {
    return <ScreenProblem title={t.failed.title} body={t.failed.body} onRetry={onRetry} />;
  }
  if (view === "plates") {
    return (
      <PlatesScreen settings={settings} status={status} offline={offline} onChange={onChange} />
    );
  }
  const unit = settings.weightUnit;
  const set = <K extends SettingKey>(key: K, value: TrainingSettings[K]) =>
    onChange(key, { [key]: value } as Partial<TrainingSettings>);
  const plateLine =
    settings.plates.length === 0
      ? t.platesNone
      : t.platesLine(
          settings.plates
            .map((plate) => liftAmount(plate.kg, settings.plateUnit).split(" ")[0])
            .join(", ") + ` ${settings.plateUnit}`,
        );
  const usual = offer ? usualSetOf(offer) : null;
  const restMinutes = String(settings.restSeconds / 60);
  return (
    <div className="flex flex-col gap-3">
      {offline ? (
        <p className="px-1 text-footnote text-ink-secondary">{t.needsConnection}</p>
      ) : null}

      <SectionTitle>{t.weights}</SectionTitle>
      <Card>
        <div className="flex flex-col gap-4">
          <div>
            <Select
              label={t.weightUnit}
              value={unit}
              disabled={offline}
              onChange={(value) => set("weightUnit", value as LiftUnit)}
              options={(["lb", "kg"] as const).map((value) => ({
                value,
                label: t.weightUnits[value],
              }))}
            />
            <p className="mt-1 text-footnote text-ink-secondary">{t.weightUnitHint}</p>
            <StatusLine status={status} of="weightUnit" />
          </div>
          {offer && usual ? (
            <section
              className="rounded-sm bg-surface-sunk p-3"
              aria-label={t.switchOffer.title(t.weightUnits[offer])}
            >
              <p className="text-body font-semibold">{t.switchOffer.title(t.weightUnits[offer])}</p>
              <p className="mt-1 text-subhead">
                {t.switchOffer.body(
                  liftAmount(usual.barKg, offer),
                  `${usual.plates.map((p) => liftAmount(p.kg, offer).split(" ")[0]).join(", ")} ${offer}`,
                )}
              </p>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <Button variant="secondary" disabled={offline} onClick={onDeclineOffer}>
                  {t.switchOffer.no}
                </Button>
                <Button disabled={offline} onClick={onTakeOffer}>
                  {t.switchOffer.yes}
                </Button>
              </div>
            </section>
          ) : null}
          <SavedNumber
            key={`bar-${unit}-${settings.barKg}`}
            label={t.bar}
            hint={t.barHint}
            unit={unit}
            saved={typedOf(settings.barKg, unit)}
            disabled={offline}
            check={(typed) => {
              const kg = kgOf(typed, unit);
              return kg === null || kg < 0 || kg > LIMITS.barKg ? t.barRange : null;
            }}
            onSave={(typed) => set("barKg", kgOf(typed, unit) ?? settings.barKg)}
          >
            <StatusLine status={status} of="barKg" />
          </SavedNumber>
        </div>
      </Card>
      <Card flush>
        <Rows>
          <li>
            <AppLink
              link={links.plates}
              className="transition-ff flex min-h-touch items-center gap-3 py-3 text-ink no-underline"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-body">{t.plates}</span>
                <span className="block text-footnote text-ink-secondary">{plateLine}</span>
              </span>
              <ChevronRight aria-hidden="true" size={20} className="flex-none text-ink-secondary" />
            </AppLink>
          </li>
        </Rows>
      </Card>
      {links.zones ? (
        <Card flush>
          <Rows>
            <li>
              <AppLink
                link={links.zones.target}
                className="transition-ff flex min-h-touch items-center gap-3 py-3 text-ink no-underline"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-body">{strings.activities.zones.row}</span>
                  <span className="block text-footnote text-ink-secondary">{links.zones.line}</span>
                </span>
                <ChevronRight
                  aria-hidden="true"
                  size={20}
                  className="flex-none text-ink-secondary"
                />
              </AppLink>
            </li>
          </Rows>
        </Card>
      ) : null}

      <SectionTitle>{t.rest}</SectionTitle>
      <Card>
        <div className="flex flex-col gap-3">
          <SavedNumber
            key={`rest-${settings.restSeconds}`}
            label={t.usualRest}
            hint={t.usualRestHint}
            unit={strings.timers.min}
            saved={restMinutes}
            disabled={offline}
            check={(typed) => {
              const n = Number(typed);
              return typed.trim() === "" ||
                !Number.isFinite(n) ||
                n < 0 ||
                n * 60 > LIMITS.restSeconds ||
                !Number.isInteger(Math.round(n * 60 * 1000) / 1000)
                ? t.restRange
                : null;
            }}
            onSave={(typed) => set("restSeconds", Math.round(Number(typed) * 60))}
          >
            <StatusLine status={status} of="restSeconds" />
          </SavedNumber>
          <div>
            <Switch
              label={t.restAfterSet}
              checked={settings.restAfterSet}
              disabled={offline}
              onChange={(on) => set("restAfterSet", on)}
              hint={settings.restAfterSet ? t.restAfterSetOn : t.restAfterSetOff}
            />
            <StatusLine status={status} of="restAfterSet" />
          </div>
        </div>
      </Card>

      <SectionTitle>{t.estimates}</SectionTitle>
      <Card>
        <p className="mb-1 text-subhead font-semibold">{t.formula}</p>
        <ChoiceList<OneRepFormula>
          label={t.formula}
          value={settings.oneRepFormula}
          onChange={(formula) => (offline ? undefined : set("oneRepFormula", formula))}
          options={(["epley", "brzycki"] as const).map((value) => ({
            value,
            label: t.formulas[value],
            detail: t.formulaLines[value],
            disabled: offline ? t.needsConnection : undefined,
          }))}
        />
        <p className="mt-2 text-footnote text-ink-secondary">{t.formulaNote}</p>
        <StatusLine status={status} of="oneRepFormula" />
      </Card>

      <SectionTitle>{t.workout}</SectionTitle>
      <Card flush>
        <Rows>
          <li className="py-1">
            <Switch
              label={t.effort}
              checked={settings.effort}
              disabled={offline}
              onChange={(on) => set("effort", on)}
              hint={settings.effort ? t.effortOn : t.effortOff}
            />
            <StatusLine status={status} of="effort" />
          </li>
          <li className="py-1">
            <Switch
              label={t.keepAwake}
              checked={settings.keepAwake}
              disabled={offline}
              onChange={(on) => set("keepAwake", on)}
              hint={settings.keepAwake ? t.keepAwakeOn : t.keepAwakeOff}
            />
            {cannot.includes("awake") && settings.keepAwake ? (
              <p className="mt-1 text-footnote font-semibold text-warn">{t.cannotAwake}</p>
            ) : null}
            <StatusLine status={status} of="keepAwake" />
          </li>
          <li className="py-1">
            <Switch
              label={t.sound}
              checked={settings.sound}
              disabled={offline}
              onChange={(on) => set("sound", on)}
              hint={settings.sound ? t.soundOn : t.soundOff}
            />
            {cannot.includes("tone") && settings.sound ? (
              <p className="mt-1 text-footnote font-semibold text-warn">{t.cannotTone}</p>
            ) : null}
            <StatusLine status={status} of="sound" />
          </li>
          {alerts ? <AlertsRow alerts={alerts} offline={offline} /> : null}
          <li className="py-1">
            <Switch
              label={t.showOnToday}
              checked={settings.showOnToday}
              disabled={offline}
              onChange={(on) => set("showOnToday", on)}
              hint={settings.showOnToday ? t.showOnTodayOn : t.showOnTodayOff}
            />
            <StatusLine status={status} of="showOnToday" />
          </li>
          {weather ? (
            <li className="py-1">
              <Switch
                label={strings.weather.memberSwitch}
                checked={weather.on}
                disabled={offline}
                onChange={weather.onChange}
                hint={strings.weather.memberHint}
              />
              <StatusLine status={status} of="weather" />
            </li>
          ) : null}
        </Rows>
      </Card>
    </div>
  );
}

/**
 * The plates (§54): the unit they are marked in; the usual sizes of that
 * unit and any of the member's own, each a switch; a count of pairs where
 * there are few; and a size of their own added. Each change saves at once.
 */
function PlatesScreen({
  settings,
  status,
  offline,
  onChange,
}: {
  settings: TrainingSettings;
  status: SettingStatus;
  offline: boolean;
  onChange: (key: SettingKey, patch: Partial<TrainingSettings>) => void;
}) {
  const unit = settings.plateUnit;
  const usual = (unit === "kg" ? KG_PLATES : LB_PLATES).map((plate) => plate.kg);
  const own = settings.plates
    .map((plate) => plate.kg)
    .filter((kg) => !usual.some((u) => samePlate(u, kg)));
  const sizes = [...usual, ...own].sort((a, b) => b - a);
  const held = (kg: number) => settings.plates.find((plate) => samePlate(plate.kg, kg));
  const setPlates = (plates: PlateStock[]) =>
    onChange("plates", { plates: [...plates].sort((a, b) => b.kg - a.kg) });
  const [typed, setTyped] = useState("");
  const [tried, setTried] = useState(false);
  const typedKg = kgOf(typed, unit);
  const problem = !tried
    ? null
    : typedKg === null || typedKg <= 0 || typedKg > LIMITS.plateKg
      ? t.sizeRange
      : sizes.some((kg) => samePlate(kg, typedKg))
        ? t.sizeThere
        : null;
  const full = settings.plates.length >= LIMITS.plateSizes;
  const add = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (typedKg === null || typedKg <= 0 || typedKg > LIMITS.plateKg) return;
    if (sizes.some((kg) => samePlate(kg, typedKg))) return;
    setPlates([...settings.plates, { kg: typedKg, pairs: null }]);
    setTyped("");
    setTried(false);
  };
  return (
    <div className="flex flex-col gap-3">
      <p className="px-1 text-subhead text-ink-secondary">{t.platesIntro}</p>
      {offline ? (
        <p className="px-1 text-footnote text-ink-secondary">{t.needsConnection}</p>
      ) : null}
      <Card>
        <p className="mb-1 text-subhead font-semibold">{t.plateUnit}</p>
        <Segmented<LiftUnit>
          label={t.plateUnit}
          value={unit}
          options={[
            { value: "lb", label: t.weightUnits.lb },
            { value: "kg", label: t.weightUnits.kg },
          ]}
          onChange={(value) => (offline ? undefined : onChange("plateUnit", { plateUnit: value }))}
        />
        <StatusLine status={status} of="plateUnit" />
      </Card>
      <Card flush label={t.platesTitle}>
        <Rows>
          {sizes.map((kg) => {
            const plate = held(kg);
            const size = liftAmount(kg, unit);
            const mine = !usual.some((u) => samePlate(u, kg));
            return (
              <li key={kg} className="py-1">
                <div className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <Switch
                      label={t.plateSize(size)}
                      checked={plate !== undefined}
                      disabled={offline || (!plate && full)}
                      onChange={(on) =>
                        setPlates(
                          on
                            ? [...settings.plates, { kg, pairs: null }]
                            : settings.plates.filter((p) => !samePlate(p.kg, kg)),
                        )
                      }
                    />
                  </div>
                  {mine ? (
                    <Button
                      variant="plain"
                      aria-label={t.remove(size)}
                      disabled={offline}
                      icon={<Trash2 aria-hidden="true" size={20} />}
                      onClick={() => setPlates(settings.plates.filter((p) => !samePlate(p.kg, kg)))}
                    />
                  ) : null}
                </div>
                {plate ? (
                  <div className="flex items-center gap-2 pb-1">
                    <span className="flex-1 text-footnote text-ink-secondary">
                      {plate.pairs === null ? t.pairsAny : t.pairsOf(plate.pairs)}
                    </span>
                    <Button
                      variant="secondary"
                      aria-label={t.fewer(size)}
                      disabled={offline || plate.pairs === null}
                      icon={<Minus aria-hidden="true" size={18} />}
                      onClick={() =>
                        setPlates(
                          settings.plates.map((p) =>
                            samePlate(p.kg, kg)
                              ? {
                                  ...p,
                                  pairs: p.pairs === null || p.pairs <= 1 ? null : p.pairs - 1,
                                }
                              : p,
                          ),
                        )
                      }
                    />
                    <Button
                      variant="secondary"
                      aria-label={t.more(size)}
                      disabled={offline || plate.pairs === LIMITS.platePairs}
                      icon={<Plus aria-hidden="true" size={18} />}
                      onClick={() =>
                        setPlates(
                          settings.plates.map((p) =>
                            samePlate(p.kg, kg)
                              ? { ...p, pairs: p.pairs === null ? 1 : p.pairs + 1 }
                              : p,
                          ),
                        )
                      }
                    />
                  </div>
                ) : null}
              </li>
            );
          })}
        </Rows>
      </Card>
      <p className="px-1 text-footnote text-ink-secondary">{t.pairsHint}</p>
      <StatusLine status={status} of="plates" />
      <Card>
        <form onSubmit={add} noValidate>
          <label htmlFor="new-plate" className="mb-1 block text-subhead font-semibold">
            {t.addPlate}
          </label>
          <div className="flex items-center gap-2">
            <input
              id="new-plate"
              inputMode="decimal"
              value={typed}
              disabled={offline || full}
              onChange={(event) => setTyped(event.target.value)}
              aria-invalid={problem ? true : undefined}
              aria-label={t.newSize}
              className={`${FIELD.replace("w-full", "w-28")} text-right tabular-nums disabled:opacity-40`}
            />
            <span className="text-subhead text-ink-secondary">{unit}</span>
            <Button
              type="submit"
              variant="secondary"
              className="ml-auto"
              disabled={offline || full}
              icon={<Plus aria-hidden="true" size={18} />}
            >
              {t.add}
            </Button>
          </div>
          {problem ? <FieldProblem>{problem}</FieldProblem> : null}
          {full ? <p className="mt-1 text-footnote text-ink-secondary">{t.platesFull}</p> : null}
        </form>
      </Card>
    </div>
  );
}
