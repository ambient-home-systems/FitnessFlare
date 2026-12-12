import {
  CalculationDayResponse,
  CalculationSettingsResponse,
  type CreateWeightEntryRequest,
  GoalPresetResponse,
  GoalPresetsResponse,
  GoalResponse,
  type LocalDate,
  ProfileResponse,
  type PutCalculationSettingsRequest,
  type PutDayGoalRequest,
  type PutGoalPresetRequest,
  type PutGoalRequest,
  type PutProfileRequest,
  type PutWeeklyPlanRequest,
  WeeklyPlanResponse,
  WeightEntriesResponse,
  WeightEntryResponse,
} from "@fitnessflare/schema";
import { useQuery } from "@tanstack/react-query";
import { api } from "./client";
import { keys } from "./queries";

/*
 * What Goals, calculation settings and the first-run profile ask of the API
 * (T1.19). Everything is dated: each read names the day it is for, the
 * phone's today, and each save names the day it applies from. Every path
 * names the signed-in member's own profile, and every key begins with it.
 */

const base = (profileId: string) => `/profiles/${encodeURIComponent(profileId)}`;

/** The earliest day a weight is looked for: the latest on or before a day is the one the target uses. */
const EARLIEST = "1900-01-01";

/** The presets as they are on a day. */
export function usePresets(profileId: string, date: LocalDate) {
  return useQuery({
    queryKey: keys.presets(profileId, date),
    queryFn: ({ signal }) =>
      api(`${base(profileId)}/goal-presets?date=${date}`, { schema: GoalPresetsResponse, signal }),
  });
}

/** The weekly plan in force on a day, or null before one is saved. */
export function usePlan(profileId: string, date: LocalDate) {
  return useQuery({
    queryKey: keys.plan(profileId, date),
    queryFn: ({ signal }) =>
      api(`${base(profileId)}/weekly-plan?date=${date}`, { schema: WeeklyPlanResponse, signal }),
  });
}

/** The calculation settings in force on a day, or null for a new member's. */
export function useCalculation(profileId: string, date: LocalDate) {
  return useQuery({
    queryKey: keys.calculation(profileId, date),
    queryFn: ({ signal }) =>
      api(`${base(profileId)}/calculation-settings?date=${date}`, {
        schema: CalculationDayResponse,
        signal,
      }),
  });
}

/** The profile in force on a day, or null before one is saved. */
export function useProfile(profileId: string, date: LocalDate) {
  return useQuery({
    queryKey: keys.profile(profileId, date),
    queryFn: ({ signal }) =>
      api(`${base(profileId)}/profile?date=${date}`, { schema: ProfileResponse, signal }),
  });
}

/** The latest weight on or before a day, or null: the one the day's target uses. */
export function useLatestWeight(profileId: string, date: LocalDate) {
  return useQuery({
    queryKey: keys.latestWeight(profileId, date),
    queryFn: async ({ signal }) => {
      const { entries } = await api(
        `${base(profileId)}/weight-entries?from=${EARLIEST}&to=${date}`,
        { schema: WeightEntriesResponse, signal },
      );
      // Newest first.
      return entries[0] ?? null;
    },
  });
}

/** The usual goal in force on a day, or null for a new member's. */
export function useUsualGoal(profileId: string, date: LocalDate) {
  return useQuery({
    queryKey: keys.usualGoal(profileId, date),
    queryFn: ({ signal }) =>
      api(`${base(profileId)}/goal?date=${date}`, { schema: GoalResponse, signal }),
  });
}

/** The goal set for one day, or null. */
export function useDayGoal(profileId: string, date: LocalDate, enabled = true) {
  return useQuery({
    queryKey: keys.dayGoal(profileId, date),
    enabled,
    queryFn: ({ signal }) =>
      api(`${base(profileId)}/day-goals/${date}`, { schema: GoalResponse, signal }),
  });
}

export function putGoal(profileId: string, body: PutGoalRequest) {
  return api(`${base(profileId)}/goal`, { method: "PUT", body, schema: GoalResponse });
}

export function putDayGoal(profileId: string, date: LocalDate, body: PutDayGoalRequest) {
  return api(`${base(profileId)}/day-goals/${date}`, { method: "PUT", body, schema: GoalResponse });
}

export function putPreset(profileId: string, presetId: string, body: PutGoalPresetRequest) {
  return api(`${base(profileId)}/goal-presets/${presetId}`, {
    method: "PUT",
    body,
    schema: GoalPresetResponse,
  });
}

/** Deletes a preset from a day; the weekdays the plan gave it go back to the usual goal. */
export function deletePreset(profileId: string, presetId: string, date: LocalDate) {
  return api(`${base(profileId)}/goal-presets/${presetId}?date=${date}`, { method: "DELETE" });
}

export function putPlan(profileId: string, body: PutWeeklyPlanRequest) {
  return api(`${base(profileId)}/weekly-plan`, { method: "PUT", body, schema: WeeklyPlanResponse });
}

export function putCalculation(profileId: string, body: PutCalculationSettingsRequest) {
  return api(`${base(profileId)}/calculation-settings`, {
    method: "PUT",
    body,
    schema: CalculationSettingsResponse,
  });
}

export function putProfile(profileId: string, body: PutProfileRequest) {
  return api(`${base(profileId)}/profile`, { method: "PUT", body, schema: ProfileResponse });
}

/** A day's weight; a day that has one has it replaced. */
export function saveWeight(profileId: string, body: CreateWeightEntryRequest) {
  return api(`${base(profileId)}/weight-entries`, {
    method: "POST",
    body,
    schema: WeightEntryResponse,
  });
}
