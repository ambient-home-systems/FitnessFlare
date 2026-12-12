import { type LocalDate, newId } from "@fitnessflare/schema";
import { useRef, useState } from "react";
import {
  createMeasurement,
  deleteMeasurement,
  deleteWeight,
  saveMeasurementDay,
  updateMeasurement,
  updateWeight,
  useCheckInDayToEdit,
} from "../../api/checkIn";
import { ApiError } from "../../api/client";
import { saveWeight, useProfile } from "../../api/goals";
import { useSettings } from "../../api/today";
import { strings } from "../../strings";
import type { Target } from "../../ui/AppLink";
import { phoneTimeZone } from "../today/useToday";
import { DAY_SHEET_KINDS, type DaySheet, DaySheets } from "./DaySheets";
import { EstimateSheet } from "./EstimateSheet";
import { localOf, measurementName } from "./format";
import {
  bodyFatMethodOf,
  checkInUnits,
  estimateInputs,
  estimateResults,
  kindOf,
  measurementFields,
  serverKindOfKey,
  toVital,
  toWeight,
  under18On,
  vitalsOn,
} from "./fromServer";
import { type AddedReading, type MeasurementChange, MeasurementsSheet } from "./MeasurementsSheet";
import { type EstimateMethod, type MeasurementKind, VITALS, type Vital } from "./types";
import { VitalReadingSheet, VitalsSheet } from "./VitalsSheet";
import { type SheetStatus, WeightSheet } from "./WeightSheet";

const c = strings.checkIn;

/** The sheets of weight, measurements and vitals (T2.18). */
type MeasureSheet =
  | { kind: "weight"; date: LocalDate }
  | { kind: "measurements"; date: LocalDate; estimate?: { value: number; method: EstimateMethod } }
  | { kind: "estimate"; date: LocalDate }
  | { kind: "vitals"; date: LocalDate }
  | { kind: "vital"; date: LocalDate; vital: Vital; readingId?: string };

/** The Check-in sheet open, and the day it is for: T2.18's, or T2.19's (`DaySheet`). */
export type CheckInSheet = MeasureSheet | DaySheet;

const isDaySheet = (sheet: CheckInSheet): sheet is DaySheet => DAY_SHEET_KINDS.has(sheet.kind);

/** What a delete offers to put back for five seconds (§18.1), and how. */
export type CheckInUndo = { message: string; run: () => Promise<unknown> };

/** Where each history is (§19). */
export const historyLinks = {
  weight: { to: "/check-in/weight" } as Target,
  measurement: (kind: MeasurementKind): Target => ({
    to: `/check-in/measurements/${kind.kind === "builtIn" ? kind.key : kind.category.id}`,
  }),
  vital: (vital: Vital): Target => ({ to: `/check-in/vitals/${vital}` }),
};

/** The phone's time now, to the minute: "07:40". */
function nowTime(): string {
  return localOf(new Date().toISOString(), phoneTimeZone()).slice(11);
}

const conflicted = (error: unknown) => error instanceof ApiError && error.status === 409;

type SheetProps<S> = {
  profileId: string;
  sheet: S;
  today: LocalDate;
  online: boolean;
  /** Asks again for the member's answers after a write. */
  refresh: () => Promise<unknown>;
  onSheet: (next: CheckInSheet | null) => void;
  onUndo: (undo: CheckInUndo) => void;
};

/** Check-in's sheets on real data: T2.18's here, T2.19's in `DaySheets`. */
export function CheckInSheets(props: SheetProps<CheckInSheet>) {
  const { sheet } = props;
  if (isDaySheet(sheet)) return <DaySheets {...props} sheet={sheet} />;
  return <MeasureSheets {...props} sheet={sheet} />;
}

/**
 * Check-in's sheets on real data (T2.18): weight, measurements with the
 * body fat estimate, and vitals with a reading. Each reads the day it is
 * opened for and writes the member's own rows; after a write the member's
 * answers are asked for again, so Today's target, the card and the
 * histories follow. A delete closes the sheet and offers Undo, which sends
 * the same row again with its own ID.
 */
function MeasureSheets({
  profileId,
  sheet,
  today,
  online,
  refresh,
  onSheet,
  onUndo,
}: SheetProps<MeasureSheet>) {
  const date = sheet.date;
  const day = { data: useCheckInDayToEdit(profileId, date) };
  const settings = useSettings(profileId);
  const profile = useProfile(profileId, date);
  const [status, setStatus] = useState<SheetStatus>("ready");
  /** IDs made once per sheet, so a Save sent again after a dropped answer makes one row. */
  const ids = useRef(new Map<string, string>());
  const idFor = (key: string) => {
    let id = ids.current.get(key);
    if (!id) {
      id = newId();
      ids.current.set(key, id);
    }
    return id;
  };

  if (!day.data || !settings.data) return null;
  const answer = day.data;
  const units = checkInUnits(settings.data.settings);
  const choices = settings.data.settings.checkIn;
  const currentProfile = profile.data?.profile ?? null;
  const under18 = under18On(currentProfile, date);
  const offline = !online;

  const close = () => onSheet(null);
  /** Runs a write: busy, then the sheet named, or the problem shown. */
  const run = async (work: () => Promise<unknown>, then: CheckInSheet | null) => {
    setStatus("saving");
    try {
      await work();
      setStatus("ready");
      ids.current.clear();
      onSheet(then);
      return true;
    } catch (error) {
      setStatus(conflicted(error) ? "conflict" : "failed");
      return false;
    } finally {
      void refresh();
    }
  };

  if (sheet.kind === "weight") {
    const entry = answer.weight ? toWeight(answer.weight) : null;
    return (
      <WeightSheet
        date={date}
        today={today}
        unit={units.weight}
        entry={entry}
        status={status}
        offline={offline}
        history={historyLinks.weight}
        onSave={(kg) =>
          void run(
            () =>
              entry
                ? updateWeight(profileId, entry.id, entry.version, kg)
                : saveWeight(profileId, { id: idFor("weight"), localDate: date, weightKg: kg }),
            null,
          )
        }
        onDelete={() => {
          const gone = answer.weight;
          if (!gone) return;
          void run(() => deleteWeight(profileId, gone.id), null).then(
            (done) =>
              done &&
              onUndo({
                message: c.undo.weight,
                run: () =>
                  saveWeight(profileId, {
                    id: gone.id,
                    localDate: gone.localDate,
                    weightKg: gone.weightKg,
                  }),
              }),
          );
        }}
        onClose={close}
      />
    );
  }

  if (sheet.kind === "measurements") {
    const fields = measurementFields(answer, choices.measurements);
    const save = (changes: MeasurementChange[], added: AddedReading[]) => {
      const set = changes.filter((change) => change.value !== null);
      const removed = changes.filter((change) => change.value === null);
      const idOf = (key: string) => {
        const field = fields.find((f) =>
          f.kind.kind === "builtIn" ? f.kind.key === key : f.kind.category.id === key,
        );
        return field?.today?.id ?? null;
      };
      void run(async () => {
        if (set.length > 0 || removed.length > 0) {
          await saveMeasurementDay(
            profileId,
            date,
            {
              set: set.map((change) => {
                const textual = typeof change.value === "string";
                return {
                  id: idOf(change.key) ?? idFor(`set-${change.key}`),
                  kind: serverKindOfKey(change.key),
                  value: textual ? null : (change.value as number),
                  value2: null,
                  text: textual ? (change.value as string) : null,
                  method: change.estimated ? bodyFatMethodOf(change.estimated) : null,
                };
              }),
              remove: removed.flatMap((change) => {
                const id = idOf(change.key);
                return id ? [id] : [];
              }),
            },
            newId(),
          );
        }
        for (const reading of added) {
          const textual = typeof reading.value === "string";
          await createMeasurement(profileId, {
            id: idFor(`add-${reading.key}`),
            localDate: date,
            localTime: date === today ? nowTime() : null,
            kind: serverKindOfKey(reading.key),
            value: textual ? null : (reading.value as number),
            text: textual ? (reading.value as string) : null,
          });
        }
      }, null);
    };
    return (
      <MeasurementsSheet
        key={`${date}-${sheet.estimate?.value ?? ""}`}
        date={date}
        today={today}
        units={units}
        fields={fields}
        estimate={sheet.estimate}
        status={status}
        offline={offline}
        history={historyLinks.measurement}
        onEstimate={() => onSheet({ kind: "estimate", date })}
        onSave={save}
        onClose={close}
      />
    );
  }

  if (sheet.kind === "estimate") {
    if (!profile.data) return null;
    const inputs = estimateInputs(answer, currentProfile);
    return (
      <EstimateSheet
        date={date}
        today={today}
        units={units}
        inputs={inputs}
        results={estimateResults(inputs, currentProfile)}
        under18={under18}
        profile={{ to: "/more/profile" }}
        onAdd={() => onSheet({ kind: "measurements", date })}
        onUse={(value, method) =>
          onSheet({ kind: "measurements", date, estimate: { value, method } })
        }
        onClose={() => onSheet({ kind: "measurements", date })}
      />
    );
  }

  const readings = answer.measurements.filter((m) => VITAL_KEYS.has(m.kind)).map(toVital);
  if (sheet.kind === "vitals") {
    return (
      <VitalsSheet
        date={date}
        today={today}
        units={units}
        on={vitalsOn(answer, choices.vitals)}
        readings={readings}
        offline={offline}
        history={historyLinks.vital}
        onAdd={(vital) => onSheet({ kind: "vital", date, vital })}
        onOpen={(reading) =>
          onSheet({ kind: "vital", date, vital: reading.vital, readingId: reading.id })
        }
        onClose={close}
      />
    );
  }

  const reading = sheet.readingId ? readings.find((r) => r.id === sheet.readingId) : undefined;
  const back: MeasureSheet = { kind: "vitals", date };
  return (
    <VitalReadingSheet
      key={`${sheet.vital}-${reading?.id ?? "new"}-${reading?.version ?? 0}`}
      vital={sheet.vital}
      date={date}
      today={today}
      now={nowTime()}
      units={units}
      reading={reading}
      status={status}
      offline={offline}
      onSave={(value) =>
        void run(
          () =>
            reading
              ? updateMeasurement(profileId, reading.id, {
                  version: reading.version,
                  localTime: value.time,
                  values: {
                    value: value.value,
                    value2: value.second ?? null,
                    text: null,
                    method: null,
                  },
                  note: value.note,
                })
              : createMeasurement(profileId, {
                  id: idFor(`vital-${sheet.vital}`),
                  localDate: date,
                  localTime: value.time,
                  kind: sheet.vital,
                  value: value.value,
                  value2: value.second ?? null,
                  note: value.note,
                }),
          back,
        )
      }
      onDelete={() => {
        const gone = answer.measurements.find((m) => m.id === reading?.id);
        if (!gone) return;
        void run(() => deleteMeasurement(profileId, gone.id), back).then(
          (done) =>
            done &&
            onUndo({
              message: c.undo.reading(c.vitals[sheet.vital]),
              run: () =>
                createMeasurement(profileId, {
                  id: gone.id,
                  localDate: gone.localDate,
                  localTime: gone.localTime,
                  kind: gone.kind,
                  value: gone.value,
                  value2: gone.value2,
                  note: gone.note,
                }),
            }),
        );
      }}
      onClose={() => onSheet(back)}
    />
  );
}

const VITAL_KEYS = new Set<string>(VITALS);

/** A measurement kind's name, for the history's title: built in, or one of the member's own. */
export function kindName(kind: string, categories: Parameters<typeof kindOf>[1]): string | null {
  const found = kindOf(kind, categories);
  return found ? measurementName(found) : null;
}
