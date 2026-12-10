import type { LocalDate } from "@fitnessflare/schema";
import { History, Trash2 } from "lucide-react";
import { type FormEvent, useState } from "react";
import { strings } from "../../strings";
import { AppLink, type Target } from "../../ui/AppLink";
import { Button } from "../../ui/Button";
import { Notice } from "../../ui/Notice";
import { Sheet } from "../../ui/Sheet";
import { WeightInput, weightRange } from "../goals/BodyFields";
import { RANGES, within } from "../goals/goals";
import type { WeightUnit } from "../today/types";
import type { WeightEntry } from "./types";

const t = strings.checkIn;

/** Where a Check-in sheet's save stands. */
export type SheetStatus = "ready" | "saving" | "failed" | "conflict";

/** The lines every Check-in sheet may carry at its foot: what went wrong, and offline. */
export function SheetProblems({ status, offline }: { status: SheetStatus; offline: boolean }) {
  return (
    <>
      {status === "failed" ? <Notice problem>{t.sheet.failed}</Notice> : null}
      {status === "conflict" ? <Notice problem>{t.sheet.conflict}</Notice> : null}
      {offline ? (
        <p className="text-footnote text-ink-secondary">{t.sheet.needsConnection}</p>
      ) : null}
    </>
  );
}

/** A sheet opened on a day after today: it says so and offers nothing to save (§18.2). */
export function FutureDay({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <Sheet open onClose={onClose} title={title}>
      <p className="px-4 text-subhead text-ink-secondary">{t.sheet.future}</p>
    </Sheet>
  );
}

/**
 * A day's weight (feature spec §21): one field in the member's weight unit,
 * or two for stones and pounds. Saving again replaces the day's weight. On
 * any day but today, one line says what changing it changes.
 */
export function WeightSheet({
  date,
  today,
  unit,
  entry,
  draftKg,
  tried: triedAtFirst = false,
  status,
  offline,
  history,
  onSave,
  onDelete,
  onClose,
}: {
  date: LocalDate;
  today: LocalDate;
  unit: WeightUnit;
  /** The day's weight, if there is one. */
  entry: WeightEntry | null;
  /** What the field starts at when something is already typed. */
  draftKg?: number;
  /** Whether Save was already pressed, so a problem shows. */
  tried?: boolean;
  status: SheetStatus;
  offline: boolean;
  history: Target;
  onSave: (kg: number) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const [kg, setKg] = useState<number | null>(draftKg ?? entry?.kg ?? null);
  const [tried, setTried] = useState(triedAtFirst);
  if (date > today) return <FutureDay title={t.weight.title} onClose={onClose} />;

  const bad = kg === null || !within(kg, RANGES.weightKg);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (!bad && kg !== null) onSave(kg);
  };
  return (
    <Sheet open onClose={onClose} title={t.weight.title}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4 px-4">
        <p className="text-subhead text-ink-secondary">
          {t.sheet.forDay(strings.today.longDay(date))}
        </p>
        <WeightInput
          key={`${entry?.version ?? 0}`}
          label={t.weight.field}
          unit={unit}
          kg={kg}
          problem={tried && bad ? t.weight.range(...weightRange(unit, RANGES.weightKg)) : undefined}
          onChange={setKg}
        />
        {date !== today ? <p className="text-footnote">{t.weight.earlier}</p> : null}
        <SheetProblems status={status} offline={offline} />
        <Button
          type="submit"
          full
          busy={status === "saving" ? t.sheet.saving : false}
          disabled={offline}
        >
          {t.sheet.save}
        </Button>
        <div className="flex flex-wrap justify-between gap-2">
          <AppLink
            link={history}
            className="transition-ff inline-flex min-h-touch items-center gap-2 font-semibold no-underline"
          >
            <History aria-hidden="true" size={20} />
            <span>{t.sheet.history}</span>
          </AppLink>
          {entry ? (
            <Button
              variant="plain"
              className="text-danger"
              icon={<Trash2 aria-hidden="true" size={20} />}
              disabled={offline}
              onClick={onDelete}
            >
              {t.sheet.delete}
            </Button>
          ) : null}
        </div>
      </form>
    </Sheet>
  );
}
