import type { LocalDate } from "@fitnessflare/schema";
import { Calculator, History, Plus } from "lucide-react";
import { type FormEvent, useState } from "react";
import { strings } from "../../strings";
import { AppLink, type Target } from "../../ui/AppLink";
import { Button } from "../../ui/Button";
import { TextField } from "../../ui/Field";
import { Sheet } from "../../ui/Sheet";
import {
  measurementInput,
  measurementKey,
  measurementName,
  measurementSymbol,
  measurementValue,
} from "./format";
import { measurementInRange, measurementStored, typedNumber } from "./ranges";
import type { CheckInUnits, EstimateMethod, MeasurementField, MeasurementKind } from "./types";
import { FutureDay, SheetProblems, type SheetStatus } from "./WeightSheet";

const t = strings.checkIn;

/** What Save sends: each changed field's new stored value, or null to remove the day's reading. */
export type MeasurementChange = {
  key: string;
  value: number | string | null;
  estimated?: EstimateMethod;
};

/** A new reading of a category taken several times a day: its key, and the number or text typed. */
export type AddedReading = { key: string; value: number | string };

/** What a field starts at: the day's value, in the member's unit. */
function startOf(field: MeasurementField, units: CheckInUnits): string {
  return field.today ? measurementInput(field.kind, field.today.value, units) : "";
}

/** What is wrong with what is typed in one field, if anything. */
function problemOf(kind: MeasurementKind, text: string, units: CheckInUnits): boolean {
  if (kind.kind === "custom" && kind.category.type === "text") return text.length > 200;
  const typed = typedNumber(text);
  if (typed === null) return false;
  return Number.isNaN(typed) || !measurementInRange(kind, measurementStored(kind, typed, units));
}

/**
 * A day's measurements (feature spec §22.2): one field for each kind the
 * member has turned on, with the last value under an empty one. Save writes
 * every field that changed, together or not at all; a field cleared removes
 * that day's reading. Body fat has "Estimate" beside it.
 */
export function MeasurementsSheet({
  date,
  today,
  units,
  fields,
  draft,
  estimate,
  tried: triedAtFirst = false,
  status,
  offline,
  history,
  onEstimate,
  onSave,
  onClose,
}: {
  date: LocalDate;
  today: LocalDate;
  units: CheckInUnits;
  fields: MeasurementField[];
  /** What some fields start at when something is already typed, by kind key. */
  draft?: Record<string, string>;
  /** A body fat estimate taken from the estimate sheet, to save with the rest. */
  estimate?: { value: number; method: EstimateMethod };
  tried?: boolean;
  status: SheetStatus;
  offline: boolean;
  history: (kind: MeasurementKind) => Target;
  onEstimate: () => void;
  /** The changed fields, and any reading added to a category taken several times a day. */
  onSave: (changes: MeasurementChange[], added: AddedReading[]) => void;
  onClose: () => void;
}) {
  const [values, setValues] = useState<Record<string, string>>(() => {
    const start: Record<string, string> = {};
    for (const field of fields) start[measurementKey(field.kind)] = startOf(field, units);
    if (estimate) start.bodyFat = String(estimate.value);
    return { ...start, ...draft };
  });
  const [adding, setAdding] = useState<Record<string, string>>({});
  const [tried, setTried] = useState(triedAtFirst);
  if (date > today) return <FutureDay title={t.measure.title} onClose={onClose} />;

  const daily = fields.filter((field) => field.several === undefined);
  const changed = daily.filter(
    (field) => (values[measurementKey(field.kind)] ?? "") !== startOf(field, units),
  );
  const removed = changed.filter((field) => (values[measurementKey(field.kind)] ?? "") === "");
  const bad = fields.filter((field) =>
    problemOf(field.kind, values[measurementKey(field.kind)] ?? "", units),
  );
  const severalBad = fields.filter(
    (field) =>
      field.several !== undefined &&
      problemOf(field.kind, adding[measurementKey(field.kind)] ?? "", units),
  );
  const added: AddedReading[] = fields.flatMap((field) => {
    const key = measurementKey(field.kind);
    const text = (adding[key] ?? "").trim();
    if (field.several === undefined || text === "") return [];
    const textual = field.kind.kind === "custom" && field.kind.category.type === "text";
    return [{ key, value: textual ? text : (typedNumber(text) ?? 0) }];
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (bad.length > 0 || severalBad.length > 0) return;
    onSave(
      changed.map((field) => {
        const key = measurementKey(field.kind);
        const text = values[key] ?? "";
        const textual = field.kind.kind === "custom" && field.kind.category.type === "text";
        const typed = typedNumber(text);
        return {
          key,
          value:
            text === "" ? null : textual ? text : measurementStored(field.kind, typed ?? 0, units),
          estimated: key === "bodyFat" && estimate ? estimate.method : undefined,
        };
      }),
      added,
    );
  };

  return (
    <Sheet open onClose={onClose} title={t.measure.title}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-2 px-4">
        <p className="text-subhead text-ink-secondary">
          {t.sheet.forDay(strings.today.longDay(date))}
        </p>
        <ul className="flex flex-col divide-y divide-rule">
          {fields.map((field) => {
            const key = measurementKey(field.kind);
            const name = measurementName(field.kind);
            const symbol = measurementSymbol(field.kind, units);
            const text = values[key] ?? "";
            const textual = field.kind.kind === "custom" && field.kind.category.type === "text";
            const wasThere = field.today !== null && text === "";
            return (
              <li key={key} className="py-3">
                {field.several ? (
                  <section aria-label={name}>
                    <h3 className="text-subhead font-semibold">{t.measure.field(name, symbol)}</h3>
                    <ul className="divide-y divide-rule">
                      {field.several.map((reading) => (
                        <li key={reading.id} className="flex min-h-touch items-center gap-3">
                          <span className="flex-1">
                            {measurementValue(field.kind, reading.value, units)}
                          </span>
                          <span className="text-subhead text-ink-secondary">
                            {reading.time ?? ""}
                          </span>
                        </li>
                      ))}
                    </ul>
                    {adding[key] !== undefined ? (
                      <TextField
                        label={t.measure.newReading}
                        inputMode={textual ? "text" : "decimal"}
                        value={adding[key] ?? ""}
                        onChange={(next) => setAdding({ ...adding, [key]: next })}
                        problem={
                          tried && problemOf(field.kind, adding[key] ?? "", units)
                            ? t.sheet.checkNumber
                            : undefined
                        }
                      />
                    ) : (
                      <Button
                        variant="plain"
                        className="-ml-4"
                        icon={<Plus aria-hidden="true" size={20} />}
                        disabled={offline}
                        onClick={() => setAdding({ ...adding, [key]: "" })}
                      >
                        {t.measure.addAnother}
                      </Button>
                    )}
                  </section>
                ) : (
                  <TextField
                    label={t.measure.field(name, symbol)}
                    inputMode={
                      textual
                        ? "text"
                        : field.kind.kind === "builtIn" && key === "steps"
                          ? "numeric"
                          : "decimal"
                    }
                    value={text}
                    onChange={(next) => setValues({ ...values, [key]: next })}
                    hint={
                      wasThere
                        ? t.measure.cleared(name)
                        : text === "" && field.last
                          ? t.card.last(
                              measurementValue(field.kind, field.last.value, units),
                              strings.today.shortDay(field.last.date),
                            )
                          : key === "bodyFat" && estimate
                            ? t.measure.estimated
                            : undefined
                    }
                    problem={
                      tried && problemOf(field.kind, text, units) ? t.sheet.checkNumber : undefined
                    }
                  />
                )}
                <div className="flex flex-wrap gap-x-2">
                  <AppLink
                    link={history(field.kind)}
                    aria-label={t.sheet.historyOf(name)}
                    className="transition-ff inline-flex min-h-touch items-center gap-2 text-subhead font-semibold no-underline"
                  >
                    <History aria-hidden="true" size={18} />
                    <span>{t.sheet.history}</span>
                  </AppLink>
                  {key === "bodyFat" ? (
                    <button
                      type="button"
                      onClick={onEstimate}
                      className="transition-ff inline-flex min-h-touch items-center gap-2 px-2 text-subhead font-semibold text-accent"
                    >
                      <Calculator aria-hidden="true" size={18} />
                      <span>{t.measure.estimate}</span>
                    </button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
        <SheetProblems status={status} offline={offline} />
        <Button
          type="submit"
          full
          busy={status === "saving" ? t.sheet.saving : false}
          disabled={offline}
        >
          {removed.length > 0 ? t.sheet.saveAndRemove(removed.length) : t.sheet.save}
        </Button>
      </form>
    </Sheet>
  );
}
