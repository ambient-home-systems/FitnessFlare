import type { LocalDate, LocalTime } from "@fitnessflare/schema";
import { ChevronRight, History, Plus, Trash2 } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { strings } from "../../strings";
import { AppLink, type Target } from "../../ui/AppLink";
import { Button } from "../../ui/Button";
import { FIELD, FieldProblem, TextField } from "../../ui/Field";
import { Sheet } from "../../ui/Sheet";
import { celsiusTo, glucoseTo, vitalSymbol, vitalValue } from "./format";
import { diastolicInRange, typedNumber, vitalInRange, vitalStored } from "./ranges";
import type { CheckInUnits, Vital, VitalReading } from "./types";
import { FutureDay, SheetProblems, type SheetStatus } from "./WeightSheet";

const t = strings.checkIn.vital;
const c = strings.checkIn;

/**
 * A day's vitals (feature spec §23): each vital the member has turned on,
 * with "Add reading" and the day's readings with their times. Shown as
 * typed: no colour, range or word about a number.
 */
export function VitalsSheet({
  date,
  today,
  units,
  on,
  readings,
  offline,
  history,
  onAdd,
  onOpen,
  onClose,
}: {
  date: LocalDate;
  today: LocalDate;
  units: CheckInUnits;
  on: Vital[];
  readings: VitalReading[];
  offline: boolean;
  history: (vital: Vital) => Target;
  onAdd: (vital: Vital) => void;
  onOpen: (reading: VitalReading) => void;
  onClose: () => void;
}) {
  if (date > today) return <FutureDay title={t.title} onClose={onClose} />;
  return (
    <Sheet open onClose={onClose} title={t.title}>
      <div className="flex flex-col gap-2 px-4">
        <p className="text-subhead text-ink-secondary">
          {c.sheet.forDay(strings.today.longDay(date))}
        </p>
        <p className="text-footnote text-ink-secondary">{t.record}</p>
        <ul className="flex flex-col divide-y divide-rule">
          {on.map((vital) => {
            const name = c.vitals[vital];
            const mine = readings
              .filter((reading) => reading.vital === vital)
              .sort((a, b) => a.time.localeCompare(b.time));
            return (
              <li key={vital} className="py-3">
                <h3 className="text-body font-semibold">{name}</h3>
                {mine.length === 0 ? (
                  <p className="text-footnote text-ink-secondary">{t.none}</p>
                ) : (
                  <ul className="divide-y divide-rule">
                    {mine.map((reading) => (
                      <li key={reading.id}>
                        <button
                          type="button"
                          onClick={() => onOpen(reading)}
                          className="transition-ff flex min-h-touch w-full items-center gap-3 text-left hover:bg-surface-sunk"
                        >
                          {/* Named by what it shows, with the vital first for a screen reader. */}
                          <span className="sr-only">{name}</span>
                          <span className="flex-1">{vitalValue(reading, units)}</span>
                          <span className="text-subhead text-ink-secondary">{reading.time}</span>
                          <ChevronRight
                            aria-hidden="true"
                            size={18}
                            className="flex-none text-ink-secondary"
                          />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="flex flex-wrap gap-x-2">
                  <Button
                    variant="plain"
                    className="-ml-4"
                    icon={<Plus aria-hidden="true" size={20} />}
                    aria-label={t.addReadingOf(name)}
                    disabled={offline}
                    onClick={() => onAdd(vital)}
                  >
                    {t.addReading}
                  </Button>
                  <AppLink
                    link={history(vital)}
                    aria-label={c.sheet.historyOf(name)}
                    className="transition-ff inline-flex min-h-touch items-center gap-2 text-subhead font-semibold no-underline"
                  >
                    <History aria-hidden="true" size={18} />
                    <span>{c.sheet.history}</span>
                  </AppLink>
                </div>
              </li>
            );
          })}
        </ul>
        {offline ? (
          <p className="text-footnote text-ink-secondary">{c.sheet.needsConnection}</p>
        ) : null}
      </div>
    </Sheet>
  );
}

/** A stored vital as its field starts, in the member's unit. */
function inputOf(vital: Vital, value: number, units: CheckInUnits): string {
  if (vital === "bodyTemperature") return celsiusTo(value, units.temperature).toFixed(1);
  if (vital === "bloodGlucose" && units.glucose === "mmoll") {
    return glucoseTo(value, units.glucose).toFixed(1);
  }
  return String(value);
}

/**
 * One vital reading, new or opened (§23): the value, blood pressure as two
 * fields read as one, a time and a note. On a day that is not today the time
 * is asked for; on today it starts at now.
 */
export function VitalReadingSheet({
  vital,
  date,
  today,
  now,
  units,
  reading,
  draft,
  tried: triedAtFirst = false,
  status,
  offline,
  onSave,
  onDelete,
  onClose,
}: {
  vital: Vital;
  date: LocalDate;
  today: LocalDate;
  /** The phone's time now, for a reading on today. */
  now: LocalTime;
  units: CheckInUnits;
  /** The reading opened, to change or delete. */
  reading?: VitalReading;
  /** What the fields start at when something is already typed. */
  draft?: { value?: string; second?: string; time?: string };
  tried?: boolean;
  status: SheetStatus;
  offline: boolean;
  onSave: (reading: {
    value: number;
    second?: number;
    time: LocalTime;
    note: string | null;
  }) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const name = c.vitals[vital];
  const [value, setValue] = useState(
    draft?.value ?? (reading ? inputOf(vital, reading.value, units) : ""),
  );
  const [second, setSecond] = useState(
    draft?.second ?? (reading?.second !== undefined ? String(reading.second) : ""),
  );
  const [time, setTime] = useState(draft?.time ?? reading?.time ?? (date === today ? now : ""));
  const [note, setNote] = useState(reading?.note ?? "");
  const [tried, setTried] = useState(triedAtFirst);
  const timeId = useId();

  const first = typedNumber(value);
  const low = typedNumber(second);
  const pressure = vital === "bloodPressure";
  const missingOne = pressure && (first === null) !== (low === null);
  const firstBad =
    first === null
      ? !pressure || low === null
      : Number.isNaN(first) || !vitalInRange(vital, vitalStored(vital, first, units));
  const secondBad =
    pressure &&
    (low === null
      ? first === null
      : Number.isNaN(low) ||
        !diastolicInRange(low) ||
        (first !== null && !Number.isNaN(first) && first <= low));
  const timeBad = time === "" || (date === today && time > now);
  const bad = missingOne || firstBad || secondBad || timeBad;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (bad || first === null) return;
    onSave({
      value: vitalStored(vital, first, units),
      second: pressure && low !== null ? low : undefined,
      time,
      note: note.trim() === "" ? null : note.trim(),
    });
  };

  return (
    <Sheet open onClose={onClose} title={t.readingTitle(name)}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4 px-4">
        <p className="text-subhead text-ink-secondary">
          {c.sheet.forDay(strings.today.longDay(date))}
        </p>
        {pressure ? (
          <fieldset>
            <legend className="mb-1 text-subhead font-semibold">
              {t.value(name, vitalSymbol(vital, units))}
            </legend>
            <div className="grid grid-cols-2 gap-3">
              <TextField label={t.systolic} inputMode="numeric" value={value} onChange={setValue} />
              <TextField
                label={t.diastolic}
                inputMode="numeric"
                value={second}
                onChange={setSecond}
              />
            </div>
            {tried && missingOne ? (
              <FieldProblem>{t.bothNeeded}</FieldProblem>
            ) : tried && (firstBad || secondBad) ? (
              <FieldProblem>{c.sheet.checkNumber}</FieldProblem>
            ) : null}
          </fieldset>
        ) : (
          <TextField
            label={t.value(name, vitalSymbol(vital, units))}
            inputMode="decimal"
            value={value}
            onChange={setValue}
            problem={tried && firstBad ? c.sheet.checkNumber : undefined}
          />
        )}
        <div>
          <label htmlFor={timeId} className="mb-1 block text-subhead font-semibold">
            {t.time}
          </label>
          <input
            id={timeId}
            type="time"
            value={time}
            onChange={(event) => setTime(event.target.value)}
            aria-invalid={tried && timeBad ? true : undefined}
            className={FIELD}
          />
          {date !== today && time === "" ? (
            tried ? (
              <FieldProblem>{t.timeNeeded}</FieldProblem>
            ) : (
              <p className="mt-1 text-footnote text-ink-secondary">{t.timeNeeded}</p>
            )
          ) : null}
        </div>
        <TextField label={t.note} value={note} onChange={setNote} maxLength={2000} />
        <SheetProblems status={status} offline={offline} />
        <Button
          type="submit"
          full
          busy={status === "saving" ? c.sheet.saving : false}
          disabled={offline}
        >
          {c.sheet.save}
        </Button>
        {reading ? (
          <Button
            variant="plain"
            className="self-start text-danger"
            icon={<Trash2 aria-hidden="true" size={20} />}
            disabled={offline}
            onClick={onDelete}
          >
            {c.sheet.delete}
          </Button>
        ) : null}
      </form>
    </Sheet>
  );
}
