import {
  DEFAULT_SETTINGS,
  type LocalDate,
  type MeResponse,
  TRAINING_TREND_FILES,
  TRAINING_TREND_PATHS,
  TRAINING_TREND_SECTIONS,
  type TrainingFile,
  type TrainingTrendSection,
  type TrendSection,
  TrendSection as TrendSectionSchema,
  trainingTrendFileName,
} from "@fitnessflare/schema";
import { useState } from "react";
import { useCategories } from "../../api/checkIn";
import { useCustomNutrients } from "../../api/foods";
import { useSettings } from "../../api/today";
import { downloadTrainingTrend, downloadTrend, type TrendAnswer, useTrend } from "../../api/trends";
import { useOnline } from "../../api/useOnline";
import { SignedInFrame } from "../../shell/SignedInFrame";
import { strings } from "../../strings";
import { checkInUnits } from "../check-in/fromServer";
import { NotFoundPage } from "../NotFoundPage";
import { useToday } from "../today/useToday";
import { measureChoiceOf, nutrientOptions, serverKindOf } from "./fromServer";
import { saveFile } from "./saveFile";
import { searchOf, stateOf, type TrendsSearch } from "./state";
import { TableScreen } from "./TableScreen";
import { datesOf } from "./TrendsPage";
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
} from "./tables";
import { distanceTable, strengthTable, trainingDaysTable, zonesTable } from "./trainingTables";
import type { DistanceRow, StrengthDay, TrainingDay, ZoneDay } from "./trainingTypes";
import { csvName } from "./trends";
import type { MeasureRows, Rows } from "./types";
import { useTrainingTrends } from "./useTraining";

const t = strings.trends;

type Context = Parameters<typeof energyTable>[1];

/** A section's answer as its table (§30.5): a row a day, the newest first. */
function tableOf(
  section: TrendSection,
  answer: TrendAnswer<TrendSection>,
  ctx: Context,
  picks: {
    nutrient: ReturnType<typeof nutrientOptions>[number] | undefined;
    categories: Parameters<typeof measureChoiceOf>[1];
  },
): TableModel {
  switch (section) {
    case "energy":
      return energyTable((answer as TrendAnswer<"energy">).days, ctx);
    case "nutrients": {
      const days = (answer as TrendAnswer<"nutrients">).days;
      return picks.nutrient ? nutrientTable(days, picks.nutrient, ctx) : emptyTable(section, ctx);
    }
    case "water":
      return waterTable((answer as TrendAnswer<"water">).days, ctx);
    case "weight": {
      const weight = answer as TrendAnswer<"weight">;
      return weightTable(weight.days, ctx, weight.leadIn);
    }
    case "measurements": {
      const measures = answer as TrendAnswer<"measurements">;
      const choice = measures.kind ? measureChoiceOf(measures.kind, picks.categories) : null;
      return choice && measures.rows
        ? measureTable(measures.rows as MeasureRows, choice, ctx)
        : emptyTable(section, ctx);
    }
    case "sleep":
      return sleepTable((answer as TrendAnswer<"sleep">).days, ctx);
    case "mood":
      return moodTable((answer as TrendAnswer<"mood">).days, ctx);
    case "fasting":
      return fastingTable((answer as TrendAnswer<"fasting">).days, ctx);
    case "mindfulness":
      return mindfulTable((answer as TrendAnswer<"mindfulness">).days, ctx);
  }
}

/** A table with nothing in the range: the screen says so. */
function emptyTable(section: TrendSection, ctx: Context): TableModel {
  return {
    title: t.sections[section],
    columns: [t.table.date],
    rows: [],
    foot: null,
    csv: csvName(section, ctx.from, ctx.to),
  };
}

function TableContent({
  me,
  section,
  search,
}: {
  me: MeResponse;
  section: TrendSection;
  search: TrendsSearch;
}) {
  const profileId = me.member.id;
  const today = useToday();
  const online = useOnline();
  const state = stateOf(profileId, search);
  const settings = useSettings(profileId);
  const custom = useCustomNutrients(profileId);
  const categories = useCategories(profileId);
  const [downloading, setDownloading] = useState(false);
  const [problem, setProblem] = useState(false);

  // The table's address always names its days; "All" was worked out on Trends.
  const dates =
    search.from && search.to
      ? { from: search.from as LocalDate, to: search.to as LocalDate }
      : (datesOf({ ...state, range: state.range === "all" ? "30" : state.range }, today, null) ?? {
          from: today,
          to: today,
        });
  const memberSettings = settings.data?.settings ?? DEFAULT_SETTINGS;
  const options = nutrientOptions(memberSettings, custom.data?.nutrients ?? []);
  const nutrient = options.find((n) => n.key === state.nutrient) ?? options[0];
  const kind =
    section === "measurements" && state.measure ? serverKindOf(state.measure) : undefined;
  const settled = (part: { isSuccess: boolean; isError: boolean }) =>
    part.isSuccess || part.isError;
  const needs =
    section === "nutrients"
      ? settled(settings) && settled(custom)
      : section === "measurements"
        ? settled(categories)
        : true;
  const answer = useTrend(
    profileId,
    section,
    {
      ...dates,
      ...(section === "nutrients" && nutrient ? { nutrient: nutrient.key } : {}),
      ...(kind ? { kind } : {}),
    },
    online && needs,
  );
  const ctx: Context = {
    range: state.range,
    from: dates.from,
    to: dates.to,
    units: checkInUnits(memberSettings),
    weekStart: memberSettings.weekStart,
    compare: false,
  };
  const table: TableModel | "loading" | "failed" = answer.data
    ? tableOf(section, answer.data, ctx, {
        nutrient,
        categories: categories.data?.categories ?? [],
      })
    : answer.isError || (!online && !answer.data)
      ? "failed"
      : "loading";

  const onDownload = async () => {
    setDownloading(true);
    setProblem(false);
    try {
      const file = await downloadTrend(profileId, section, { ...dates, kind });
      saveFile(file, csvName(section, dates.from, dates.to));
    } catch {
      setProblem(true);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <TableScreen
      table={table}
      range={t.rangeLine(strings.formatDay(dates.from), strings.formatDay(dates.to))}
      offline={!online}
      downloading={downloading}
      downloadProblem={problem}
      onDownload={() => void onDownload()}
      onRetry={() => void answer.refetch()}
    />
  );
}

/** A section's table (T2.20): `/trends/:section`, with the range and pick Trends had. */
export function TablePage({ section, search }: { section: string; search: TrendsSearch }) {
  const training = TRAINING_TREND_SECTIONS.find((key) => TRAINING_TREND_PATHS[key] === section);
  if (training) return <TrainingTablePage section={training} search={search} />;
  const parsed = TrendSectionSchema.safeParse(section);
  if (!parsed.success) return <NotFoundPage />;
  const name = t.sections[parsed.data];
  return (
    <SignedInFrame
      place="trends"
      title={name}
      back={{ label: t.table.back, target: { to: "/trends", search: tableBack(search) } }}
    >
      {(me) => <TableContent me={me} section={parsed.data} search={search} />}
    </SignedInFrame>
  );
}

// Training's tables (T3.25, feature spec §72): their downloads are training's own files.

function TrainingTableContent({
  me,
  section,
  search,
}: {
  me: MeResponse;
  section: TrainingTrendSection;
  search: TrendsSearch;
}) {
  const profileId = me.member.id;
  const today = useToday();
  const online = useOnline();
  const state = stateOf(profileId, search);
  const settings = useSettings(profileId);
  const [downloading, setDownloading] = useState(false);
  const [problem, setProblem] = useState(false);
  const dates =
    search.from && search.to
      ? { from: search.from as LocalDate, to: search.to as LocalDate }
      : (datesOf({ ...state, range: state.range === "all" ? "30" : state.range }, today, null) ?? {
          from: today,
          to: today,
        });
  const memberSettings = settings.data?.settings ?? DEFAULT_SETTINGS;
  const training = useTrainingTrends({
    profileId,
    timeZone: me.member.timeZone,
    settings: memberSettings,
    dates,
    earlier: null,
    sport: state.sport,
    exercise: state.exercise,
    first: true,
    enabled: online && (settings.isSuccess || settings.isError),
    only: section,
  });
  const ctx: Context = {
    range: state.range,
    from: dates.from,
    to: dates.to,
    units: checkInUnits(memberSettings),
    weekStart: memberSettings.weekStart,
    compare: false,
  };
  const view = training.view;
  const part = view.sections[section];
  const table: TableModel | "loading" | "failed" =
    part === "failed" || (!online && part === "loading")
      ? "failed"
      : part === "loading"
        ? "loading"
        : section === "trainingDays"
          ? trainingDaysTable((part as Rows<TrainingDay>).days, ctx)
          : section === "strength"
            ? strengthTable((part as Rows<StrengthDay>).days, view, ctx)
            : section === "distance"
              ? distanceTable((part as Rows<DistanceRow>).days, view, ctx)
              : zonesTable((part as Rows<ZoneDay>).days, ctx);

  const onDownload = async (key?: string) => {
    const files = TRAINING_TREND_FILES[section] as readonly TrainingFile[];
    const file = files.find((f) => f === key) ?? (files[0] as TrainingFile);
    setDownloading(true);
    setProblem(false);
    try {
      const saved = await downloadTrainingTrend(profileId, section, dates, file);
      saveFile(saved, trainingTrendFileName(section, file, dates.from, dates.to));
    } catch {
      setProblem(true);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <TableScreen
      table={table}
      range={t.rangeLine(strings.formatDay(dates.from), strings.formatDay(dates.to))}
      offline={!online}
      downloading={downloading}
      downloadProblem={problem}
      downloadLine={strings.trainingTrends.table.downloadLine}
      onDownload={(key) => void onDownload(key)}
      onRetry={() => training.retry(section)}
    />
  );
}

function TrainingTablePage({
  section,
  search,
}: {
  section: TrainingTrendSection;
  search: TrendsSearch;
}) {
  return (
    <SignedInFrame
      place="trends"
      title={strings.trainingTrends.sections[section]}
      back={{ label: t.table.back, target: { to: "/trends", search: tableBack(search) } }}
    >
      {(me) => <TrainingTableContent me={me} section={section} search={search} />}
    </SignedInFrame>
  );
}

/** Back to Trends on the range the table came from. */
function tableBack(search: TrendsSearch): Record<string, string> {
  if (!search.range) return {};
  const state = stateOf("", search);
  return searchOf(state);
}
