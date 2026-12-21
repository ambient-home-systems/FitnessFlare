import {
  LIMITS,
  type ProgressionRule,
  SET_FIELDS,
  SET_KINDS,
  type SetKind,
  type SetRecords,
} from "@fitnessflare/schema";
import { ArrowDown, ArrowUp, CircleSlash, Plus, Replace, X } from "lucide-react";
import { type FormEvent, useState } from "react";
import { strings } from "../../../strings";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { TextField } from "../../../ui/Field";
import { Notice } from "../../../ui/Notice";
import { Select } from "../../../ui/Select";
import { DiscardSheet } from "../../foods/FoodEditorScreen";
import { clock, liftNumber } from "../format";
import type { EditorStatus, RoutineItemView, TrainingUnits } from "../types";
import { ruleLine } from "./RoutineScreens";

const t = strings.training;
const e = t.routineEditor;

/** A planned set as typed: numbers as text, in the member's units. */
export type SetDraft = {
  id: string;
  kind: SetKind;
  weight: string;
  reps: string;
  time: string;
  distance: string;
};

export type ItemDraft = Omit<RoutineItemView, "sets"> & { sets: SetDraft[] };

export type RoutineDraft = {
  name: string;
  note: string;
  items: ItemDraft[];
  /** The timer chosen, by the value the page gives it, or "" for none. */
  timer: string;
};

/** A routine's items as the editor starts them, in the member's units. */
export function itemDrafts(items: RoutineItemView[], units: TrainingUnits): ItemDraft[] {
  return items.map((item) => ({
    ...item,
    sets: item.sets.map((set) => ({
      id: set.id,
      kind: set.kind,
      weight:
        set.weightKg === null
          ? ""
          : `${set.weightKg < 0 ? "-" : ""}${liftNumber(Math.abs(set.weightKg), units.lift)}`,
      reps: set.reps === null ? "" : String(set.reps),
      time: set.durationS === null ? "" : clock(set.durationS),
      distance:
        set.distanceM === null
          ? ""
          : String(units.distance === "km" ? set.distanceM : Math.round(set.distanceM / 0.9144)),
    })),
  }));
}

const RULE_KINDS = ["none", "add_when_done", "reps_then_weight"] as const;
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** One planned set's row: its kind and the fields what the exercise records asks for. */
function SetRow({
  set,
  index,
  records,
  units,
  onChange,
  onRemove,
}: {
  set: SetDraft;
  index: number;
  records: SetRecords;
  units: TrainingUnits;
  onChange: (set: SetDraft) => void;
  onRemove: () => void;
}) {
  const fields: readonly string[] = SET_FIELDS[records];
  const lift = t.units[units.lift];
  const distanceUnit = units.distance === "km" ? "m" : "yd";
  return (
    <li className="flex flex-col gap-1 py-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-subhead font-semibold">{e.setNumber(index + 1)}</p>
        <button
          type="button"
          onClick={onRemove}
          aria-label={e.removeSet(index + 1)}
          className="grid min-h-touch min-w-touch place-items-center rounded-sm text-ink-secondary hover:bg-surface-sunk"
        >
          <X aria-hidden="true" size={20} />
        </button>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Select
          label={e.setKind}
          value={set.kind}
          onChange={(value) =>
            onChange({ ...set, kind: value as SetKind, weight: value === "work" ? set.weight : "" })
          }
          options={SET_KINDS.map((k) => ({ value: k, label: t.setKinds[k] }))}
        />
        {fields.includes("reps") ? (
          <TextField
            label={e.reps}
            inputMode="numeric"
            value={set.reps}
            onChange={(value) => onChange({ ...set, reps: value })}
          />
        ) : null}
        {fields.includes("distanceM") ? (
          <TextField
            label={e.distance(distanceUnit)}
            inputMode="decimal"
            value={set.distance}
            onChange={(value) => onChange({ ...set, distance: value })}
          />
        ) : null}
        {fields.includes("durationS") ? (
          <TextField
            label={e.time}
            inputMode="numeric"
            value={set.time}
            onChange={(value) => onChange({ ...set, time: value })}
            hint={e.timeHint}
          />
        ) : null}
        {fields.includes("weightKg") && set.kind === "work" ? (
          <TextField
            label={records === "weighted_reps" ? e.addedWeight(lift) : e.startingWeight(lift)}
            inputMode="decimal"
            value={set.weight}
            onChange={(value) => onChange({ ...set, weight: value })}
          />
        ) : null}
      </div>
    </li>
  );
}

/** One exercise of the routine being edited. */
function ItemEditor({
  item,
  index,
  count,
  items,
  units,
  onChange,
  onMove,
  onRemove,
  onReplace,
  newId,
}: {
  item: ItemDraft;
  index: number;
  count: number;
  items: ItemDraft[];
  units: TrainingUnits;
  onChange: (item: ItemDraft) => void;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
  onReplace: () => void;
  newId: () => string;
}) {
  const rule = item.rule;
  const ruleProblem = rule.kind === "reps_then_weight" && rule.minReps >= rule.maxReps;
  const letters = [...new Set(items.map((i) => i.superset).filter((l): l is string => l !== null))];
  const next = [...LETTERS].find((letter) => !letters.includes(letter)) ?? "Z";
  const NONE = "none";
  const supersetOptions = [
    { value: NONE, label: e.supersetNone },
    ...letters.map((letter) => ({
      value: letter,
      label: e.supersetWith(
        letter,
        t.listOf(
          items.filter((i) => i.superset === letter && i.id !== item.id).map((i) => i.name),
        ) || item.name,
      ),
    })),
    ...(item.superset === null ? [{ value: next, label: e.supersetNew(next) }] : []),
  ];
  const setRule = (kind: (typeof RULE_KINDS)[number]) => {
    const chosen: ProgressionRule =
      kind === "reps_then_weight" ? { kind, minReps: 8, maxReps: 12 } : { kind };
    onChange({ ...item, rule: chosen });
  };
  const button =
    "grid min-h-touch min-w-touch place-items-center rounded-sm text-accent hover:bg-surface-sunk disabled:opacity-40";
  return (
    <Card>
      <div className="flex items-start gap-1">
        <h3
          className={`min-w-0 flex-1 py-2 text-body font-bold ${item.retired ? "text-ink-secondary line-through" : ""}`}
        >
          {item.name}
        </h3>
        <button
          type="button"
          className={button}
          disabled={index === 0}
          onClick={() => onMove(-1)}
          aria-label={e.moveUp(item.name)}
        >
          <ArrowUp aria-hidden="true" size={20} />
        </button>
        <button
          type="button"
          className={button}
          disabled={index === count - 1}
          onClick={() => onMove(1)}
          aria-label={e.moveDown(item.name)}
        >
          <ArrowDown aria-hidden="true" size={20} />
        </button>
        <button
          type="button"
          className={`${button} text-ink-secondary`}
          onClick={onRemove}
          aria-label={e.remove(item.name)}
        >
          <X aria-hidden="true" size={20} />
        </button>
      </div>
      {item.retired ? (
        <div className="flex items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-footnote font-semibold text-warn">
            <CircleSlash aria-hidden="true" size={16} />
            {t.exercise.retired}
          </p>
          <Button
            variant="plain"
            icon={<Replace aria-hidden="true" size={18} />}
            onClick={onReplace}
          >
            {e.replace}
          </Button>
        </div>
      ) : null}

      <h4 className="mt-2 text-subhead font-semibold">{e.sets}</h4>
      <ul className="[&>li+li]:border-t [&>li+li]:border-rule">
        {item.sets.map((set, setIndex) => (
          <SetRow
            key={set.id}
            set={set}
            index={setIndex}
            records={item.records}
            units={units}
            onChange={(changed) =>
              onChange({ ...item, sets: item.sets.map((s) => (s.id === set.id ? changed : s)) })
            }
            onRemove={() => onChange({ ...item, sets: item.sets.filter((s) => s.id !== set.id) })}
          />
        ))}
      </ul>
      {SET_FIELDS[item.records].some((f) => f === "weightKg") ? (
        <p className="text-footnote text-ink-secondary">
          {item.records === "weighted_reps" ? e.addedHint : e.startingHint}
        </p>
      ) : null}
      {item.sets.length >= LIMITS.routineSets ? (
        <p className="py-2 text-footnote text-ink-secondary">{e.atSetCap}</p>
      ) : (
        <Button
          variant="plain"
          icon={<Plus aria-hidden="true" size={20} />}
          className="-ml-4"
          onClick={() => {
            const last = item.sets[item.sets.length - 1];
            onChange({
              ...item,
              sets: [
                ...item.sets,
                last
                  ? { ...last, id: newId() }
                  : { id: newId(), kind: "work", weight: "", reps: "", time: "", distance: "" },
              ],
            });
          }}
        >
          {e.addSet}
        </Button>
      )}

      <div className="mt-3 flex flex-col gap-3 border-t border-rule pt-3">
        <div>
          <Select
            label={e.rule}
            value={rule.kind}
            onChange={(value) => setRule(value as (typeof RULE_KINDS)[number])}
            options={RULE_KINDS.map((kind) => ({ value: kind, label: t.routine.rules[kind] }))}
          />
          <p className="mt-1 text-footnote text-ink-secondary">
            {ruleLine(rule, item.stepKg, units)}
          </p>
        </div>
        {rule.kind === "reps_then_weight" ? (
          <div className="grid grid-cols-2 gap-3">
            <TextField
              label={e.range.from}
              inputMode="numeric"
              value={String(rule.minReps)}
              onChange={(value) =>
                onChange({ ...item, rule: { ...rule, minReps: Number(value) || 0 } })
              }
              problem={ruleProblem ? e.range.problem : undefined}
            />
            <TextField
              label={e.range.to}
              inputMode="numeric"
              value={String(rule.maxReps)}
              onChange={(value) =>
                onChange({ ...item, rule: { ...rule, maxReps: Number(value) || 0 } })
              }
            />
          </div>
        ) : null}
        <Select
          label={e.superset}
          value={item.superset ?? NONE}
          onChange={(value) => onChange({ ...item, superset: value === NONE ? null : value })}
          options={supersetOptions}
        />
      </div>
    </Card>
  );
}

/**
 * The routine editor (feature spec §49): a name and a note, then the
 * exercises in order, each with its planned sets, its rule and its superset,
 * moved with buttons; and a timer. Making or changing a routine needs a
 * connection.
 */
export function RoutineEditorScreen({
  draft,
  units,
  timers,
  status,
  offline,
  confirmDiscard = false,
  newId,
  onDraft,
  onAddExercise,
  onReplace,
  onSave,
  onKeepEditing,
  onDiscard,
}: {
  /** The routine as typed so far: the page holds it, so the chooser can add to it. */
  draft: RoutineDraft;
  units: TrainingUnits;
  /** The timers that can be put on the routine, from the timers' own screens. */
  timers: { value: string; label: string }[];
  status: EditorStatus;
  offline: boolean;
  confirmDiscard?: boolean;
  newId: () => string;
  onDraft: (draft: RoutineDraft) => void;
  /** Opens the chooser. */
  onAddExercise: () => void;
  onReplace: (itemId: string) => void;
  onSave: (draft: RoutineDraft) => void;
  onKeepEditing: () => void;
  onDiscard: () => void;
}) {
  const [tried, setTried] = useState(false);
  const items = draft.items;
  const setDraft = (change: (d: RoutineDraft) => RoutineDraft) => onDraft(change(draft));
  const setItems = (next: ItemDraft[]) => setDraft((d) => ({ ...d, items: next }));
  const move = (index: number, by: -1 | 1) => {
    const next = [...items];
    const [moved] = next.splice(index, 1);
    if (moved) next.splice(index + by, 0, moved);
    setItems(next);
  };
  const name = draft.name.trim();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (name === "" || offline) return;
    onSave(draft);
  };
  const full = items.length >= LIMITS.routineExercises;

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      {status === "conflict" ? <Notice problem>{e.conflict}</Notice> : null}
      {status === "failed" ? <Notice problem>{e.failed}</Notice> : null}
      <Card>
        <div className="flex flex-col gap-4">
          <TextField
            label={e.name}
            value={draft.name}
            onChange={(value) => setDraft((d) => ({ ...d, name: value }))}
            maxLength={200}
            autoComplete="off"
            problem={tried && name === "" ? e.nameMissing : undefined}
          />
          <TextField
            label={e.note}
            value={draft.note}
            onChange={(value) => setDraft((d) => ({ ...d, note: value }))}
            maxLength={2000}
          />
        </div>
      </Card>

      <h2 className="px-1 pt-3 text-title3 font-bold">{e.exercises}</h2>
      {items.length === 0 ? (
        <Card>
          <p className="text-subhead text-ink-secondary">{e.noExercises}</p>
        </Card>
      ) : null}
      {items.map((item, index) => (
        <ItemEditor
          key={item.id}
          item={item}
          index={index}
          count={items.length}
          items={items}
          units={units}
          newId={newId}
          onChange={(changed) => setItems(items.map((i) => (i.id === item.id ? changed : i)))}
          onMove={(by) => move(index, by)}
          onRemove={() => setItems(items.filter((i) => i.id !== item.id))}
          onReplace={() => onReplace(item.id)}
        />
      ))}
      {full ? (
        <Notice>{e.atExerciseCap}</Notice>
      ) : (
        <Button
          variant="secondary"
          full
          icon={<Plus aria-hidden="true" size={20} />}
          onClick={onAddExercise}
        >
          {e.addExercise}
        </Button>
      )}

      <Card>
        <Select
          label={e.timer}
          value={draft.timer}
          onChange={(value) => setDraft((d) => ({ ...d, timer: value }))}
          options={[{ value: "", label: e.timerNone }, ...timers]}
        />
        <p className="mt-1 text-footnote text-ink-secondary">{e.timerHint}</p>
      </Card>

      {offline ? <p className="px-1 text-footnote text-ink-secondary">{e.offline}</p> : null}
      <Button type="submit" full disabled={offline} busy={status === "saving" && e.saving}>
        {e.save}
      </Button>
      {confirmDiscard ? <DiscardSheet onKeep={onKeepEditing} onDiscard={onDiscard} /> : null}
    </form>
  );
}
