import { useParams, useSearch } from "@tanstack/react-router";
import { CalculationPage } from "./CalculationPage";
import { FirstRunPage } from "./FirstRunPage";
import { GoalEditorPage } from "./GoalEditorPage";
import { GoalsPage } from "./GoalsPage";
import { WeeklyPlanPage } from "./WeeklyPlanPage";

// The routes' components (T1.19): each reads what the route has already checked.

export { CalculationPage, FirstRunPage, GoalsPage, WeeklyPlanPage };

/** The usual goal, or with `?date=` the goal for that one day, opened from Today. */
export function EditGoalRoute() {
  const { date } = useSearch({ from: "/goals/edit" });
  return date ? (
    <GoalEditorPage key={date} mode="day" date={date} />
  ) : (
    <GoalEditorPage mode="usual" />
  );
}

export function NewPresetRoute() {
  return <GoalEditorPage mode="preset" id={null} />;
}

export function PresetRoute() {
  const { presetId } = useParams({ from: "/goals/presets/$presetId" });
  return <GoalEditorPage key={presetId} mode="preset" id={presetId} />;
}
