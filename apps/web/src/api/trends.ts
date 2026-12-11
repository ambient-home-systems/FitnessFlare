import {
  EnergyTrendResponse,
  FastingTrendResponse,
  type LocalDate,
  MeasurementTrendResponse,
  MindfulnessTrendResponse,
  MoodTrendResponse,
  NutrientTrendResponse,
  SleepTrendResponse,
  type TrendSection,
  TrendsStartResponse,
  WaterTrendResponse,
  WeightTrendResponse,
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
