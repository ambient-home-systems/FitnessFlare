import { type LocalDate, WEEKDAYS } from "@fitnessflare/schema";
import { type FormEvent, useState } from "react";
import { strings } from "../../strings";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { FIELD } from "../../ui/Field";
import { Notice } from "../../ui/Notice";
import { Select } from "../../ui/Select";
import { Switch } from "../../ui/Switch";
import type { EditorStatus } from "../foods/FoodEditorScreen";
import type { Preset, WeeklyPlan } from "./types";

const t = strings.goals.plan;
const USUAL = "usual";

/**
 * The weekly plan (feature spec §10.4): on or off, a start date, and the
 * seven days, Monday first, each a preset or the usual goal.
 */
export function WeeklyPlanScreen({
  plan,
  presets,
  status,
  offline,
  onSave,
}: {
  plan: WeeklyPlan;
  presets: Preset[];
  status: EditorStatus;
  offline: boolean;
  onSave: (plan: WeeklyPlan) => void;
}) {
  const [draft, setDraft] = useState(plan);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSave(draft);
  };
  const options = [
    { value: USUAL, label: t.usual },
    ...presets.map((p) => ({ value: p.id, label: p.name })),
  ];
  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      {status === "failed" ? <Notice problem>{strings.goals.editor.failed}</Notice> : null}
      <Card>
        <Switch
          label={t.turnOn}
          checked={draft.on}
          onChange={(on) => setDraft((d) => ({ ...d, on }))}
          hint={draft.on ? t.turnOnHint : t.offKeepsPast}
        />
        {draft.on ? (
          <div className="mt-3">
            <label htmlFor="plan-start" className="mb-1 block text-subhead font-semibold">
              {t.start}
            </label>
            <input
              id="plan-start"
              type="date"
              value={draft.start}
              onChange={(event) => {
                if (event.target.value)
                  setDraft((d) => ({ ...d, start: event.target.value as LocalDate }));
              }}
              className={FIELD}
            />
          </div>
        ) : null}
      </Card>
      {draft.on ? (
        <Card>
          <div className="flex flex-col gap-3">
            {WEEKDAYS.map((day) => (
              <Select
                key={day}
                label={strings.goals.weekdays[day]}
                value={draft.days[day] ?? USUAL}
                onChange={(value) =>
                  setDraft((d) => ({
                    ...d,
                    days: { ...d.days, [day]: value === USUAL ? null : value },
                  }))
                }
                options={options}
              />
            ))}
          </div>
        </Card>
      ) : null}
      {offline ? (
        <p className="px-1 text-footnote text-ink-secondary">{strings.goals.needsConnection}</p>
      ) : null}
      <Button type="submit" full busy={status === "saving" ? t.saving : false} disabled={offline}>
        {t.save}
      </Button>
    </form>
  );
}
