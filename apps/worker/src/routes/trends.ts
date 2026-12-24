import {
  csvRecord,
  type DistanceTrendResponse,
  type EnergyTrendResponse,
  type FastingTrendResponse,
  type FormatFile,
  type MindfulnessTrendResponse,
  type MoodTrendResponse,
  type NutrientTrendResponse,
  type SleepTrendResponse,
  type StrengthTrendResponse,
  TRAINING_TREND_FILES,
  TREND_FILES,
  type TrainingDaysTrendResponse,
  type TrainingFile,
  type TrainingTrendSection,
  TrendDistanceQuery,
  TrendMeasurementQuery,
  TrendNutrientQuery,
  TrendRangeQuery,
  type TrendSection,
  TrendStrengthQuery,
  type TrendsStartResponse,
  TrendTrainingDaysCsvQuery,
  trainingTrendFileName,
  transferHeader,
  trendFileName,
  type WaterTrendResponse,
  writeRow,
  type ZonesTrendResponse,
} from "@fitnessflare/schema";
import { Hono } from "hono";
import type { AppEnv } from "../auth/types";
import {
  activityFileRows,
  distanceTrend,
  energyTrend,
  fastingTrend,
  firstTrendDay,
  measurementTrend,
  mindfulnessTrend,
  moodTrend,
  nutrientKnown,
  nutrientTrend,
  type Scope,
  sleepTrend,
  strengthTrend,
  TRANSFER_TABLES,
  trainingDaysTrend,
  transferRows,
  waterTrend,
  weightTrend,
  workoutFileRows,
  zonesTrend,
} from "../data";
import { errorBody, queryParams } from "../http";
import { profileRoute } from "./profiles";

// Trends (T2.8; Phase 2 plan §7.2 and §7.4, feature spec §30): a route a
// section, a range in and a row a day out, and each section's CSV download
// in this app's own format. Each reads the member's own rows only; the
// phone groups the days into weeks and months, and is not given a saved copy
// (Trends needs a connection in Phase 2).

/**
 * A section's download: the header, then a line a row as the rows are read,
 * a page at a time, so ten years are never held at once (§7.4). Its name
 * says what and when (feature spec §30.5).
 */
function download(
  scope: Scope,
  section: TrendSection,
  query: { from: string; to: string; kind?: string },
): Response {
  const file = TREND_FILES[section];
  const rows = transferRows(scope, file, query.from, query.to, query.kind);
  return csvResponse(file, rows, trendFileName(section, query.from, query.to));
}

/**
 * A training section's download (T3.19, feature spec §72): the workouts or
 * activities of the range, a page at a time, as the others are.
 */
function trainingDownload(
  scope: Scope,
  section: TrainingTrendSection,
  file: TrainingFile,
  query: { from: string; to: string },
): Response {
  const rows =
    file === "workouts"
      ? workoutFileRows(scope, query.from, query.to)
      : activityFileRows(scope, query.from, query.to);
  return csvResponse(file, rows, trainingTrendFileName(section, file, query.from, query.to));
}

/** A file of this app's own format as a streamed attachment: the header, then a line a row. */
function csvResponse(file: FormatFile, rows: AsyncGenerator<unknown>, name: string): Response {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode(csvRecord(transferHeader(file))));
    },
    async pull(controller) {
      const next = await rows.next();
      if (next.done) {
        controller.close();
        return;
      }
      // Cast: the rows are the file's own; `writeRow()` is typed by the file.
      controller.enqueue(encoder.encode(csvRecord(writeRow(file, next.value as never))));
    },
    async cancel() {
      await rows.return(undefined);
    },
  });
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

/** `/api/v1/profiles/:profileId/trends`. */
export const trendRoutes = new Hono<AppEnv>()
  // Where "All" starts: the first day with a row of any kind (§30.1).
  .get("/", profileRoute("diary_entries", "read"), async (c) => {
    const body: TrendsStartResponse = { first: await firstTrendDay(c.get("scope")) };
    return c.json(body);
  })
  .get(
    "/energy",
    profileRoute("diary_entries", "read"),
    queryParams(TrendRangeQuery),
    async (c) => {
      const { from, to } = c.req.valid("query");
      const body: EnergyTrendResponse = { days: await energyTrend(c.get("scope"), from, to) };
      return c.json(body);
    },
  )
  .get(
    "/nutrients",
    profileRoute("diary_entries", "read"),
    queryParams(TrendNutrientQuery),
    async (c) => {
      const { from, to, nutrient } = c.req.valid("query");
      const scope = c.get("scope");
      if (!(await nutrientKnown(scope, nutrient))) {
        return c.json(errorBody("unknown_nutrient", "That nutrient is not one of yours"), 422);
      }
      const body: NutrientTrendResponse = {
        nutrient,
        days: await nutrientTrend(scope, from, to, nutrient),
      };
      return c.json(body);
    },
  )
  .get("/water", profileRoute("water_entries", "read"), queryParams(TrendRangeQuery), async (c) => {
    const { from, to } = c.req.valid("query");
    const body: WaterTrendResponse = { days: await waterTrend(c.get("scope"), from, to) };
    return c.json(body);
  })
  .get(
    "/weight",
    profileRoute("weight_entries", "read"),
    queryParams(TrendRangeQuery),
    async (c) => {
      const { from, to } = c.req.valid("query");
      return c.json(await weightTrend(c.get("scope"), from, to));
    },
  )
  .get(
    "/measurements",
    profileRoute("measurements", "read"),
    queryParams(TrendMeasurementQuery),
    async (c) => {
      const { from, to, kind } = c.req.valid("query");
      const body = await measurementTrend(c.get("scope"), from, to, kind);
      if (kind !== undefined && body.rows === null) {
        return c.json(errorBody("unknown_kind", "That is not one of your measurements"), 422);
      }
      return c.json(body);
    },
  )
  .get(
    "/sleep",
    profileRoute("sleep_sessions", "read"),
    queryParams(TrendRangeQuery),
    async (c) => {
      const { from, to } = c.req.valid("query");
      const body: SleepTrendResponse = { days: await sleepTrend(c.get("scope"), from, to) };
      return c.json(body);
    },
  )
  .get("/mood", profileRoute("mood_entries", "read"), queryParams(TrendRangeQuery), async (c) => {
    const { from, to } = c.req.valid("query");
    const body: MoodTrendResponse = { days: await moodTrend(c.get("scope"), from, to) };
    return c.json(body);
  })
  .get("/fasting", profileRoute("fasts", "read"), queryParams(TrendRangeQuery), async (c) => {
    const { from, to } = c.req.valid("query");
    const zone = c.get("actor").member.timeZone;
    const body: FastingTrendResponse = {
      days: await fastingTrend(c.get("scope"), from, to, zone),
    };
    return c.json(body);
  })
  .get(
    "/mindfulness",
    profileRoute("mindful_sessions", "read"),
    queryParams(TrendRangeQuery),
    async (c) => {
      const { from, to } = c.req.valid("query");
      const body: MindfulnessTrendResponse = {
        days: await mindfulnessTrend(c.get("scope"), from, to),
      };
      return c.json(body);
    },
  )
  // Training's sections (T3.19, feature spec §72).
  .get(
    "/training-days",
    profileRoute("workouts", "read"),
    queryParams(TrendRangeQuery),
    async (c) => {
      const { from, to } = c.req.valid("query");
      const body: TrainingDaysTrendResponse = {
        days: await trainingDaysTrend(c.get("scope"), from, to),
      };
      return c.json(body);
    },
  )
  .get(
    "/strength",
    profileRoute("workouts", "read"),
    queryParams(TrendStrengthQuery),
    async (c) => {
      const { from, to, exercise } = c.req.valid("query");
      const body: StrengthTrendResponse = await strengthTrend(c.get("scope"), from, to, exercise);
      return c.json(body);
    },
  )
  .get(
    "/distance",
    profileRoute("activities", "read"),
    queryParams(TrendDistanceQuery),
    async (c) => {
      const { from, to, sport } = c.req.valid("query");
      const body: DistanceTrendResponse = await distanceTrend(c.get("scope"), from, to, sport);
      return c.json(body);
    },
  )
  .get("/zones", profileRoute("activities", "read"), queryParams(TrendRangeQuery), async (c) => {
    const { from, to } = c.req.valid("query");
    const body: ZonesTrendResponse = { days: await zonesTrend(c.get("scope"), from, to) };
    return c.json(body);
  })
  // The downloads, one a section (feature spec §30.5).
  .get(
    "/energy/csv",
    profileRoute(TRANSFER_TABLES.diary, "read"),
    queryParams(TrendRangeQuery),
    (c) => download(c.get("scope"), "energy", c.req.valid("query")),
  )
  .get(
    "/nutrients/csv",
    profileRoute(TRANSFER_TABLES.diary, "read"),
    queryParams(TrendRangeQuery),
    (c) => download(c.get("scope"), "nutrients", c.req.valid("query")),
  )
  .get(
    "/water/csv",
    profileRoute(TRANSFER_TABLES.water, "read"),
    queryParams(TrendRangeQuery),
    (c) => download(c.get("scope"), "water", c.req.valid("query")),
  )
  .get(
    "/weight/csv",
    profileRoute(TRANSFER_TABLES.weight, "read"),
    queryParams(TrendRangeQuery),
    (c) => download(c.get("scope"), "weight", c.req.valid("query")),
  )
  .get(
    "/measurements/csv",
    profileRoute(TRANSFER_TABLES.measurements, "read"),
    queryParams(TrendMeasurementQuery),
    (c) => download(c.get("scope"), "measurements", c.req.valid("query")),
  )
  .get(
    "/sleep/csv",
    profileRoute(TRANSFER_TABLES.sleep, "read"),
    queryParams(TrendRangeQuery),
    (c) => download(c.get("scope"), "sleep", c.req.valid("query")),
  )
  .get("/mood/csv", profileRoute(TRANSFER_TABLES.mood, "read"), queryParams(TrendRangeQuery), (c) =>
    download(c.get("scope"), "mood", c.req.valid("query")),
  )
  .get(
    "/fasting/csv",
    profileRoute(TRANSFER_TABLES.fasts, "read"),
    queryParams(TrendRangeQuery),
    (c) => download(c.get("scope"), "fasting", c.req.valid("query")),
  )
  .get(
    "/mindfulness/csv",
    profileRoute(TRANSFER_TABLES.mindfulness, "read"),
    queryParams(TrendRangeQuery),
    (c) => download(c.get("scope"), "mindfulness", c.req.valid("query")),
  )
  // Training's downloads (§72): Training days either file, the workouts unless `?file` says.
  .get(
    "/training-days/csv",
    profileRoute("workouts", "read"),
    queryParams(TrendTrainingDaysCsvQuery),
    (c) => {
      const query = c.req.valid("query");
      const file = query.file ?? TRAINING_TREND_FILES.trainingDays[0];
      return trainingDownload(c.get("scope"), "trainingDays", file, query);
    },
  )
  .get("/strength/csv", profileRoute("workouts", "read"), queryParams(TrendRangeQuery), (c) =>
    trainingDownload(c.get("scope"), "strength", "workouts", c.req.valid("query")),
  )
  .get("/distance/csv", profileRoute("activities", "read"), queryParams(TrendRangeQuery), (c) =>
    trainingDownload(c.get("scope"), "distance", "activities", c.req.valid("query")),
  )
  .get("/zones/csv", profileRoute("activities", "read"), queryParams(TrendRangeQuery), (c) =>
    trainingDownload(c.get("scope"), "zones", "activities", c.req.valid("query")),
  );
