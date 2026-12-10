import { addDays, type LocalDate } from "@fitnessflare/schema";
import { TableScreen } from "../pages/trends/TableScreen";
import { TrendsScreen } from "../pages/trends/TrendsScreen";
import {
  energyTable,
  fastingTable,
  measureTable,
  mindfulTable,
  moodTable,
  nutrientTable,
  sleepTable,
  type TableModel,
  waterTable,
  weightTable,
} from "../pages/trends/tables";
import { rangeBefore, rangeDates } from "../pages/trends/trends";
import type {
  CustomRange,
  MeasureRows,
  Rows,
  SectionKey,
  TrendRange,
  TrendSections,
  TrendsView,
} from "../pages/trends/types";
import { AppShell } from "../shell/AppShell";
import { strings } from "../strings";
import type { Target } from "../ui/AppLink";
import { METRIC_CHECK_IN_UNITS, US_CHECK_IN_UNITS } from "./checkIn";
import { me, shellLinks } from "./data";
import { NOTHING, TRENDS, useScene } from "./MockCheckIn";
import { MockControls } from "./MockControls";
import type { SceneOf } from "./scenes";
import { MOCK_TODAY } from "./today";
import {
  between,
  ENERGY,
  FASTS,
  FIRST_DAY,
  GOAL_KG,
  MEASURE_CHOICES,
  MEASURES,
  MINDFUL,
  MOOD,
  NUTRIENT_OPTIONS,
  NUTRIENTS,
  SLEEP,
  WATER,
  WEIGHT,
} from "./trends";

const PATH = "/mock/trends";
const TABLE = "/mock/trends/table";
const t = strings.trends;

type Options = {
  range: TrendRange;
  from?: LocalDate;
  to?: LocalDate;
  compare?: boolean;
  nutrient?: string;
  measure?: string;
  /** Only food and weight logged, or nothing at all. */
  only?: "food-weight" | "nothing";
  metric?: boolean;
};

function rows<T extends { date: LocalDate }>(
  all: T[],
  o: Required<Pick<Options, "from" | "to">> & Options,
  logged = true,
): Rows<T> {
  if (!logged || o.only === "nothing") return { days: [], before: o.compare ? [] : null };
  const before = rangeBefore(o.from, o.to);
  return {
    days: between(all, o.from, o.to),
    before: o.compare ? between(all, before.from, before.to) : null,
  };
}

function measureIn(rows: MeasureRows, from: LocalDate, to: LocalDate): MeasureRows {
  if (rows.shape === "line") return { shape: "line", days: between(rows.days, from, to) };
  if (rows.shape === "pair") return { shape: "pair", days: between(rows.days, from, to) };
  return { shape: "text", days: between(rows.days, from, to) };
}

/** Trends as the mock shows it: Alex's invented history, cut to the range. */
export function viewFor(options: Options): TrendsView {
  const dates =
    options.from && options.to
      ? { from: options.from, to: options.to }
      : rangeDates(options.range === "custom" ? "30" : options.range, MOCK_TODAY, FIRST_DAY);
  const o = { ...options, ...dates };
  const other = o.only === undefined;
  const nutrient = NUTRIENT_OPTIONS.find((n) => n.key === o.nutrient) ?? NUTRIENT_OPTIONS[0];
  const choices = other
    ? MEASURE_CHOICES.filter((choice) => {
        const all = MEASURES[choice.key];
        return all ? measureIn(all, o.from, o.to).days.length > 0 : false;
      })
    : [];
  const picked = choices.find((c) => c.key === o.measure) ?? choices[0];
  const before = rangeBefore(o.from, o.to);
  const sections: TrendSections = {
    energy: rows(ENERGY, o),
    nutrients: rows(NUTRIENTS[nutrient?.key ?? ""] ?? [], o),
    water: rows(WATER, o),
    weight: { ...rows(WEIGHT, o), goalKg: GOAL_KG },
    measurements: picked
      ? {
          rows: measureIn(MEASURES[picked.key] as MeasureRows, o.from, o.to),
          before: o.compare
            ? measureIn(MEASURES[picked.key] as MeasureRows, before.from, before.to)
            : null,
        }
      : { rows: { shape: "line", days: [] }, before: null },
    sleep: rows(SLEEP, o, other),
    mood: rows(MOOD, o, other),
    fasting: rows(FASTS, o, other),
    mindfulness: rows(MINDFUL, o, other),
  };
  return {
    today: MOCK_TODAY,
    range: o.range,
    from: o.from,
    to: o.to,
    compare: o.compare ?? false,
    units: o.metric ? METRIC_CHECK_IN_UNITS : US_CHECK_IN_UNITS,
    weekStart: o.metric ? "monday" : "sunday",
    nutrient: { options: NUTRIENT_OPTIONS, picked: nutrient ?? (NUTRIENT_OPTIONS[0] as never) },
    measure: picked ? { options: choices, picked } : null,
    sections,
  };
}

const RANGE_SCENES: Record<TrendRange, SceneOf<"trends">> = {
  "7": "7-days",
  "30": "full",
  "90": "90-days",
  year: "year",
  all: "all",
  custom: "custom",
};

const CUSTOM_FROM: LocalDate = "2026-09-01";
const START_FROM: LocalDate = FIRST_DAY;
const START_TO: LocalDate = addDays(FIRST_DAY, 29);

const ALL_LOADING = Object.fromEntries(
  [
    "energy",
    "nutrients",
    "water",
    "weight",
    "measurements",
    "sleep",
    "mood",
    "fasting",
    "mindfulness",
  ].map((k) => [k, "loading"]),
) as TrendSections;

/** The options each scene shows. */
function optionsOf(scene: SceneOf<"trends">): Options {
  switch (scene) {
    case "7-days":
      return { range: "7" };
    case "90-days":
      return { range: "90" };
    case "year":
    case "all":
      return { range: scene };
    case "custom":
      return { range: "custom", from: CUSTOM_FROM, to: MOCK_TODAY };
    case "compare":
      return { range: "30", compare: true };
    case "compare-nothing":
      return { range: "custom", from: START_FROM, to: START_TO, compare: true };
    case "food-weight":
      return { range: "30", only: "food-weight" };
    case "nothing":
      return { range: "7", only: "nothing" };
    case "nutrient":
      return { range: "30", nutrient: "sodium" };
    case "measure-bp":
      return { range: "30", measure: "bloodPressure" };
    case "measure-several":
      return { range: "30", measure: "restingHeartRate" };
    case "measure-body-fat":
      return { range: "90", measure: "bodyFat" };
    case "measure-text":
      return {
        range: "90",
        measure: MEASURE_CHOICES.find(
          (c) =>
            c.kind === "measurement" &&
            c.measurement.kind === "custom" &&
            c.measurement.category.type === "text",
        )?.key,
      };
    case "metric":
      return { range: "30", metric: true };
    default:
      return { range: "30" };
  }
}

export function MockTrends() {
  const { scene, go, at } = useScene("trends", PATH);
  const options = optionsOf(scene);
  const base = viewFor(options);
  const view: TrendsView =
    scene === "loading"
      ? { ...base, sections: ALL_LOADING }
      : scene === "section-failed"
        ? { ...base, sections: { ...base.sections, sleep: "failed", mood: "failed" } }
        : scene === "changing"
          ? { ...base, range: "90" }
          : scene === "custom-too-long"
            ? { ...base, range: "custom" }
            : base;
  const custom: CustomRange | null =
    scene === "custom"
      ? { from: CUSTOM_FROM, to: MOCK_TODAY, problem: null }
      : scene === "custom-too-long"
        ? { from: "2014-01-01", to: MOCK_TODAY, problem: "tooLong" }
        : null;
  const tableScene = (section: SectionKey): SceneOf<"trendsTable"> =>
    section === "measurements"
      ? scene === "measure-text"
        ? "text"
        : "measure-several"
      : section === "weight"
        ? "weight"
        : section === "sleep"
          ? "sleep"
          : "energy";
  return (
    <AppShell
      key={scene}
      place="trends"
      title={t.title}
      me={{ name: me.member.displayName }}
      links={shellLinks({})}
      trends={TRENDS}
      offline={scene === "offline"}
    >
      <TrendsScreen
        view={view}
        changing={scene === "changing"}
        offline={scene === "offline"}
        custom={custom}
        marked={scene === "marked" ? ("2026-11-24" as LocalDate) : undefined}
        links={{
          table: (section): Target => ({ to: TABLE, search: { scene: tableScene(section) } }),
          range: (range) => at(RANGE_SCENES[range]),
        }}
        onRange={(range) => go(RANGE_SCENES[range])}
        onCompare={(on) => go(on ? "compare" : "full")}
        onNutrient={(key) => go(key === "sodium" ? "nutrient" : "full")}
        onMeasure={(key) =>
          go(
            key === "bloodPressure"
              ? "measure-bp"
              : key === "restingHeartRate"
                ? "measure-several"
                : key === "bodyFat"
                  ? "measure-body-fat"
                  : key === optionsOf("measure-text").measure
                    ? "measure-text"
                    : "full",
          )
        }
        onCustomChange={NOTHING}
        onCustomShow={() => go("custom")}
        onRetry={() => go("full")}
      />
      <MockControls screen="trends" scene={scene} path={PATH} />
    </AppShell>
  );
}

/** Each table scene's section and range. */
function tableOf(scene: SceneOf<"trendsTable">): TableModel {
  const range: TrendRange = scene === "short" ? "7" : scene === "long" ? "90" : "30";
  const view = viewFor({
    range,
    measure:
      scene === "text"
        ? optionsOf("measure-text").measure
        : scene === "measure-several"
          ? "restingHeartRate"
          : undefined,
  });
  const ctx = {
    range,
    from: view.from,
    to: view.to,
    units: view.units,
    weekStart: view.weekStart,
    compare: false,
  };
  const s = view.sections;
  const days = <T,>(rows: unknown) => (rows as { days: T[] }).days;
  switch (scene) {
    case "short":
      return waterTable(days(s.water), ctx);
    case "weight":
      return weightTable(days(s.weight), ctx);
    case "sleep":
      return sleepTable(days(s.sleep), ctx);
    case "mood":
      return moodTable(days(s.mood), ctx);
    case "fasting":
      return fastingTable(days(s.fasting), ctx);
    case "mindfulness":
      return mindfulTable(days(s.mindfulness), ctx);
    case "nutrient":
      return nutrientTable(days(s.nutrients), view.nutrient.picked, ctx);
    case "measure-several":
    case "text":
      return measureTable(
        (s.measurements as { rows: MeasureRows }).rows,
        view.measure?.picked ?? (MEASURE_CHOICES[0] as never),
        ctx,
      );
    default:
      return energyTable(days(s.energy), ctx);
  }
}

export function MockTrendsTable() {
  const { scene, go } = useScene("trendsTable", TABLE);
  const table = tableOf(scene);
  const range = scene === "short" ? "7" : scene === "long" ? "90" : "30";
  const dates = rangeDates(range, MOCK_TODAY, FIRST_DAY);
  return (
    <AppShell
      key={scene}
      place="trends"
      title={table.title}
      back={{ label: t.table.back, target: { to: PATH } }}
      me={{ name: me.member.displayName }}
      links={shellLinks({})}
      trends={TRENDS}
      offline={scene === "offline"}
    >
      <TableScreen
        table={scene === "loading" ? "loading" : scene === "failed" ? "failed" : table}
        range={t.rangeLine(strings.formatDay(dates.from), strings.formatDay(dates.to))}
        offline={scene === "offline"}
        downloading={scene === "downloading"}
        onDownload={() => go("downloading")}
        onRetry={() => go("energy")}
      />
      <MockControls screen="trendsTable" scene={scene} path={TABLE} />
    </AppShell>
  );
}
