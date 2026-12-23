import { addDays, type LocalDate, type Sport } from "@fitnessflare/schema";
import type { Context } from "../pages/trends/sections";
import { TableScreen } from "../pages/trends/TableScreen";
import { TrendsScreen } from "../pages/trends/TrendsScreen";
import type { TableModel } from "../pages/trends/tables";
import {
  distanceTable,
  strengthTable,
  trainingDaysTable,
  zonesTable,
} from "../pages/trends/trainingTables";
import type {
  TrainingSectionKey,
  TrainingSections,
  TrainingTrendsView,
} from "../pages/trends/trainingTypes";
import { rangeBefore, rangeDates } from "../pages/trends/trends";
import type { Rows, TrendRange } from "../pages/trends/types";
import { AppShell } from "../shell/AppShell";
import { strings } from "../strings";
import type { Target } from "../ui/AppLink";
import { me, shellLinks } from "./data";
import { NOTHING, TRENDS, useScene } from "./MockCheckIn";
import { MockControls } from "./MockControls";
import { viewFor } from "./MockTrends";
import type { SceneOf } from "./scenes";
import { MOCK_TODAY } from "./today";
import {
  BENCH,
  DEADLIFT,
  distanceFor,
  EXERCISES,
  strengthFor,
  TRAINING_FROM,
  trainingDays,
  ZONES,
} from "./trainingTrends";
import { between } from "./trends";

const PATH = "/mock/trends/training";
const TABLE = "/mock/trends/training-table";
const t = strings.trends;

type Options = {
  range: TrendRange;
  first: boolean;
  compare?: boolean;
  lifts?: boolean;
  runs?: boolean;
  sport?: Sport;
  exercise?: string;
};

function rows<T extends { date: LocalDate }>(
  all: T[],
  from: LocalDate,
  to: LocalDate,
  compare: boolean,
): Rows<T> {
  const before = rangeBefore(from, to);
  return {
    days: between(all, from, to),
    before: compare ? between(all, before.from, before.to) : null,
  };
}

/** Training's four sections as the mock shows them: Alex's invented months, cut to the range. */
function trainingFor(o: Options, from: LocalDate, to: LocalDate): TrainingTrendsView {
  const lifts = o.lifts ?? true;
  const runs = o.runs ?? true;
  const compare = o.compare ?? false;
  const exercise = o.exercise ?? BENCH;
  const sports: Sport[] = runs
    ? (["run", "walk", "ride"] as Sport[]).filter((s) => between(distanceFor(s), from, to).length)
    : [];
  const sport = o.sport ?? "run";
  const sections: TrainingSections = {
    trainingDays: rows(trainingDays(lifts, runs), from, to, compare),
    strength: rows(lifts ? strengthFor(exercise) : [], from, to, compare),
    distance: rows(runs ? distanceFor(sport) : [], from, to, compare),
    zones: rows(runs ? ZONES : [], from, to, compare),
  };
  const done = EXERCISES.filter((e) =>
    between(strengthFor(e.ref), from, to).some((d) => d.best !== null),
  );
  return {
    sections,
    first: o.first,
    sport: sports.length ? { options: sports, picked: sport } : null,
    exercise: lifts && done.length ? { options: done, picked: exercise } : null,
    distanceUnit: "mi",
    liftUnit: "lb",
  };
}

const SCENE_OPTIONS: Record<SceneOf<"trainingTrends">, Options> = {
  "thirty-first": { range: "30", first: true },
  "thirty-last": { range: "30", first: false },
  seven: { range: "7", first: true },
  ninety: { range: "90", first: true },
  year: { range: "year", first: true },
  "lifts-only": { range: "30", first: true, runs: false },
  "runs-only": { range: "30", first: true, lifts: false },
  "exercise-once": { range: "30", first: true, exercise: DEADLIFT },
  ride: { range: "90", first: true, sport: "ride" },
  "walk-no-hr": { range: "90", first: true, sport: "walk" },
  "two-zones": { range: "90", first: true },
  compare: { range: "30", first: true, compare: true },
  marked: { range: "30", first: true },
  failing: { range: "30", first: true },
};

const RANGE_SCENES: Record<TrendRange, SceneOf<"trainingTrends">> = {
  "7": "seven",
  "30": "thirty-first",
  "90": "ninety",
  year: "year",
  all: "year",
  custom: "thirty-first",
};

const TABLE_SCENES: Record<TrainingSectionKey, SceneOf<"trainingTrendsTable">> = {
  trainingDays: "days",
  strength: "strength",
  distance: "distance",
  zones: "zones",
};

export function MockTrainingTrends() {
  const { scene, go, at } = useScene("trainingTrends", PATH);
  const o = SCENE_OPTIONS[scene];
  const base = viewFor({ range: o.range, compare: o.compare });
  const training = trainingFor(o, base.from, base.to);
  const view = {
    ...base,
    training:
      scene === "failing"
        ? { ...training, sections: { ...training.sections, strength: "failed" as const } }
        : training,
  };
  return (
    <AppShell
      key={scene}
      place="trends"
      title={t.title}
      me={{ name: me.member.displayName }}
      links={shellLinks({})}
      trends={TRENDS}
    >
      <TrendsScreen
        view={view}
        changing={false}
        offline={false}
        custom={null}
        marked={scene === "marked" ? addDays(MOCK_TODAY, -6) : undefined}
        links={{
          table: (): Target => ({ to: "/mock/trends/table" }),
          trainingTable: (section): Target => ({
            to: TABLE,
            search: { scene: TABLE_SCENES[section] },
          }),
          range: (range) => at(RANGE_SCENES[range]),
        }}
        onRange={(range) => go(RANGE_SCENES[range])}
        onCompare={(on) => go(on ? "compare" : "thirty-first")}
        onNutrient={NOTHING}
        onMeasure={NOTHING}
        onSport={(sport) =>
          go(sport === "ride" ? "ride" : sport === "walk" ? "walk-no-hr" : "thirty-first")
        }
        onExercise={(ref) => go(ref === DEADLIFT ? "exercise-once" : "thirty-first")}
        onRetryTraining={() => go("thirty-first")}
        onCustomChange={NOTHING}
        onCustomShow={NOTHING}
        onRetry={() => go("thirty-first")}
      />
      <MockControls screen="trainingTrends" scene={scene} path={PATH} />
    </AppShell>
  );
}

/** Each table scene's section, over the last 30 days. */
function tableOf(scene: SceneOf<"trainingTrendsTable">): TableModel {
  const dates = rangeDates("30", MOCK_TODAY, TRAINING_FROM);
  const view = trainingFor({ range: "30", first: true }, dates.from, dates.to);
  const ctx: Context = {
    range: "30",
    from: dates.from,
    to: dates.to,
    units: viewFor({ range: "30" }).units,
    weekStart: "sunday",
    compare: false,
  };
  const days = <T,>(r: unknown) => (r as Rows<T & { date: LocalDate }>).days as T[];
  const s = view.sections;
  switch (scene) {
    case "strength":
      return strengthTable(days(s.strength), view, ctx);
    case "distance":
      return distanceTable(days(s.distance), view, ctx);
    case "zones":
      return zonesTable(days(s.zones), ctx);
    default:
      return trainingDaysTable(days(s.trainingDays), ctx);
  }
}

export function MockTrainingTrendsTable() {
  const { scene } = useScene("trainingTrendsTable", TABLE);
  const table = tableOf(scene);
  const dates = rangeDates("30", MOCK_TODAY, TRAINING_FROM);
  return (
    <AppShell
      key={scene}
      place="trends"
      title={table.title}
      back={{ label: t.table.back, target: { to: PATH } }}
      me={{ name: me.member.displayName }}
      links={shellLinks({})}
      trends={TRENDS}
    >
      <TableScreen
        table={table}
        range={t.rangeLine(strings.formatDay(dates.from), strings.formatDay(dates.to))}
        downloadLine={strings.trainingTrends.table.downloadLine}
        onDownload={NOTHING}
        onRetry={NOTHING}
      />
      <MockControls screen="trainingTrendsTable" scene={scene} path={TABLE} />
    </AppShell>
  );
}
