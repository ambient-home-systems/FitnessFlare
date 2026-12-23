import {
  climbIn,
  type EnergySource,
  LIMITS,
  type LocalDate,
  METRES_PER_FOOT,
  metresFrom,
  SPORTS,
  type Sport,
  wearsShoes,
} from "@fitnessflare/schema";
import { type FormEvent, useEffect, useId, useState } from "react";
import { strings } from "../../../strings";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { FIELD, FieldProblem, TextField } from "../../../ui/Field";
import { Notice } from "../../../ui/Notice";
import { Select } from "../../../ui/Select";
import { DiscardSheet } from "../../foods/FoodEditorScreen";
import type { EditorStatus } from "../types";
import { defaultName, energyText, paceText } from "./format";
import type { ActivityDraft, ActivityUnits, ShoeChoice } from "./types";

const t = strings.activities.editor;

const number = (text: string): number | null => {
  const trimmed = text.trim().replace(",", ".");
  if (trimmed === "") return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : Number.NaN;
};

/** The seconds the three time boxes come to, or null when all are empty. */
export function draftSeconds(draft: ActivityDraft): number | null {
  const parts = [draft.hours, draft.minutes, draft.seconds].map(number);
  if (parts.every((p) => p === null)) return null;
  if (parts.some((p) => p !== null && (Number.isNaN(p) || p < 0))) return Number.NaN;
  const [h, m, s] = parts.map((p) => p ?? 0) as [number, number, number];
  return h * 3600 + m * 60 + s;
}

/** What is wrong with a typed activity, field by field (§60.7, §65). */
export function draftProblems(
  draft: ActivityDraft,
  kind: "typed" | "file",
  today: LocalDate,
  units: ActivityUnits,
) {
  const problems: Partial<
    Record<"sport" | "time" | "distance" | "avgHr" | "climb" | "energy" | "date", string>
  > = {};
  if (draft.sport === null) problems.sport = t.sportMissing;
  if (draft.date > today) problems.date = t.ahead;
  const energy = number(draft.energy);
  if (energy !== null && (Number.isNaN(energy) || energy < 0 || energy > 20_000)) {
    problems.energy = t.numberRange;
  }
  if (kind === "file") return problems;
  const seconds = draftSeconds(draft);
  if (seconds === null || seconds === 0) problems.time = t.timeMissing;
  else if (Number.isNaN(seconds) || seconds < 1 || seconds > 48 * 3600) problems.time = t.timeRange;
  const distance = number(draft.distance);
  if (distance !== null) {
    const metres = Number.isNaN(distance) ? Number.NaN : metresFrom(distance, units.distance);
    if (Number.isNaN(metres) || metres <= 0 || metres > 1_000_000)
      problems.distance = t.distanceRange;
  }
  const hr = number(draft.avgHr);
  if (hr !== null && (Number.isNaN(hr) || hr < LIMITS.heartRate.min || hr > LIMITS.heartRate.max)) {
    problems.avgHr = t.numberRange;
  }
  const climb = number(draft.climb);
  if (climb !== null) {
    const metres = units.distance === "mi" ? climb * METRES_PER_FOOT : climb;
    if (Number.isNaN(metres) || metres < 0 || metres > 20_000) problems.climb = t.numberRange;
  }
  return problems;
}

function TimeBox({
  label,
  value,
  onChange,
  invalid,
  describedBy,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  invalid: boolean;
  describedBy?: string;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-footnote text-ink-secondary">
        {label}
      </label>
      <input
        id={id}
        inputMode="numeric"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={describedBy}
        className={FIELD}
      />
    </div>
  );
}

/**
 * A typed activity, new or changed (feature spec §65), and "Edit" on one
 * from a file (§64), where only its name, sport, day and start, shoes, note
 * and energy change: what the file said is not edited. Saved with a
 * connection. The pace or speed shows under the distance as it is typed.
 */
export function ActivityEditorScreen({
  initial,
  kind,
  isNew,
  today,
  units,
  shoes,
  energyNow,
  status,
  showProblems = false,
  offline,
  confirmDiscard = false,
  onSave,
  onEnergyBack,
  onKeepEditing,
  onDiscard,
  onChange,
}: {
  initial: ActivityDraft;
  kind: "typed" | "file";
  isNew: boolean;
  today: LocalDate;
  units: ActivityUnits;
  /** Pairs in use, for a run, a walk or a hike. */
  shoes: ShoeChoice[];
  /** The energy as it stands, with which it is; null for "other", which has no estimate. */
  energyNow: { kcal: number; source: EnergySource } | null;
  status: EditorStatus;
  /** Show every problem as if Save had been pressed, for the mock harness. */
  showProblems?: boolean;
  offline: boolean;
  confirmDiscard?: boolean;
  onSave: (draft: ActivityDraft) => void;
  /** "Back to the estimate" or "Back to your device's figure". */
  onEnergyBack: () => void;
  onKeepEditing: () => void;
  onDiscard: () => void;
  onChange?: (draft: ActivityDraft) => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [tried, setTried] = useState(showProblems);
  useEffect(() => onChange?.(draft), [draft, onChange]);
  const set = <K extends keyof ActivityDraft>(key: K, value: ActivityDraft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));
  const problems = draftProblems(draft, kind, today, units);
  const shown = tried ? problems : { date: problems.date };
  const seconds = draftSeconds(draft);
  const distance = number(draft.distance);
  const pace =
    draft.sport && seconds && distance && !Number.isNaN(seconds) && !Number.isNaN(distance)
      ? paceText(draft.sport, metresFrom(distance, units.distance), seconds, units.distance)
      : null;
  const startHour = Number(draft.startTime.slice(0, 2)) || 0;
  const nameHint = draft.sport ? t.nameHint(defaultName(draft.sport, startHour)) : undefined;
  const timeProblemId = useId();
  const climbUnit = climbIn(0, units.distance).unit;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (Object.keys(problems).length > 0 || offline) return;
    onSave(draft);
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      {offline ? <Notice>{t.needsConnection}</Notice> : null}
      {status === "conflict" ? <Notice problem>{t.conflict}</Notice> : null}
      {status === "failed" ? <Notice problem>{t.failed}</Notice> : null}
      {kind === "file" ? <Notice>{t.fromFile}</Notice> : null}
      <Card>
        <div className="flex flex-col gap-4">
          <div>
            <Select
              label={t.sport}
              value={draft.sport ?? ""}
              onChange={(value) => set("sport", value === "" ? null : (value as Sport))}
              aria-invalid={shown.sport ? true : undefined}
              options={[
                ...(draft.sport === null ? [{ value: "", label: t.sportPick }] : []),
                ...SPORTS.map((sport) => ({
                  value: sport,
                  label: strings.activities.sports[sport],
                })),
              ]}
            />
            {shown.sport ? <FieldProblem>{shown.sport}</FieldProblem> : null}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <TextField
              label={t.day}
              type="date"
              value={draft.date}
              max={today}
              problem={shown.date}
              onChange={(value) => set("date", value as LocalDate)}
            />
            <TextField
              label={t.start}
              type="time"
              value={draft.startTime}
              onChange={(value) => set("startTime", value)}
            />
          </div>
          {kind === "typed" && isNew ? (
            <p className="-mt-2 text-footnote text-ink-secondary">{t.startHint}</p>
          ) : null}
          {kind === "typed" ? (
            <>
              <fieldset>
                <legend className="mb-1 text-subhead font-semibold">{t.time}</legend>
                <div className="grid grid-cols-3 gap-3">
                  <TimeBox
                    label={t.hours}
                    value={draft.hours}
                    onChange={(value) => set("hours", value)}
                    invalid={Boolean(shown.time)}
                    describedBy={shown.time ? timeProblemId : undefined}
                  />
                  <TimeBox
                    label={t.minutes}
                    value={draft.minutes}
                    onChange={(value) => set("minutes", value)}
                    invalid={Boolean(shown.time)}
                    describedBy={shown.time ? timeProblemId : undefined}
                  />
                  <TimeBox
                    label={t.seconds}
                    value={draft.seconds}
                    onChange={(value) => set("seconds", value)}
                    invalid={Boolean(shown.time)}
                    describedBy={shown.time ? timeProblemId : undefined}
                  />
                </div>
                {shown.time ? <FieldProblem id={timeProblemId}>{shown.time}</FieldProblem> : null}
              </fieldset>
              <div>
                <TextField
                  label={t.distance(units.distance)}
                  inputMode="decimal"
                  value={draft.distance}
                  onChange={(value) => set("distance", value)}
                  hint={pace ? undefined : t.distanceHint}
                  problem={shown.distance}
                />
                {pace && !shown.distance ? (
                  <p className="mt-1 text-footnote text-ink-secondary" aria-live="polite">
                    {t.paceLine(pace)}
                  </p>
                ) : null}
              </div>
            </>
          ) : null}
          <TextField
            label={t.name}
            value={draft.name}
            onChange={(value) => set("name", value)}
            maxLength={200}
            autoComplete="off"
            hint={draft.name.trim() === "" ? nameHint : undefined}
          />
          {kind === "typed" ? (
            <div className="grid grid-cols-2 gap-3">
              <TextField
                label={t.avgHr}
                inputMode="numeric"
                value={draft.avgHr}
                onChange={(value) => set("avgHr", value)}
                problem={shown.avgHr}
              />
              <TextField
                label={t.climb(climbUnit)}
                inputMode="numeric"
                value={draft.climb}
                onChange={(value) => set("climb", value)}
                problem={shown.climb}
              />
            </div>
          ) : null}
          <div>
            <TextField
              label={t.energy(strings.units[units.energy])}
              inputMode="numeric"
              value={draft.energy}
              onChange={(value) => set("energy", value)}
              hint={
                energyNow && draft.energy.trim() === ""
                  ? t.energyNow(
                      energyText(energyNow.kcal, units.energy),
                      strings.activities.activity.energySource[energyNow.source],
                    )
                  : t.energyHint
              }
              problem={shown.energy}
            />
            {energyNow?.source === "typed" ? (
              <Button variant="plain" className="px-0" onClick={onEnergyBack}>
                {kind === "file" ? t.energyBackDevice : t.energyBackEstimate}
              </Button>
            ) : null}
          </div>
          {draft.sport && wearsShoes(draft.sport) && shoes.length > 0 ? (
            <Select
              label={t.shoes}
              value={draft.shoesId ?? ""}
              onChange={(value) => set("shoesId", value === "" ? null : value)}
              options={[
                { value: "", label: strings.activities.review.noShoes },
                ...shoes.map((pair) => ({
                  value: pair.id,
                  label: pair.past ? `${pair.name} · ${pair.past}` : pair.name,
                })),
              ]}
            />
          ) : null}
          <NoteBox value={draft.note} onChange={(value) => set("note", value)} />
        </div>
      </Card>
      <Button type="submit" full disabled={offline} busy={status === "saving" ? t.saving : false}>
        {t.save}
      </Button>
      {confirmDiscard ? <DiscardSheet onKeep={onKeepEditing} onDiscard={onDiscard} /> : null}
    </form>
  );
}

function NoteBox({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-subhead font-semibold">
        {t.note}
      </label>
      <textarea
        id={id}
        value={value}
        rows={3}
        maxLength={2000}
        onChange={(event) => onChange(event.target.value)}
        className={`${FIELD} py-2`}
      />
    </div>
  );
}
