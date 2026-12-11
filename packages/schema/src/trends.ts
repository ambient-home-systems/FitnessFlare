import { z } from "zod";
import { SleepStage } from "./checkin";
import { daysBetween, LocalDate } from "./dates";
import { MeasurementKind } from "./measurements";
import { NutrientKey } from "./nutrients";
import { LIMITS } from "./primitives";
import type { TransferFile } from "./transfer";

/*
 * Trends on the server (Phase 2 plan §7.2 and §7.4, feature spec §30; built
 * in T2.8). A section is one route, a range in and a row a day out; a day
 * with nothing logged has no row, a gap and never a zero (§30.2). Values are
 * in their stored units, unrounded. The phone groups days into weeks and
 * months; the server never does.
 */

/** The sections, in their fixed order (feature spec §30.2). */
export const TREND_SECTIONS = [
  "energy",
  "nutrients",
  "water",
  "weight",
  "measurements",
  "sleep",
  "mood",
  "fasting",
  "mindfulness",
] as const;
export const TrendSection = z.enum(TREND_SECTIONS);
export type TrendSection = z.infer<typeof TrendSection>;

/**
 * The file of this app's own CSV format a section's "Download CSV" saves
 * (§30.5). Energy and nutrients are both read from the diary, so both save it.
 */
export const TREND_FILES = {
  energy: "diary",
  nutrients: "diary",
  water: "water",
  weight: "weight",
  measurements: "measurements",
  sleep: "sleep",
  mood: "mood",
  fasting: "fasts",
  mindfulness: "mindfulness",
} as const satisfies Record<TrendSection, TransferFile>;

/** A download's name: what and when, `fitnessflare-energy-2026-11-11-to-2026-12-10.csv` (§30.5). */
export function trendFileName(section: TrendSection, from: LocalDate, to: LocalDate): string {
  return `fitnessflare-${section}-${from}-to-${to}.csv`;
}

/** Days from `from` to `to`, both included. */
export function rangeDays(from: LocalDate, to: LocalDate): number {
  return daysBetween(from, to) + 1;
}

const rangeShape = { from: LocalDate, to: LocalDate };

/** A range's two days: in order, and at most ten years (§30.1). */
function checkRange(range: { from: string; to: string }, ctx: z.RefinementCtx) {
  if (range.to < range.from) {
    ctx.addIssue({ code: "custom", message: "Ends before it starts", path: ["to"] });
  } else if (rangeDays(range.from as LocalDate, range.to as LocalDate) > LIMITS.trendRangeDays) {
    ctx.addIssue({ code: "custom", message: "At most ten years", path: ["to"] });
  }
}

/** `?from&to` of a section and of its download. */
export const TrendRangeQuery = z.object(rangeShape).strict().superRefine(checkRange);
export type TrendRangeQuery = z.infer<typeof TrendRangeQuery>;

/** `?from&to&nutrient`: the nutrient picked, built in or the member's own (§30.2). */
export const TrendNutrientQuery = z
  .object({ ...rangeShape, nutrient: NutrientKey })
  .strict()
  .superRefine(checkRange);
export type TrendNutrientQuery = z.infer<typeof TrendNutrientQuery>;

/**
 * `?from&to&kind`: the kind picked, or none for the first with anything in
 * the range. The download takes it too, and holds every kind without it.
 */
export const TrendMeasurementQuery = z
  .object({ ...rangeShape, kind: MeasurementKind.optional() })
  .strict()
  .superRefine(checkRange);
export type TrendMeasurementQuery = z.infer<typeof TrendMeasurementQuery>;

/** `GET /trends`: the member's first day with a row of any kind, where "All" starts (§30.1). */
export const TrendsStartResponse = z.object({ first: LocalDate.nullable() });
export type TrendsStartResponse = z.infer<typeof TrendsStartResponse>;

const Macros = z.object({ protein: z.number(), carbs: z.number(), fat: z.number() });

/** A day of food: what it came to, and the goal it really had (the day view's `goal`). */
export const EnergyTrendDay = z.object({
  date: LocalDate,
  kcal: z.number(),
  protein: z.number(),
  carbs: z.number(),
  fat: z.number(),
  /** The day's energy target; null on a day with none. */
  goalKcal: z.number().nullable(),
  /** The day's macro goals in grams; null with none. */
  macroGoals: Macros.nullable(),
});
export type EnergyTrendDay = z.infer<typeof EnergyTrendDay>;
export const EnergyTrendResponse = z.object({ days: z.array(EnergyTrendDay) });
export type EnergyTrendResponse = z.infer<typeof EnergyTrendResponse>;

/** One nutrient's day, on days where an entry states it, against the day's goal for it. */
export const NutrientTrendDay = z.object({
  date: LocalDate,
  value: z.number(),
  goal: z.number().nullable(),
});
export type NutrientTrendDay = z.infer<typeof NutrientTrendDay>;
export const NutrientTrendResponse = z.object({
  nutrient: NutrientKey,
  days: z.array(NutrientTrendDay),
});
export type NutrientTrendResponse = z.infer<typeof NutrientTrendResponse>;

export const WaterTrendDay = z.object({
  date: LocalDate,
  ml: z.number(),
  goalMl: z.number().nullable(),
});
export type WaterTrendDay = z.infer<typeof WaterTrendDay>;
export const WaterTrendResponse = z.object({ days: z.array(WaterTrendDay) });
export type WaterTrendResponse = z.infer<typeof WaterTrendResponse>;

export const WeightTrendDay = z.object({ date: LocalDate, kg: z.number() });
export type WeightTrendDay = z.infer<typeof WeightTrendDay>;
/**
 * The weights in the range, and the goal weight of the profile in force on
 * its last day. `before` holds the weights of the six days before the range,
 * so the smoothed line's first days are the mean of seven days too (§30.2).
 */
export const WeightTrendResponse = z.object({
  days: z.array(WeightTrendDay),
  leadIn: z.array(WeightTrendDay),
  goalKg: z.number().nullable(),
});
export type WeightTrendResponse = z.infer<typeof WeightTrendResponse>;

/** A kind's day: its mean, lowest, highest and how many; `estimated` when a body fat was estimated. */
export const MeasureTrendDay = z.object({
  date: LocalDate,
  mean: z.number(),
  low: z.number(),
  high: z.number(),
  count: z.number().int(),
  estimated: z.boolean(),
});
export type MeasureTrendDay = z.infer<typeof MeasureTrendDay>;

/** Blood pressure's day: the means of its readings. */
export const PressureTrendDay = z.object({
  date: LocalDate,
  systolic: z.number(),
  diastolic: z.number(),
  count: z.number().int(),
});
export type PressureTrendDay = z.infer<typeof PressureTrendDay>;

/** A text category's day: what was written, the earliest first. */
export const TextTrendDay = z.object({ date: LocalDate, texts: z.array(z.string()) });
export type TextTrendDay = z.infer<typeof TextTrendDay>;

export const MeasureTrendRows = z.discriminatedUnion("shape", [
  z.object({ shape: z.literal("line"), days: z.array(MeasureTrendDay) }),
  z.object({ shape: z.literal("pair"), days: z.array(PressureTrendDay) }),
  z.object({ shape: z.literal("text"), days: z.array(TextTrendDay) }),
]);
export type MeasureTrendRows = z.infer<typeof MeasureTrendRows>;

/**
 * The kinds with anything in the range, built-in ones in their list's order
 * and then the member's categories in theirs; the kind read, and its rows.
 * With nothing in the range, `kind` and `rows` are null.
 */
export const MeasurementTrendResponse = z.object({
  kinds: z.array(MeasurementKind),
  kind: MeasurementKind.nullable(),
  rows: MeasureTrendRows.nullable(),
});
export type MeasurementTrendResponse = z.infer<typeof MeasurementTrendResponse>;

/** A day woken: its sessions' total, and their stages' minutes where a night has them. */
export const SleepTrendDay = z.object({
  date: LocalDate,
  minutes: z.number(),
  stages: z.record(SleepStage, z.number()).nullable(),
});
export type SleepTrendDay = z.infer<typeof SleepTrendDay>;
export const SleepTrendResponse = z.object({ days: z.array(SleepTrendDay) });
export type SleepTrendResponse = z.infer<typeof SleepTrendResponse>;

/** A day's means of mood and energy, 1 to 5; null where none was given that day. */
export const MoodTrendDay = z.object({
  date: LocalDate,
  mood: z.number().nullable(),
  energy: z.number().nullable(),
});
export type MoodTrendDay = z.infer<typeof MoodTrendDay>;
export const MoodTrendResponse = z.object({ days: z.array(MoodTrendDay) });
export type MoodTrendResponse = z.infer<typeof MoodTrendResponse>;

/** An ended fast, on the day it ended in the member's time zone, against its target. */
export const FastTrendRow = z.object({
  id: z.string(),
  date: LocalDate,
  minutes: z.number(),
  targetMinutes: z.number().nullable(),
});
export type FastTrendRow = z.infer<typeof FastTrendRow>;
export const FastingTrendResponse = z.object({ days: z.array(FastTrendRow) });
export type FastingTrendResponse = z.infer<typeof FastingTrendResponse>;

export const MindfulTrendDay = z.object({ date: LocalDate, minutes: z.number() });
export type MindfulTrendDay = z.infer<typeof MindfulTrendDay>;
export const MindfulnessTrendResponse = z.object({ days: z.array(MindfulTrendDay) });
export type MindfulnessTrendResponse = z.infer<typeof MindfulnessTrendResponse>;
