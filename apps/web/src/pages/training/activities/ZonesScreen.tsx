import {
  ageOn,
  LIMITS,
  type LocalDate,
  type MaxSource,
  type RestingSource,
  type ZoneMethod,
  type ZoneSettings,
  zoneRanges,
  zonesOn,
} from "@fitnessflare/schema";
import { useState } from "react";
import { strings } from "../../../strings";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { ChoiceList } from "../../../ui/ChoiceList";
import { FieldProblem, TextField } from "../../../ui/Field";
import { Notice } from "../../../ui/Notice";
import { dayMonth } from "./format";
import type { ZonesHave } from "./types";

const t = strings.activities.zones;

const beatsOf = (text: string): number | null => {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  const value = Number(trimmed);
  return Number.isInteger(value) ? value : Number.NaN;
};

const inRange = (value: number | null, range: { min: number; max: number }) =>
  value !== null && !Number.isNaN(value) && value >= range.min && value <= range.max;

/** The zones screen's draft: the settings, with the typed numbers as typed. */
type Draft = {
  method: ZoneMethod;
  maxFrom: MaxSource;
  maxTyped: string;
  restingFrom: RestingSource;
  restingTyped: string;
  own: string[];
};

function draftOf(settings: ZoneSettings, have: ZonesHave): Draft {
  return {
    method: settings.method,
    maxFrom: settings.maxFrom,
    maxTyped: settings.maxTyped === null ? "" : String(settings.maxTyped),
    // With no reading in Check-in, the resting rate can only be typed.
    restingFrom: have.restingFromCheckIn === null ? "typed" : settings.restingFrom,
    restingTyped: settings.restingTyped === null ? "" : String(settings.restingTyped),
    own: (settings.own ?? [0, 0, 0, 0, 0]).map((b) => (b === 0 ? "" : String(b))),
  };
}

/** The settings a draft would save, with anything out of range left empty. */
function settingsOf(draft: Draft): ZoneSettings {
  const max = beatsOf(draft.maxTyped);
  const resting = beatsOf(draft.restingTyped);
  const own = draft.own.map(beatsOf);
  return {
    method: draft.method,
    maxFrom: draft.maxFrom,
    maxTyped: inRange(max, LIMITS.maxHeartRate) ? max : null,
    restingFrom: draft.restingFrom,
    restingTyped: inRange(resting, LIMITS.restingHeartRate) ? resting : null,
    own: own.every((b) => inRange(b, LIMITS.heartRate)) ? (own as number[]) : null,
  };
}

/**
 * Heart-rate zones (feature spec §67): five zones, the member's own, by a
 * share of the maximum, a share of the reserve (Karvonen's method), or
 * bounds they type. The screen always says where the maximum comes from,
 * and calls an estimate one. The table shows the zones as they will be,
 * changing as anything is typed. No zone has a name or a warning colour.
 */
export function ZonesScreen({
  settings,
  have,
  today,
  status,
  offline,
  showProblems = false,
  onSave,
}: {
  settings: ZoneSettings;
  have: ZonesHave;
  today: LocalDate;
  status: "ready" | "saving" | "saved" | "failed";
  offline: boolean;
  /** Show every problem as if Save had been pressed, for the mock harness. */
  showProblems?: boolean;
  onSave: (settings: ZoneSettings) => void;
}) {
  const [draft, setDraft] = useState(() => draftOf(settings, have));
  const [tried, setTried] = useState(showProblems);
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));
  const saved = settingsOf(draft);
  const zones = zonesOn(saved, today, {
    birthDate: have.birthDate,
    testedMax: have.testedMax?.beats ?? null,
    restingFromCheckIn: have.restingFromCheckIn?.beats ?? null,
  });
  const under18 = have.birthDate !== null && ageOn(have.birthDate, today) < 18;

  const maxTyped = beatsOf(draft.maxTyped);
  const restingTyped = beatsOf(draft.restingTyped);
  const own = draft.own.map(beatsOf);
  const problems = {
    max:
      draft.method !== "own" &&
      draft.maxFrom === "typed" &&
      maxTyped !== null &&
      !inRange(maxTyped, LIMITS.maxHeartRate)
        ? t.range
        : undefined,
    resting:
      draft.method === "reserve" &&
      draft.restingFrom === "typed" &&
      restingTyped !== null &&
      !inRange(restingTyped, LIMITS.restingHeartRate)
        ? t.range
        : undefined,
    own: own.map((b) => (b !== null && !inRange(b, LIMITS.heartRate) ? t.range : undefined)),
    order:
      draft.method === "own" &&
      own.every((b) => b !== null) &&
      own.some((b, i) => i > 0 && (b ?? 0) <= (own[i - 1] ?? 0))
        ? t.ownOrder
        : undefined,
  };
  const shownProblems =
    tried || own.every((b) => b !== null) ? problems : { ...problems, order: undefined };

  const estimate =
    have.birthDate === null
      ? null
      : zonesOn({ ...saved, method: "max", maxFrom: "age" }, today, {
          birthDate: have.birthDate,
          testedMax: null,
          restingFromCheckIn: null,
        });
  const estimateBeats = estimate?.ok ? (estimate.max?.beats ?? null) : null;

  return (
    <div className="flex flex-col gap-3">
      <p className="px-1 text-subhead text-ink-secondary">{t.intro}</p>
      {offline ? <Notice>{t.needsConnection}</Notice> : null}
      {status === "failed" ? <Notice problem>{t.failed}</Notice> : null}
      {status === "saved" ? <Notice>{t.saved}</Notice> : null}

      <Card>
        <h2 className="text-body font-bold">{t.method}</h2>
        <ChoiceList
          label={t.method}
          value={draft.method}
          onChange={(value) => set("method", value)}
          options={(["max", "reserve", "own"] as const).map((method) => ({
            value: method,
            label: t.methods[method],
            detail: t.methodHints[method],
          }))}
        />
      </Card>

      {draft.method !== "own" ? (
        <Card>
          <h2 className="text-body font-bold">{t.max}</h2>
          <ChoiceList
            label={t.max}
            value={draft.maxFrom}
            onChange={(value) => set("maxFrom", value)}
            options={[
              {
                value: "age",
                label: t.maxFrom.age,
                detail:
                  estimateBeats === null || draft.maxFrom === "age"
                    ? undefined
                    : t.maxEstimate(estimateBeats),
                disabled: have.birthDate === null ? t.maxNoBirthDate : undefined,
              },
              { value: "typed", label: t.maxFrom.typed },
              {
                value: "tested",
                label: t.maxFrom.tested,
                detail: have.testedMax
                  ? t.maxTested(have.testedMax.beats, dayMonth(have.testedMax.date))
                  : undefined,
                disabled: have.testedMax === null ? t.maxNoTest : undefined,
              },
            ]}
          />
          {draft.maxFrom === "age" && estimateBeats !== null ? (
            <>
              <p className="mt-2 text-subhead font-semibold">{t.maxEstimate(estimateBeats)}</p>
              <p className="mt-1 text-footnote text-ink-secondary">{t.maxEstimateSource}</p>
              {under18 ? (
                <p className="mt-1 text-footnote text-ink-secondary">{t.maxUnder18}</p>
              ) : null}
            </>
          ) : null}
          {draft.maxFrom === "typed" ? (
            <TextField
              className="mt-2"
              label={t.maxTyped}
              inputMode="numeric"
              value={draft.maxTyped}
              onChange={(value) => set("maxTyped", value)}
              problem={shownProblems.max}
            />
          ) : null}
        </Card>
      ) : null}

      {draft.method === "reserve" ? (
        <Card>
          <h2 className="text-body font-bold">{t.resting}</h2>
          <ChoiceList
            label={t.resting}
            value={draft.restingFrom}
            onChange={(value) => set("restingFrom", value)}
            options={[
              {
                value: "check_in",
                label: t.restingFrom.check_in,
                detail: have.restingFromCheckIn
                  ? t.restingCheckIn(
                      have.restingFromCheckIn.beats,
                      dayMonth(have.restingFromCheckIn.date),
                    )
                  : undefined,
                disabled: have.restingFromCheckIn === null ? t.restingNone : undefined,
              },
              { value: "typed", label: t.restingFrom.typed },
            ]}
          />
          {draft.restingFrom === "typed" ? (
            <TextField
              className="mt-2"
              label={t.restingTyped}
              inputMode="numeric"
              value={draft.restingTyped}
              onChange={(value) => set("restingTyped", value)}
              problem={shownProblems.resting}
            />
          ) : null}
          {!zones.ok && zones.missing === "resting" ? (
            <p className="mt-2 text-footnote text-ink-secondary">{t.reserveNeeds}</p>
          ) : null}
        </Card>
      ) : null}

      {draft.method === "own" ? (
        <Card>
          <h2 className="text-body font-bold">{t.methods.own}</h2>
          <div className="mt-3 flex flex-col gap-3">
            {draft.own.map((value, i) => (
              <TextField
                // biome-ignore lint/suspicious/noArrayIndexKey: a zone is its place.
                key={i}
                label={t.own(i + 1)}
                inputMode="numeric"
                value={value}
                onChange={(next) =>
                  set(
                    "own",
                    draft.own.map((v, j) => (j === i ? next : v)),
                  )
                }
                problem={shownProblems.own[i]}
              />
            ))}
          </div>
          {shownProblems.order ? <FieldProblem>{shownProblems.order}</FieldProblem> : null}
        </Card>
      ) : null}

      <Card>
        <h2 className="text-body font-bold">{t.table}</h2>
        {zones.ok ? (
          <table className="mt-2 w-full text-left text-subhead tabular-nums" aria-live="polite">
            <caption className="sr-only">{t.tableCaption}</caption>
            <thead className="text-footnote text-ink-secondary">
              <tr>
                <th scope="col" className="py-1 font-normal">
                  {t.tableColumns.zone}
                </th>
                <th scope="col" className="py-1 font-normal">
                  {t.tableColumns.from}
                </th>
                <th scope="col" className="py-1 font-normal">
                  {t.tableColumns.to}
                </th>
              </tr>
            </thead>
            <tbody>
              {zoneRanges(zones.bounds, zones.max?.beats ?? null).map((range) => (
                <tr key={range.zone} className="border-t border-rule">
                  <th scope="row" className="py-2 font-normal">
                    {strings.activities.activity.zone(range.zone)}
                  </th>
                  <td className="py-2">{range.from}</td>
                  <td className="py-2">{range.to ?? t.tableTop}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="mt-2 text-subhead text-ink-secondary">{t.notSetUp}</p>
        )}
      </Card>

      <Button
        full
        disabled={offline}
        busy={status === "saving" ? t.saving : false}
        onClick={() => {
          setTried(true);
          if (problems.max || problems.resting || problems.order || problems.own.some(Boolean))
            return;
          onSave(saved);
        }}
      >
        {t.save}
      </Button>
    </div>
  );
}
