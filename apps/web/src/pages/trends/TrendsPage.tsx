import {
  DEFAULT_SETTINGS,
  type LocalDate,
  type MeResponse,
  TRAINING_TREND_PATHS,
  type TrendSection,
} from "@fitnessflare/schema";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useCategories } from "../../api/checkIn";
import { useCustomNutrients } from "../../api/foods";
import { useSettings } from "../../api/today";
import { type TrendAsk, useTrend, useTrendsStart } from "../../api/trends";
import { useOnline } from "../../api/useOnline";
import { SignedInFrame } from "../../shell/SignedInFrame";
import { useTab } from "../../shell/tab";
import { strings } from "../../strings";
import type { Target } from "../../ui/AppLink";
import { checkInUnits } from "../check-in/fromServer";
import { useToday } from "../today/useToday";
import { measureChoiceOf, nutrientOptions, serverKindOf } from "./fromServer";
import { remember, searchOf, stateOf, type TrendsSearch, type TrendsState } from "./state";
import { TrendsScreen } from "./TrendsScreen";
import type { TrainingSectionKey } from "./trainingTypes";
import { customProblem, rangeBefore, rangeDates } from "./trends";
import type {
  CustomRange,
  Loadable,
  MeasureChoice,
  MeasureRows,
  SectionKey,
  TrendRange,
  TrendSections,
  TrendsView,
} from "./types";
import { useTrainingTrends } from "./useTraining";

const t = strings.trends;

/** A query as a section's card reads it: its rows, on their way, or failed (§30.1). */
type Part<T> = { data?: T; isError: boolean };
function loadable<T, U>(part: Part<T>, map: (data: T) => U): Loadable<U> {
  if (part.data !== undefined) return map(part.data);
  return part.isError ? "failed" : "loading";
}

/** The range's days. "All" waits for the member's first day; a custom range not yet valid shows 30 days. */
export function datesOf(
  state: TrendsState,
  today: LocalDate,
  first: LocalDate | null | undefined,
): { from: LocalDate; to: LocalDate } | null {
  if (state.range === "custom") {
    if (state.from && state.to && customProblem(state.from, state.to, today) === null) {
      return { from: state.from, to: state.to };
    }
    return rangeDates("30", today, null);
  }
  if (state.range === "all" && first === undefined) return null;
  return rangeDates(state.range, today, first ?? null);
}

/** Where a section's table is, with the range and pick on screen. */
export function tableTarget(
  section: SectionKey,
  state: TrendsState,
  dates: { from: LocalDate; to: LocalDate },
): Target {
  return {
    to: `/trends/${section}`,
    search: {
      ...searchOf(state),
      from: dates.from,
      to: dates.to,
    },
  };
}

/** Where a training section's table is (T3.25), with the range and picks on screen. */
export function trainingTableTarget(
  section: TrainingSectionKey,
  state: TrendsState,
  dates: { from: LocalDate; to: LocalDate },
): Target {
  return {
    to: `/trends/${TRAINING_TREND_PATHS[section]}`,
    search: { ...searchOf(state), from: dates.from, to: dates.to },
  };
}

/**
 * Measurements and vitals (§30.2): the kinds with anything in the range come
 * with the first kind's rows; a kind picked before that is still in the
 * range is asked for on its own.
 */
function useMeasurements(
  profileId: string,
  ask: TrendAsk | null,
  before: TrendAsk | null,
  preferred: string | undefined,
  categories: Parameters<typeof measureChoiceOf>[1] | undefined,
  enabled: boolean,
) {
  const range = { from: ask?.from ?? ("" as LocalDate), to: ask?.to ?? ("" as LocalDate) };
  const first = useTrend(profileId, "measurements", range, enabled && ask !== null);
  const choices = (first.data?.kinds ?? [])
    .map((kind) => measureChoiceOf(kind, categories ?? []))
    .filter((choice): choice is MeasureChoice => choice !== null);
  const picked = choices.find((choice) => choice.key === preferred) ?? choices[0];
  const kind = picked ? serverKindOf(picked.key) : undefined;
  const own = kind !== undefined && kind !== first.data?.kind;
  const second = useTrend(profileId, "measurements", { ...range, kind }, enabled && own);
  const earlier = useTrend(
    profileId,
    "measurements",
    { from: before?.from ?? range.from, to: before?.to ?? range.to, kind },
    enabled && before !== null && kind !== undefined,
  );
  const main = own ? second : first;
  // An answer for another kind, kept while the picked one loads, is not drawn as this one.
  const answer = main.data?.kind === kind ? main.data : undefined;
  const section: Loadable<{ rows: MeasureRows; before: MeasureRows | null }> =
    first.data && !picked
      ? { rows: { shape: "line", days: [] }, before: null }
      : loadable({ data: answer, isError: main.isError || first.isError }, (data) => {
          const rows = data.rows as MeasureRows;
          return {
            rows,
            // Until the range before has come, nothing is compared.
            before:
              before === null || !earlier.data
                ? null
                : ((earlier.data.rows as MeasureRows | null) ?? { shape: rows.shape, days: [] }),
          } as { rows: MeasureRows; before: MeasureRows | null };
        });
  return {
    section,
    measure: picked ? { options: choices, picked } : null,
    queries: [first, own ? second : null, before ? earlier : null],
    placeholder: first.isPlaceholderData || (own && second.isPlaceholderData),
  };
}

/** One section, and the range before it with Compare on. */
function useSection<S extends Exclude<TrendSection, "measurements">>(
  profileId: string,
  section: S,
  ask: TrendAsk | null,
  before: TrendAsk | null,
  enabled: boolean,
) {
  const empty = { from: "" as LocalDate, to: "" as LocalDate };
  const now = useTrend(profileId, section, ask ?? empty, enabled && ask !== null);
  const earlier = useTrend(
    profileId,
    section,
    before ?? empty,
    enabled && ask !== null && before !== null,
  );
  return { now, earlier: before ? earlier : null };
}

function TrendsContent({ me, search }: { me: MeResponse; search: TrendsSearch }) {
  const profileId = me.member.id;
  const today = useToday();
  const online = useOnline();
  const navigate = useNavigate();
  const state = stateOf(profileId, search);
  const settings = useSettings(profileId);
  const custom = useCustomNutrients(profileId);
  const categories = useCategories(profileId);
  const start = useTrendsStart(profileId, online && state.range === "all");
  const [editing, setEditing] = useState<CustomRange | null>(null);

  // Opened from a link that names a range or a kind, Trends opens there next time too.
  // Remembering is idempotent, so it is done as the page is drawn.
  remember(profileId, state);

  const memberSettings = settings.data?.settings ?? DEFAULT_SETTINGS;
  const dates = datesOf(state, today, start.data?.first);
  const compare = state.compare && state.range !== "all";
  const earlier = dates && compare ? rangeBefore(dates.from, dates.to) : null;
  const options = nutrientOptions(memberSettings, custom.data?.nutrients ?? []);
  const nutrient = options.find((n) => n.key === state.nutrient) ?? options[0];
  const settled = (part: { isSuccess: boolean; isError: boolean }) =>
    part.isSuccess || part.isError;

  const ask = dates;
  const energy = useSection(profileId, "energy", ask, earlier, online);
  const nutrients = useSection(
    profileId,
    "nutrients",
    ask && nutrient ? { ...ask, nutrient: nutrient.key } : null,
    earlier && nutrient ? { ...earlier, nutrient: nutrient.key } : null,
    online && settled(settings) && settled(custom),
  );
  const water = useSection(profileId, "water", ask, earlier, online);
  const weight = useSection(profileId, "weight", ask, earlier, online);
  const measurements = useMeasurements(
    profileId,
    ask,
    earlier,
    state.measure,
    categories.data?.categories,
    online && settled(categories),
  );
  const sleep = useSection(profileId, "sleep", ask, earlier, online);
  const mood = useSection(profileId, "mood", ask, earlier, online);
  const fasting = useSection(profileId, "fasting", ask, earlier, online);
  const mindfulness = useSection(profileId, "mindfulness", ask, earlier, online);
  const tab = useTab(profileId);
  const training = useTrainingTrends({
    profileId,
    timeZone: me.member.timeZone,
    settings: memberSettings,
    dates: ask,
    earlier,
    sport: state.sport,
    exercise: state.exercise,
    first: tab === "training",
    enabled: online && settled(settings),
  });

  const plain = {
    energy,
    nutrients,
    water,
    weight,
    sleep,
    mood,
    fasting,
    mindfulness,
  } as const;
  /** A section's rows, with the range before's once it has come. */
  function rowsOf<T>(part: {
    now: Part<{ days: T[] }>;
    earlier: Part<{ days: T[] }> | null;
  }): Loadable<{ days: T[]; before: T[] | null }> {
    const failed = part.now.isError || (part.earlier?.isError ?? false);
    return loadable({ data: part.now.data, isError: failed }, (data) => ({
      days: data.days,
      before: part.earlier ? (part.earlier.data?.days ?? null) : null,
    }));
  }

  const sections: TrendSections = {
    energy: rowsOf(energy),
    nutrients: rowsOf(nutrients),
    water: rowsOf(water),
    weight: loadable(
      { data: weight.now.data, isError: weight.now.isError || (weight.earlier?.isError ?? false) },
      (data) => ({
        days: data.days,
        leadIn: data.leadIn,
        goalKg: data.goalKg,
        before: weight.earlier ? (weight.earlier.data?.days ?? null) : null,
      }),
    ),
    measurements: measurements.section,
    sleep: rowsOf(sleep),
    mood: rowsOf(mood),
    fasting: rowsOf(fasting),
    mindfulness: rowsOf(mindfulness),
  };
  if (!dates) {
    for (const key of Object.keys(sections) as SectionKey[]) sections[key] = "loading";
    for (const key of Object.keys(training.view.sections) as TrainingSectionKey[]) {
      training.view.sections[key] = "loading";
    }
  }

  // The range before, with Compare just turned on, is on its way: until it
  // comes, a headline has no comparison line, never "Nothing logged before".
  const comparing = (part: { earlier: { isPending: boolean; isError: boolean } | null }) =>
    part.earlier?.isPending === true && !part.earlier.isError;
  const changing =
    Object.values(plain).some((part) => part.now.isPlaceholderData || comparing(part)) ||
    measurements.placeholder ||
    training.changing;

  const shown = dates ?? rangeDates("30", today, null);
  const go = (next: TrendsState) => {
    remember(profileId, next);
    void navigate({ to: "/trends", search: searchOf(next) as never, replace: true });
  };
  const view: TrendsView = {
    today,
    range: editing ? "custom" : state.range,
    from: shown.from,
    to: shown.to,
    compare,
    units: checkInUnits(memberSettings),
    weekStart: memberSettings.weekStart,
    nutrient: {
      options,
      picked: nutrient ?? (options[0] as NonNullable<typeof nutrient>),
    },
    measure: measurements.measure,
    sections,
    training: training.view,
  };

  const retry = (key: SectionKey) => {
    const parts =
      key === "measurements" ? measurements.queries : [plain[key].now, plain[key].earlier];
    for (const part of parts) if (part?.isError) void part.refetch();
    if (start.isError) void start.refetch();
  };

  return (
    <TrendsScreen
      view={view}
      changing={changing}
      offline={!online}
      custom={editing}
      links={{
        table: (section) => tableTarget(section, state, shown),
        trainingTable: (section) => trainingTableTarget(section, state, shown),
        range: (range: TrendRange) => ({
          to: "/trends",
          search: searchOf({ ...state, range, from: undefined, to: undefined }),
        }),
      }}
      onRange={(range) => {
        if (range === "custom") {
          setEditing({ from: shown.from, to: shown.to, problem: null });
          return;
        }
        setEditing(null);
        go({ ...state, range, from: undefined, to: undefined });
      }}
      onCompare={(on) => go({ ...state, compare: on })}
      onNutrient={(key) => go({ ...state, nutrient: key })}
      onMeasure={(key) => go({ ...state, measure: key })}
      onSport={(sport) => go({ ...state, sport })}
      onExercise={(exercise) => go({ ...state, exercise })}
      onRetryTraining={training.retry}
      onCustomChange={(from, to) =>
        setEditing({ from, to, problem: from && to ? customProblem(from, to, today) : "order" })
      }
      onCustomShow={() => {
        if (!editing || editing.problem !== null) return;
        go({
          ...state,
          range: "custom",
          from: editing.from as LocalDate,
          to: editing.to as LocalDate,
        });
        setEditing(null);
      }}
      onRetry={retry}
    />
  );
}

/** Trends (T2.20): `/trends`, the member's own numbers over a range (feature spec §30). */
export function TrendsPage({ search }: { search: TrendsSearch }) {
  return (
    <SignedInFrame place="trends" title={t.title}>
      {(me) => <TrendsContent me={me} search={search} />}
    </SignedInFrame>
  );
}
