import { strings } from "../../../strings";
import { liftText } from "./format";
import type { SuggestionLine, TrainingUnits } from "./types";

const t = strings.workout.suggest;

/**
 * A suggestion's line under an exercise's name (§45): one whole sentence a
 * case, from `strings/`, in the member's unit. Never an order or a judgement;
 * falling short is said as the numbers that were done.
 */
export function suggestionText(line: SuggestionLine, units: TrainingUnits): string {
  const lift = (kg: number) => liftText(kg, units.weight);
  switch (line.kind) {
    case "needs_connection":
      return t.needsConnection;
    case "never_logged":
      return t.neverLogged;
    case "same_as_last":
      return t.sameAsLast;
    case "all_reached":
      return t.allReached(line.sets, line.reps, lift(line.stepKg));
    case "fell_short":
      return t.fellShort(line.done, line.target);
    case "in_range":
      return t.inRange(line.minReps, line.maxReps);
    case "top_reached":
      return t.topReached(line.sets, line.maxReps, lift(line.stepKg), line.minReps);
    case "short_twice":
      return t.shortTwice(line.target);
    case "ease_off":
      return t.easeOff(line.target, lift(line.weightKg));
  }
}
