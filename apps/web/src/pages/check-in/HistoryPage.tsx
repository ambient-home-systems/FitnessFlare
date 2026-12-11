import {
  DEFAULT_SETTINGS,
  type LocalDate,
  type Measurement,
  type MeasurementCategory,
  type MeResponse,
  type WeightEntry as ServerWeight,
} from "@fitnessflare/schema";
import { useEffect, useState } from "react";
import { useCategories, useReadings, useWeights } from "../../api/checkIn";
import { useMe } from "../../api/queries";
import { useSettings } from "../../api/today";
import { useOnline } from "../../api/useOnline";
import { SignedInFrame } from "../../shell/SignedInFrame";
import { strings } from "../../strings";
import { useRefresh } from "../foods/shared";
import { UndoBand } from "../today/DayParts";
import { useToday } from "../today/useToday";
import { type CheckInSheet, CheckInSheets, type CheckInUndo, kindName } from "./CheckInSheets";
import { checkInUnits, kindOf, serverKindOfKey, toReading, toVital, toWeight } from "./fromServer";
import { HistoryScreen } from "./HistoryScreen";
import { type History, VITALS, type Vital } from "./types";

const c = strings.checkIn;

/** How long the Undo band stays (feature spec §18.1). */
const UNDO_MS = 5000;

/** Which history: weight, a measurement kind (a built-in key or a category's ID), or a vital. */
export type HistoryOf =
  | { which: "weight" }
  | { which: "measurement"; key: string }
  | { which: "vital"; key: string };

const isVital = (key: string): key is Vital => (VITALS as readonly string[]).includes(key);

/** The server's kind for a history, or null for weight. */
function kindFor(of: HistoryOf): string | null {
  return of.which === "weight" ? null : serverKindOfKey(of.key);
}

function HistoryContent({ me, of, today }: { me: MeResponse; of: HistoryOf; today: LocalDate }) {
  const profileId = me.member.id;
  const online = useOnline();
  const refresh = useRefresh(profileId);
  const settings = useSettings(profileId);
  const categories = useCategories(profileId);
  const kind = kindFor(of);
  const weights = useWeights(profileId, today, kind === null);
  const readings = useReadings(profileId, kind ?? "", today, kind !== null);
  const [sheet, setSheet] = useState<CheckInSheet | null>(null);
  const [undo, setUndo] = useState<CheckInUndo | null>(null);

  useEffect(() => {
    if (!undo) return;
    const timer = window.setTimeout(() => setUndo(null), UNDO_MS);
    return () => window.clearTimeout(timer);
  }, [undo]);

  const parts = of.which === "weight" ? [settings, weights] : [settings, categories, readings];
  const history = historyOf(of, kind, parts, {
    weights: weights.data?.entries,
    readings: readings.data?.measurements,
    categories: categories.data?.categories,
  });
  const units = checkInUnits(settings.data?.settings ?? DEFAULT_SETTINGS);
  const retry = () => {
    for (const part of parts) if (part.isError) void part.refetch();
  };

  /** A row pressed: the sheet for its day, or the reading itself for a vital. */
  const open = (id: string) => {
    if (typeof history !== "object") return;
    if (history.kind === "weight") {
      const entry = history.entries.find((e) => e.id === id);
      if (entry) setSheet({ kind: "weight", date: entry.date });
    } else if (history.kind === "vital") {
      const reading = history.readings.find((r) => r.id === id);
      if (reading) {
        setSheet({ kind: "vital", date: reading.date, vital: history.vital, readingId: id });
      }
    } else {
      const reading = history.readings.find((r) => r.id === id);
      if (reading) setSheet({ kind: "measurements", date: reading.date });
    }
  };
  const addFor = (date: LocalDate) => {
    if (of.which === "weight") setSheet({ kind: "weight", date });
    else if (of.which === "vital" && isVital(of.key))
      setSheet({ kind: "vital", date, vital: of.key });
    else setSheet({ kind: "measurements", date });
  };

  return (
    <>
      <HistoryScreen
        history={history}
        today={today}
        units={units}
        offline={!online}
        // "See in Trends" opens Trends on this kind, in the range last used (T2.20).
        links={{
          trends:
            of.which === "weight"
              ? { to: "/trends" }
              : { to: "/trends", search: { measure: of.key } },
        }}
        onOpen={open}
        onAddForDay={addFor}
        onRetry={retry}
      />
      {sheet ? (
        <CheckInSheets
          profileId={profileId}
          sheet={sheet}
          today={today}
          online={online}
          refresh={refresh}
          // From a history, a vital's sheet closes back to the history, not to the day's vitals.
          onSheet={(next) => setSheet(next?.kind === "vitals" ? null : next)}
          onUndo={setUndo}
        />
      ) : null}
      {undo ? (
        <UndoBand
          message={undo.message}
          onUndo={() => {
            const pending = undo;
            setUndo(null);
            void pending.run().finally(() => void refresh());
          }}
        />
      ) : null}
    </>
  );
}

type Part = { data?: unknown; isError: boolean };

/** What the history screen is given: loading or failed while a part is missing, then the rows. */
function historyOf(
  of: HistoryOf,
  kind: string | null,
  parts: Part[],
  data: {
    weights?: ServerWeight[];
    readings?: Measurement[];
    categories?: MeasurementCategory[];
  },
): History | "loading" | "failed" {
  if (parts.some((part) => part.isError && part.data === undefined)) return "failed";
  if (parts.some((part) => part.data === undefined)) return "loading";
  if (of.which === "weight") return { kind: "weight", entries: (data.weights ?? []).map(toWeight) };
  const list = data.readings ?? [];
  if (of.which === "vital") {
    // An address naming no vital is drawn as a history that did not load.
    return isVital(of.key)
      ? { kind: "vital", vital: of.key, readings: list.map(toVital) }
      : "failed";
  }
  const measurement = kindOf(kind ?? "", data.categories ?? []);
  return measurement
    ? { kind: "measurement", measurement, readings: list.map(toReading) }
    : "failed";
}

/** The history's title: the thing's name, once the categories say what a custom one is called. */
function useTitle(of: HistoryOf): string {
  const me = useMe();
  const profileId = me.data?.member.id ?? "";
  const categories = useCategories(profileId);
  if (of.which === "weight") return c.things.weight;
  if (of.which === "vital") return isVital(of.key) ? c.vitals[of.key] : c.things.vitals;
  return (
    kindName(serverKindOfKey(of.key), categories.data?.categories ?? []) ?? c.things.measurements
  );
}

/**
 * A history (feature spec §21, §22.4, §23) on the member's own data, under
 * `/check-in/`: the chart, every value the newest first, and the sheet a
 * row opens. Its back link leads to Today.
 */
export function CheckInHistoryPage({ of }: { of: HistoryOf }) {
  const today = useToday();
  const title = useTitle(of);
  return (
    <SignedInFrame
      place="today"
      title={title}
      back={{ label: c.history.back, target: { to: "/today" } }}
    >
      {(me) => <HistoryContent key={me.member.id} me={me} of={of} today={today} />}
    </SignedInFrame>
  );
}

export function WeightHistoryPage() {
  return <CheckInHistoryPage of={{ which: "weight" }} />;
}

export function MeasurementHistoryPage({ kind }: { kind: string }) {
  return <CheckInHistoryPage of={{ which: "measurement", key: kind }} />;
}

export function VitalHistoryPage({ kind }: { kind: string }) {
  return <CheckInHistoryPage of={{ which: "vital", key: kind }} />;
}
