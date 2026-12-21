import {
  EQUIPMENT,
  EXERCISE_CATEGORIES,
  MUSCLES,
  type Muscle,
  SET_RECORDS,
} from "@fitnessflare/schema";
import { type FormEvent, useEffect, useId, useState } from "react";
import { strings } from "../../../strings";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { FIELD, TextField } from "../../../ui/Field";
import { Notice } from "../../../ui/Notice";
import { Select } from "../../../ui/Select";
import { Switch } from "../../../ui/Switch";
import { DiscardSheet } from "../../foods/FoodEditorScreen";
import { folded } from "../format";
import type { EditorStatus, ExerciseDraft } from "../types";

const t = strings.training;
const e = t.editor;

/** Muscles to pick from, as buttons that stay pressed (§41.4). */
function MusclePicker({
  label,
  chosen,
  onChange,
}: {
  label: string;
  chosen: Muscle[];
  onChange: (muscles: Muscle[]) => void;
}) {
  const id = useId();
  return (
    <fieldset aria-describedby={`${id}-hint`}>
      <legend className="mb-1 text-subhead font-semibold">{label}</legend>
      <p id={`${id}-hint`} className="mb-2 text-footnote text-ink-secondary">
        {e.musclesHint}
      </p>
      <ul className="flex flex-wrap gap-2">
        {MUSCLES.map((muscle) => {
          const on = chosen.includes(muscle);
          return (
            <li key={muscle}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() =>
                  onChange(on ? chosen.filter((m) => m !== muscle) : [...chosen, muscle])
                }
                className={`transition-ff inline-flex min-h-touch items-center rounded-pill border px-3 text-subhead ${
                  on
                    ? "border-accent bg-accent font-semibold text-on-accent"
                    : "border-rule-strong bg-surface text-ink hover:bg-surface-sunk"
                }`}
              >
                {t.musclesTitle[muscle]}
              </button>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}

/**
 * A member's own exercise, new or changed (feature spec §41.4): a name, what
 * a set records, equipment, category, the muscles it works, instructions as
 * plain text, and Private. A name the library already has is allowed, and
 * said first. No picture can be added in Phase 3.
 */
export function ExerciseEditorScreen({
  initial,
  takenNames,
  isNew,
  status,
  atCap = false,
  offline,
  confirmDiscard = false,
  onChange,
  onSave,
  onKeepEditing,
  onDiscard,
}: {
  initial: ExerciseDraft;
  /** The library's names, to say when one is typed again. */
  takenNames: string[];
  isNew: boolean;
  status: EditorStatus;
  /** At 500 exercises of the member's own, a new one cannot be saved. */
  atCap?: boolean;
  offline: boolean;
  confirmDiscard?: boolean;
  onChange?: (draft: ExerciseDraft) => void;
  onSave: (draft: ExerciseDraft) => void;
  onKeepEditing: () => void;
  onDiscard: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [tried, setTried] = useState(false);
  useEffect(() => onChange?.(draft), [draft, onChange]);
  const set = <K extends keyof ExerciseDraft>(key: K, value: ExerciseDraft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  const name = draft.name.trim();
  const taken =
    name !== "" &&
    folded(name) !== folded(initial.name.trim()) &&
    takenNames.some((n) => folded(n) === folded(name));
  const blocked = (isNew && atCap) || offline;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (name === "" || blocked) return;
    onSave(draft);
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      {status === "conflict" ? <Notice problem>{e.conflict}</Notice> : null}
      {status === "failed" ? <Notice problem>{e.failed}</Notice> : null}
      {isNew && atCap ? <Notice problem>{e.atCap((500).toLocaleString("en-US"))}</Notice> : null}
      {!isNew && !draft.private ? <Notice>{e.householdEdit}</Notice> : null}

      <Card>
        <div className="flex flex-col gap-4">
          <TextField
            label={e.name}
            value={draft.name}
            onChange={(value) => set("name", value)}
            maxLength={200}
            autoComplete="off"
            problem={tried && name === "" ? e.nameMissing : undefined}
            hint={taken ? e.nameTaken : undefined}
          />
          <Select
            label={e.records}
            value={draft.records}
            onChange={(value) => set("records", value as ExerciseDraft["records"])}
            options={SET_RECORDS.map((r) => ({ value: r, label: t.records[r] }))}
          />
          <Select
            label={e.equipment}
            value={draft.equipment}
            onChange={(value) => set("equipment", value as ExerciseDraft["equipment"])}
            options={EQUIPMENT.map((q) => ({ value: q, label: t.equipment[q] }))}
          />
          <Select
            label={e.category}
            value={draft.category}
            onChange={(value) => set("category", value as ExerciseDraft["category"])}
            options={EXERCISE_CATEGORIES.map((c) => ({ value: c, label: t.categories[c] }))}
          />
        </div>
      </Card>

      <Card>
        <div className="flex flex-col gap-5">
          <MusclePicker
            label={e.primary}
            chosen={draft.primaryMuscles}
            onChange={(muscles) => set("primaryMuscles", muscles)}
          />
          <MusclePicker
            label={e.secondary}
            chosen={draft.secondaryMuscles}
            onChange={(muscles) => set("secondaryMuscles", muscles)}
          />
        </div>
      </Card>

      <Card>
        <label htmlFor="exercise-instructions" className="mb-1 block text-subhead font-semibold">
          {e.instructions}
        </label>
        <textarea
          id="exercise-instructions"
          value={draft.instructions}
          onChange={(event) => set("instructions", event.target.value)}
          rows={5}
          maxLength={5000}
          aria-describedby="exercise-instructions-hint"
          className={`${FIELD} py-2`}
        />
        <p id="exercise-instructions-hint" className="mt-1 text-footnote text-ink-secondary">
          {e.instructionsHint}
        </p>
      </Card>

      <Card>
        <Switch
          label={e.private}
          checked={draft.private}
          onChange={(value) => set("private", value)}
          hint={draft.private ? e.privateOn : e.privateOff}
        />
      </Card>

      {offline ? <p className="px-1 text-footnote text-ink-secondary">{e.offline}</p> : null}
      <Button type="submit" full disabled={blocked} busy={status === "saving" && e.saving}>
        {e.save}
      </Button>

      {confirmDiscard ? <DiscardSheet onKeep={onKeepEditing} onDiscard={onDiscard} /> : null}
    </form>
  );
}
