import {
  DistanceTrendResponse,
  EnergyTrendResponse,
  FastingTrendResponse,
  type LocalDate,
  MeasurementTrendResponse,
  MindfulnessTrendResponse,
  MoodTrendResponse,
  NutrientTrendResponse,
  SleepTrendResponse,
  StrengthTrendResponse,
  TRAINING_TREND_PATHS,
  TrainingDaysTrendResponse,
  type TrainingFile,
  type TrainingTrendSection,
  type TrendSection,
  TrendsStartResponse,
  WaterTrendResponse,
  WeightTrendResponse,
  ZonesTrendResponse,
} from "@fitnessflare/schema";
import { keepPreviousData, queryOptions, useQuery } from "@tanstack/react-query";
import type { z } from "zod";
import { api, download } from "./client";
import { keys } from "./queries";

/*
 * What Trends asks of the API (T2.20): a section's rows a day over a range,
 * `GET /trends/:section?from&to`, and its CSV. Every path names the
 * signed-in member's own profile, and every key begins with their ID.
 * Trends is not kept on the phone in Phase 2 (the plan's §7.2), so
 * `trends` is not among `KEPT_KINDS`.
 */

const base = (profileId: string) => `/profiles/${encodeURIComponent(profileId)}/trends`;

/** Each section's answer, as the shared package checks it. */
const SCHEMAS = {
  energy: EnergyTrendResponse,
  nutrients: NutrientTrendResponse,
  water: WaterTrendResponse,
  weight: WeightTrendResponse,
  measurements: MeasurementTrendResponse,
  sleep: SleepTrendResponse,
  mood: MoodTrendResponse,
  fasting: FastingTrendResponse,
  mindfulness: MindfulnessTrendResponse,
} as const satisfies Record<TrendSection, z.ZodType>;

export type TrendAnswer<S extends TrendSection> = z.output<(typeof SCHEMAS)[S]>;

/** A range, and what a section with a picker is asked for: a nutrient, or a measurement kind. */
export type TrendAsk = { from: LocalDate; to: LocalDate; nutrient?: string; kind?: string };

function query(ask: TrendAsk): string {
  const search = new URLSearchParams({ from: ask.from, to: ask.to });
  if (ask.nutrient) search.set("nutrient", ask.nutrient);
  if (ask.kind) search.set("kind", ask.kind);
  return search.toString();
}

/** The member's first day with anything logged, where "All" starts (§30.1). */
export function useTrendsStart(profileId: string, enabled = true) {
  return useQuery({
    queryKey: keys.trendsStart(profileId),
    queryFn: ({ signal }) => api(base(profileId), { schema: TrendsStartResponse, signal }),
    enabled,
  });
}

export function trendQuery<S extends TrendSection>(profileId: string, section: S, ask: TrendAsk) {
  return queryOptions({
    queryKey: keys.trend(profileId, section, ask.from, ask.to, ask.nutrient ?? ask.kind ?? ""),
    queryFn: ({ signal }) =>
      api(`${base(profileId)}/${section}?${query(ask)}`, {
        schema: SCHEMAS[section] as unknown as z.ZodType<TrendAnswer<S>>,
        signal,
      }) as Promise<TrendAnswer<S>>,
  });
}

/**
 * One section over a range. Changing the range keeps the last answer on
 * screen until the new one arrives (§30.1: never blank between two ranges);
 * `isPlaceholderData` says it is the old one.
 */
export function useTrend<S extends TrendSection>(
  profileId: string,
  section: S,
  ask: TrendAsk,
  enabled = true,
) {
  return useQuery({
    ...trendQuery(profileId, section, ask),
    enabled,
    placeholderData: keepPreviousData,
  });
}

/** A section's file for a range, in this app's own CSV format (§30.5). */
export function downloadTrend(profileId: string, section: TrendSection, ask: TrendAsk) {
  // Nutrients saves the diary's file whatever is picked; only measurements takes its kind.
  const { nutrient: _nutrient, ...rest } = ask;
  return download(`${base(profileId)}/${section}/csv?${query(rest)}`);
}

// Training's four sections (T3.25, on T3.19's routes): not kept on the phone either.

const TRAINING_SCHEMAS = {
  trainingDays: TrainingDaysTrendResponse,
  strength: StrengthTrendResponse,
  distance: DistanceTrendResponse,
  zones: ZonesTrendResponse,
} as const satisfies Record<TrainingTrendSection, z.ZodType>;

export type TrainingTrendAnswer<S extends TrainingTrendSection> = z.output<
  (typeof TRAINING_SCHEMAS)[S]
>;

/** A range, and what Strength or Distance is asked for: an exercise, or a sport. */
export type TrainingTrendAsk = {
  from: LocalDate;
  to: LocalDate;
  exercise?: string;
  sport?: string;
};

function trainingQuery(ask: TrainingTrendAsk, file?: TrainingFile): string {
  const search = new URLSearchParams({ from: ask.from, to: ask.to });
  if (ask.exercise) search.set("exercise", ask.exercise);
  if (ask.sport) search.set("sport", ask.sport);
  if (file) search.set("file", file);
  return search.toString();
}

/** One of Training's sections over a range, keeping the last answer while a new range loads. */
export function useTrainingTrend<S extends TrainingTrendSection>(
  profileId: string,
  section: S,
  ask: TrainingTrendAsk,
  enabled = true,
) {
  return useQuery({
    queryKey: keys.trend(profileId, section, ask.from, ask.to, ask.exercise ?? ask.sport ?? ""),
    queryFn: ({ signal }) =>
      api(`${base(profileId)}/${TRAINING_TREND_PATHS[section]}?${trainingQuery(ask)}`, {
        schema: TRAINING_SCHEMAS[section] as unknown as z.ZodType<TrainingTrendAnswer<S>>,
        signal,
      }) as Promise<TrainingTrendAnswer<S>>,
    enabled,
    placeholderData: keepPreviousData,
  });
}

/** A training section's download: training's own file of this app's format (§72). */
export function downloadTrainingTrend(
  profileId: string,
  section: TrainingTrendSection,
  ask: { from: LocalDate; to: LocalDate },
  file?: TrainingFile,
) {
  return download(
    `${base(profileId)}/${TRAINING_TREND_PATHS[section]}/csv?${trainingQuery(ask, file)}`,
  );
}
