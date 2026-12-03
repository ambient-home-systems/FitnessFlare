import { DEFAULT_SETTINGS, type LocalDate } from "@fitnessflare/schema";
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
  const parts = [day, presets, plan, calculation, profile, weight, usual, settings, custom];
  const state = parts.some((part) => part.data === undefined)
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
