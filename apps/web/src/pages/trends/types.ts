import type { LocalDate } from "@fitnessflare/schema";
import type { Target } from "../../ui/AppLink";
import type { CheckInUnits, MeasurementKind, SleepStage, Vital } from "../check-in/types";
import type { NutrientSetting } from "../today/types";
import type { TrainingSectionKey, TrainingTrendsView } from "./trainingTypes";

/*
 * What Trends is given (feature spec §30; the Phase 2 plan's §7). T2.11
 * draws it from these shapes and fixtures; T2.20 fills them from
 * `GET /trends/:section`, a row a day (`fromServer.ts`). Every value is in its stored
 * unit and converted only where it is shown. A day with nothing logged has
 * no row: it is a gap, never a zero (§30.2).
 */

/** The named ranges and a custom one (§30.1). A named range ends on the phone's today. */
export const RANGES = ["7", "30", "90", "year", "all", "custom"] as const;
export type TrendRange = (typeof RANGES)[number];

/** The sections, in their fixed order (§30.2). */
export const SECTIONS = [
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
export type SectionKey = (typeof SECTIONS)[number];

/** How a section arrives: on its way, failed, or its rows. Each loads and fails alone (§30.1). */
export type Loadable<T> = "loading" | "failed" | T;

export type EnergyDay = {
  date: LocalDate;
  kcal: number;
  /** The goal the day really had; null on a day with none. */
  goalKcal: number | null;
  protein: number;
  carbs: number;
  fat: number;
  /** The day's macro goals, in grams; null with none. */
  macroGoals: { protein: number; carbs: number; fat: number } | null;
};

export type NutrientDay = { date: LocalDate; value: number; goal: number | null };
export type WaterDay = { date: LocalDate; ml: number; goalMl: number | null };
export type WeightDay = { date: LocalDate; kg: number };

/** A measurement kind's day: its mean, and its lowest and highest for a kind taken several times. */
export type MeasureDay = {
  date: LocalDate;
  mean: number;
  low: number;
  high: number;
  count: number;
  /** An estimated body fat (§22.3): drawn hollow. */
  estimated?: boolean;
};

/** A text category's day: what was written. It has a table and no chart (§30.2). */
export type TextDay = { date: LocalDate; texts: string[] };

/** Blood pressure's day: the means of its readings. */
export type PressureDay = { date: LocalDate; systolic: number; diastolic: number; count: number };

/** What can be picked under Measurements and vitals: the kinds with anything in the range. */
export type MeasureChoice =
  | { key: string; kind: "measurement"; measurement: MeasurementKind }
  | { key: string; kind: "vital"; vital: Vital };

export type MeasureRows =
  | { shape: "line"; days: MeasureDay[] }
  | { shape: "pair"; days: PressureDay[] }
  | { shape: "text"; days: TextDay[] };

/** A day woken: the total of its sessions, and its stages' minutes where a night had them. */
export type SleepDay = {
  date: LocalDate;
  minutes: number;
  stages: Record<SleepStage, number> | null;
};

/** A day's means of mood and energy, on 1 to 5; null where none was given. */
export type MoodDay = { date: LocalDate; mood: number | null; energy: number | null };

/** A fast, on the day it ended. */
export type FastRow = {
  id: string;
  date: LocalDate;
  minutes: number;
  targetMinutes: number | null;
};

export type MindfulDay = { date: LocalDate; minutes: number };

/** A section's rows in the range, and with Compare on, in the range of the same length before it. */
export type Rows<T> = { days: T[]; before: T[] | null };

export type TrendSections = {
  energy: Loadable<Rows<EnergyDay>>;
  nutrients: Loadable<Rows<NutrientDay>>;
  water: Loadable<Rows<WaterDay>>;
  /**
   * With the goal weight, in kilograms, where one is set, and the weights of
   * the six days before the range, which the smoothed line reads too (T2.8).
   */
  weight: Loadable<Rows<WeightDay> & { goalKg: number | null; leadIn?: WeightDay[] }>;
  measurements: Loadable<{ rows: MeasureRows; before: MeasureRows | null }>;
  sleep: Loadable<Rows<SleepDay>>;
  mood: Loadable<Rows<MoodDay>>;
  fasting: Loadable<Rows<FastRow>>;
  mindfulness: Loadable<Rows<MindfulDay>>;
};

/** Where Trends is and what it is showing. */
export type TrendsView = {
  /** The phone's today. */
  today: LocalDate;
  range: TrendRange;
  /** The range's first and last day. */
  from: LocalDate;
  to: LocalDate;
  compare: boolean;
  units: CheckInUnits;
  weekStart: "sunday" | "monday";
  /** The member's nutrients that can be picked, and the one picked. */
  nutrient: { options: NutrientSetting[]; picked: NutrientSetting };
  /** The kinds with anything in the range, and the one picked; null when there are none. */
  measure: { options: MeasureChoice[]; picked: MeasureChoice } | null;
  sections: TrendSections;
  /**
   * Training's four sections (feature spec §72, T3.22): drawn only when
   * given. The mock gives them now; nothing is connected before T3.23.
   */
  training?: TrainingTrendsView;
};

/** What a custom range being typed holds, and what is wrong with it. */
export type CustomRange = {
  from: string;
  to: string;
  problem: "tooLong" | "order" | "ahead" | null;
};

export type TrendsLinks = {
  /** A section's table, with the same range. */
  table: (section: SectionKey) => Target;
  /** Where a longer range is tried from "Nothing logged". */
  range: (range: TrendRange) => Target;
  /** A training section's table (T3.22). */
  trainingTable?: (section: TrainingSectionKey) => Target;
};
