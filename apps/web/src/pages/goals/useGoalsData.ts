import { type CheckInDayResponse, DEFAULT_SETTINGS, type LocalDate } from "@fitnessflare/schema";
import { useCheckInDay } from "../../api/checkIn";
import { useCustomNutrients } from "../../api/foods";
import {
  useCalculation,
  useLatestWeight,
  usePlan,
  usePresets,
  useProfile,
  useUsualGoal,
} from "../../api/goals";
import { useDay, useSettings } from "../../api/today";
import { nutrientSettings } from "../today/fromDay";
import type { TargetInputs } from "./fromServer";

/** The latest body fat on or before a day: the day's own, or the last before it. */
function bodyFatOn(answer: CheckInDayResponse | undefined): number | null {
  const own = answer?.measurements.find((m) => m.kind === "bodyFat" && m.value !== null);
  if (own?.value != null) return own.value;
  return answer?.last.find((l) => l.kind === "bodyFat")?.value ?? null;
}

/**
 * Everything the Goals place reads for a day, each a query keyed by the
 * member's ID: the day view (the goal it uses and its target), presets, the
 * plan, calculation settings, the profile, the latest weight, the usual goal,
 * and the member's settings and own nutrients.
 */
export function useGoalsData(profileId: string, date: LocalDate) {
  const day = useDay(profileId, date);
  const presets = usePresets(profileId, date);
  const plan = usePlan(profileId, date);
  const calculation = useCalculation(profileId, date);
  const profile = useProfile(profileId, date);
  const weight = useLatestWeight(profileId, date);
  const usual = useUsualGoal(profileId, date);
  const settings = useSettings(profileId);
  const custom = useCustomNutrients(profileId);
  // The day's Check-in holds the latest body fat on or before it (T2.18).
  const checkIn = useCheckInDay(profileId, date);
  const parts = [day, presets, plan, calculation, profile, weight, usual, settings, custom];
  // Waited for, but not needed: without it the formulas that need body fat say so.
  const bodyFatPending = checkIn.data === undefined && checkIn.fetchStatus === "fetching";
  const state =
    parts.some((part) => part.data === undefined) || bodyFatPending
      ? parts.some((part) => part.isError && part.data === undefined)
        ? ("failed" as const)
        : ("loading" as const)
      : ("ready" as const);
  const memberSettings = settings.data?.settings ?? DEFAULT_SETTINGS;
  const inputs: TargetInputs = {
    day: date,
    profile: profile.data?.profile ?? null,
    weight: weight.data ?? null,
    settings: calculation.data?.calculation?.settings ?? null,
    bodyFatPercent: bodyFatOn(checkIn.data),
    adaptive: calculation.data?.inputs.window ?? null,
    measuredResting: calculation.data?.inputs.measuredResting ?? null,
    exercise: calculation.data?.inputs.exercise ?? null,
  };
  return {
    state,
    retry: () => {
      for (const part of parts) if (part.isError) void part.refetch();
    },
    day,
    presets,
    plan,
    calculation,
    profile,
    weight,
    usual,
    inputs,
    units: memberSettings.units,
    nutrients: nutrientSettings(memberSettings, custom.data?.nutrients ?? []),
  };
}
