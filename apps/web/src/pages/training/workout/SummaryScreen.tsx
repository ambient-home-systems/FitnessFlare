import { strings } from "../../../strings";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { FIELD } from "../../../ui/Field";
import { lengthText, volumeText } from "./format";
import type { FinishSummary, TrainingUnits } from "./types";
import { Fact, RecordMark } from "./WorkoutParts";

const t = strings.workout.summary;

/**
 * After "Finish" (§43.7): the length, the done sets, the volume, each record
 * made by exercise, and a note. Its numbers are worked out on the phone and
 * equal the server's. Nothing celebrates (§38.4). "Update the routine" is
 * offered when the workout differs from its routine, and needs a connection.
 */
export function SummaryScreen({
  summary,
  routineName,
  units,
  offline,
  note = "",
  updating = false,
  updated = null,
  onNote = () => undefined,
  onUpdateRoutine,
  onDone,
}: {
  summary: FinishSummary;
  routineName: string | null;
  units: TrainingUnits;
  offline: boolean;
  /** The workout's note, as typed. */
  note?: string;
  /** The routine is being updated. */
  updating?: boolean;
  /** How "Update the routine" went, once pressed. */
  updated?: "done" | "failed" | null;
  onNote?: (note: string) => void;
  onUpdateRoutine: () => void;
  onDone: () => void;
}) {
  return (
    <>
      <Card flush>
        <dl className="[&>div+div]:border-t [&>div+div]:border-rule [&>div]:mr-4 [&>div]:ml-4">
          <Fact label={t.length} value={lengthText(summary.durationS)} />
          <Fact label={t.sets} value={String(summary.setsDone)} />
          <Fact label={t.volume} value={volumeText(summary.volumeKg, units.weight)} />
        </dl>
        {summary.uncounted ? (
          <p className="px-4 pb-3 text-footnote text-ink-secondary">{t.uncounted}</p>
        ) : null}
      </Card>

      {summary.records.length > 0 ? (
        <Card>
          <h2 className="text-body font-bold">{t.records}</h2>
          <ul className="mt-2 flex flex-col gap-2">
            {summary.records.map((record) => (
              <li key={`${record.exercise}-${record.kind}`}>
                <p className="text-subhead font-semibold">{record.exercise}</p>
                <RecordMark kind={record.kind} />
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <Card>
        <label className="block">
          <span className="mb-1 block text-subhead font-semibold">{t.note}</span>
          <textarea
            rows={3}
            value={note}
            onChange={(event) => onNote(event.currentTarget.value)}
            className={`${FIELD} py-2`}
          />
        </label>
      </Card>

      {updated === "done" && routineName ? (
        <Card>
          <p className="text-subhead">{t.update.updated(routineName)}</p>
        </Card>
      ) : summary.routineChange && routineName ? (
        <Card>
          <h2 className="text-body font-bold">{t.update.title(routineName)}</h2>
          <p className="mt-1 text-subhead text-ink-secondary">
            {t.update.change(summary.routineChange)}
          </p>
          <Button
            variant="secondary"
            full
            className="mt-3"
            disabled={offline}
            busy={updating ? t.update.updating : false}
            onClick={onUpdateRoutine}
          >
            {t.update.action}
          </Button>
          {offline ? (
            <p className="mt-2 text-footnote text-ink-secondary">{t.update.offline}</p>
          ) : null}
          {updated === "failed" ? (
            <p className="mt-2 text-footnote text-ink-secondary">{t.update.failed}</p>
          ) : null}
        </Card>
      ) : null}

      <Button full onClick={onDone}>
        {t.done}
      </Button>
    </>
  );
}
