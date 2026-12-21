import { convert, type LiftUnit, roundTo, type SetRecords } from "@fitnessflare/schema";
import { strings } from "../../strings";
import type { ExerciseListItem, LibraryFilters, PlannedSetView, TrainingUnits } from "./types";

const t = strings.training;

/**
 * A weight lifted in the member's unit, with as many decimal places as it
 * has, up to two (feature spec §38.3): "225 lb", "102.5 kg", "1.25 kg".
 */
export function liftNumber(kg: number, unit: LiftUnit): string {
  const value = roundTo(unit === "kg" ? kg : convert(kg, "kg", "lb"), 2);
  return value.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

export function liftAmount(kg: number, unit: LiftUnit): string {
  return `${liftNumber(kg, unit)} ${t.units[unit]}`;
}

/** A time as minutes and seconds ("1:30"), and above an hour as hours, minutes and seconds (§38.3). */
export function clock(seconds: number): string {
  const whole = Math.round(seconds);
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const s = whole % 60;
  const two = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
}

/**
 * A set's distance in the unit beside its field (§38.3): metres or
 * kilometres for a member on kilometres, yards or miles for one on miles.
 */
export function distanceAmount(metres: number, unit: "mi" | "km"): string {
  if (unit === "km") {
    return metres < 1000
      ? `${roundTo(metres, 0).toLocaleString("en-US")} m`
      : `${roundTo(metres / 1000, 2).toLocaleString("en-US")} km`;
  }
  const yards = metres / 0.9144;
  return yards < 1760
    ? `${roundTo(yards, 0).toLocaleString("en-US")} yd`
    : `${roundTo(yards / 1760, 2).toLocaleString("en-US")} mi`;
}

/** A planned set in one line: "Work · 5 reps · 135 lb to start". */
export function plannedSetLine(
  set: PlannedSetView,
  records: SetRecords,
  units: TrainingUnits,
): string {
  const r = t.routine.set;
  const parts: string[] = [t.setKinds[set.kind]];
  if (set.reps !== null) parts.push(r.reps(set.reps));
  if (set.distanceM !== null) parts.push(distanceAmount(set.distanceM, units.distance));
  if (set.durationS !== null) parts.push(clock(set.durationS));
  if (set.weightKg !== null && set.weightKg !== 0) {
    const weight = liftAmount(Math.abs(set.weightKg), units.lift);
    parts.push(
      records === "weighted_reps"
        ? set.weightKg > 0
          ? r.added(weight)
          : r.assisted(weight)
        : r.startingAt(weight),
    );
  }
  return parts.join(" · ");
}

/** Lower case with accents taken off, for matching what was typed (§41.1). */
export function folded(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

const isOwnMark = (mark: ExerciseListItem["mark"]) => mark === "yours" || mark === "private";

/**
 * The library as the filters and the search leave it (§41.1): a name
 * matches when it holds every word typed, in any order, whatever the
 * capitals or accents. By name; with something typed, names that begin with
 * it first, then names that hold it, and within each the starred first. It
 * runs on the phone, so it works with no connection.
 */
export function filterExercises<T extends ExerciseListItem>(
  list: readonly T[],
  filters: LibraryFilters,
  query: string,
): T[] {
  const typed = folded(query.trim());
  const words = typed.split(/\s+/).filter(Boolean);
  const kept = list.filter((item) => {
    if (filters.muscle !== null) {
      const muscles = [...item.primaryMuscles, ...item.secondaryMuscles];
      if (!muscles.includes(filters.muscle)) return false;
    }
    if (filters.equipment !== null && item.equipment !== filters.equipment) return false;
    if (filters.whose === "starred" && !item.starred) return false;
    if (filters.whose === "yours" && !isOwnMark(item.mark)) return false;
    if (filters.whose === "household" && item.mark !== "household") return false;
    const name = folded(item.name);
    return words.every((word) => name.includes(word));
  });
  const rank = (item: T) => {
    if (words.length === 0) return 0;
    const begins = folded(item.name).startsWith(typed) ? 0 : 2;
    return begins + (item.starred ? 0 : 1);
  };
  return kept.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}
