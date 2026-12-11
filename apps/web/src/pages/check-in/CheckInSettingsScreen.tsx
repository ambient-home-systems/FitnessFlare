import { ArrowDown, ArrowUp, ChevronRight } from "lucide-react";
import { type FormEvent, useState } from "react";
import { strings } from "../../strings";
import { AppLink, type Target } from "../../ui/AppLink";
import { Button } from "../../ui/Button";
import { Card, Rows, SectionTitle } from "../../ui/Card";
import { Notice } from "../../ui/Notice";
import { Select } from "../../ui/Select";
import { Switch } from "../../ui/Switch";
import type { SaveStatus } from "../settings/SettingsScreens";
import {
  BUILT_IN_MEASUREMENTS,
  type Category,
  type CheckInSettings,
  type CheckInThing,
  VITALS,
} from "./types";

const t = strings.checkIn.settings;
const c = strings.checkIn;

/** The part of What to show on screen: the list, or what one thing opens to. */
export type SettingsView = "main" | "measurements" | "vitals" | "fasting";

/** The fast targets offered (§24.1): this project's own steps. */
const FAST_TARGETS = [12, 14, 16, 18, 20, 24] as const;

const iconButton =
  "transition-ff grid min-h-touch min-w-touch flex-none place-items-center rounded-sm text-ink-secondary hover:bg-surface-sunk disabled:opacity-30";

function move<T>(list: T[], index: number, by: -1 | 1): T[] {
  const next = [...list];
  const [item] = next.splice(index, 1);
  if (item !== undefined) next.splice(index + by, 0, item);
  return next;
}

/** The foot: what went wrong, offline, and Save. */
function SaveFoot({ status, offline }: { status: SaveStatus; offline: boolean }) {
  return (
    <div className="flex flex-col gap-3 pt-2">
      {status === "failed" ? <Notice problem>{t.failed}</Notice> : null}
      {offline ? (
        <p className="px-1 text-footnote text-ink-secondary">{t.needsConnection}</p>
      ) : null}
      <Button type="submit" full busy={status === "saving" ? t.saving : false} disabled={offline}>
        {status === "saved" ? t.saved : strings.checkIn.sheet.save}
      </Button>
    </div>
  );
}

/**
 * What to show, under More (feature spec §29.1): the eight things of
 * Today's Check-in card, each with a switch, in the member's order. Weight
 * is on for a new member and the rest off. Measurements, Vitals and Fasting
 * open to their own settings. Under 18, Fasting is listed and cannot be
 * turned on. Turning something off hides its row and deletes nothing.
 */
export function CheckInSettingsScreen({
  settings,
  categories,
  view,
  status,
  offline,
  links,
  offered,
  onSave,
}: {
  settings: CheckInSettings;
  /** The member's own measurement categories, archived ones included. */
  categories: Category[];
  view: SettingsView;
  status: SaveStatus;
  offline: boolean;
  links: { open: (view: Exclude<SettingsView, "main">) => Target; categories: Target };
  /**
   * The things the app offers so far; the rest are not listed. The mock
   * screens offer all eight. Moving one keeps the others where they were.
   */
  offered?: readonly CheckInThing[];
  onSave: (settings: CheckInSettings) => void;
}) {
  const [draft, setDraft] = useState(settings);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSave(draft);
  };
  const isOn = (thing: CheckInThing) => draft.on.includes(thing);
  const setOn = (thing: CheckInThing, on: boolean) => {
    let next: CheckInSettings = {
      ...draft,
      on: on ? [...draft.on, thing] : draft.on.filter((x) => x !== thing),
    };
    // Turning one on for the first time turns on its usual starters (Default).
    if (on && thing === "measurements" && !draft.measurements.some((m) => m.on)) {
      next = {
        ...next,
        measurements: draft.measurements.map((m) =>
          m.key === "waist" || m.key === "bodyFat" ? { ...m, on: true } : m,
        ),
      };
    }
    if (on && thing === "vitals" && draft.vitals.length === 0) {
      next = { ...next, vitals: ["restingHeartRate", "bloodPressure"] };
    }
    setDraft(next);
  };

  if (view === "measurements") {
    const mine = categories.filter((category) => !category.archived);
    const measured = (key: string) => draft.measurements.find((m) => m.key === key)?.on ?? false;
    const setMeasured = (key: string, on: boolean) =>
      setDraft({
        ...draft,
        measurements: draft.measurements.some((m) => m.key === key)
          ? draft.measurements.map((m) => (m.key === key ? { ...m, on } : m))
          : [...draft.measurements, { key, on }],
      });
    return (
      <form onSubmit={submit} noValidate className="flex flex-col gap-3">
        <p className="px-1 text-subhead text-ink-secondary">{t.measurementsIntro}</p>
        <SectionTitle>{t.builtIn}</SectionTitle>
        <Card flush>
          <Rows>
            {BUILT_IN_MEASUREMENTS.map((key) => (
              <li key={key}>
                <Switch
                  label={c.measurements[key]}
                  checked={measured(key)}
                  disabled={offline}
                  onChange={(on) => setMeasured(key, on)}
                />
              </li>
            ))}
          </Rows>
        </Card>
        <SectionTitle>{t.yours}</SectionTitle>
        <Card flush>
          <Rows>
            {mine.map((category) => (
              <li key={category.id}>
                <Switch
                  label={category.name}
                  checked={measured(category.id)}
                  disabled={offline}
                  onChange={(on) => setMeasured(category.id, on)}
                />
              </li>
            ))}
            <li>
              <AppLink
                link={links.categories}
                className="transition-ff flex min-h-touch items-center justify-between gap-3 font-semibold no-underline"
              >
                <span>{t.categories}</span>
                <ChevronRight aria-hidden="true" size={20} className="text-ink-secondary" />
              </AppLink>
            </li>
          </Rows>
        </Card>
        <SaveFoot status={status} offline={offline} />
      </form>
    );
  }

  if (view === "vitals") {
    return (
      <form onSubmit={submit} noValidate className="flex flex-col gap-3">
        <p className="px-1 text-subhead text-ink-secondary">{t.vitalsIntro}</p>
        <Card flush>
          <Rows>
            {VITALS.map((vital) => (
              <li key={vital}>
                <Switch
                  label={c.vitals[vital]}
                  checked={draft.vitals.includes(vital)}
                  disabled={offline}
                  onChange={(on) =>
                    setDraft({
                      ...draft,
                      vitals: on
                        ? VITALS.filter((v) => v === vital || draft.vitals.includes(v))
                        : draft.vitals.filter((v) => v !== vital),
                    })
                  }
                />
              </li>
            ))}
          </Rows>
        </Card>
        <p className="px-1 text-footnote text-ink-secondary">{c.vital.record}</p>
        <SaveFoot status={status} offline={offline} />
      </form>
    );
  }

  if (view === "fasting") {
    if (draft.under18) {
      return (
        <Card>
          <p className="text-subhead">{t.fastUnder18}</p>
        </Card>
      );
    }
    return (
      <form onSubmit={submit} noValidate className="flex flex-col gap-3">
        <Card>
          <Select
            label={t.fastTarget}
            value={String(draft.fastTargetHours)}
            disabled={offline}
            options={FAST_TARGETS.map((hours) => ({
              value: String(hours),
              label: t.fastTargetValue(hours),
            }))}
            onChange={(value) => setDraft({ ...draft, fastTargetHours: Number(value) })}
          />
        </Card>
        <SaveFoot status={status} offline={offline} />
      </form>
    );
  }

  const listed = draft.order.filter((thing) => !offered || offered.includes(thing));
  /** Moves a listed thing past its listed neighbour; things not listed keep their places. */
  const moveListed = (index: number, by: -1 | 1) => {
    const moved = move(listed, index, by);
    let next = 0;
    return draft.order.map((thing) => (listed.includes(thing) ? (moved[next++] ?? thing) : thing));
  };
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      <p className="px-1 text-subhead text-ink-secondary">{t.intro}</p>
      <Card flush>
        <Rows label={t.whatToShow}>
          {listed.map((thing, index) => {
            const name = c.things[thing];
            const fastingClosed = thing === "fasting" && draft.under18;
            const opens =
              thing === "measurements" || thing === "vitals" || thing === "fasting" ? thing : null;
            return (
              <li key={thing} className="flex items-center gap-1">
                <div className="min-w-0 flex-1">
                  <Switch
                    label={name}
                    checked={isOn(thing) && !fastingClosed}
                    disabled={offline || fastingClosed}
                    hint={fastingClosed ? t.fastUnder18 : undefined}
                    onChange={(on) => setOn(thing, on)}
                  />
                </div>
                <button
                  type="button"
                  disabled={index === 0}
                  aria-label={t.up(name)}
                  onClick={() => setDraft({ ...draft, order: moveListed(index, -1) })}
                  className={iconButton}
                >
                  <ArrowUp aria-hidden="true" size={20} />
                </button>
                <button
                  type="button"
                  disabled={index === listed.length - 1}
                  aria-label={t.down(name)}
                  onClick={() => setDraft({ ...draft, order: moveListed(index, 1) })}
                  className={iconButton}
                >
                  <ArrowDown aria-hidden="true" size={20} />
                </button>
                {opens ? (
                  <AppLink
                    link={links.open(opens)}
                    aria-label={t.open(name)}
                    className={iconButton}
                  >
                    <ChevronRight aria-hidden="true" size={20} />
                  </AppLink>
                ) : (
                  <span aria-hidden="true" className="w-touch flex-none" />
                )}
              </li>
            );
          })}
        </Rows>
      </Card>
      <SaveFoot status={status} offline={offline} />
    </form>
  );
}
