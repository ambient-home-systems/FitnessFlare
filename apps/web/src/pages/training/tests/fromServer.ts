import {
  type Activity,
  clockText,
  type FitnessTest,
  type Routine,
  type Sport,
} from "@fitnessflare/schema";
import type { TestActivity } from "../../../api/fitness";
import { strings } from "../../../strings";
import type { Target } from "../../../ui/AppLink";
import { localOf } from "../../check-in/format";
import { defaultName, distanceText } from "../activities/format";
import type { ExerciseListItem } from "../types";
import type { TestActivityView, TestResultView } from "./TestScreens";

/*
 * Fitness tests' answers as the screens draw them (T3.25). Every number
 * stays in its test's stored unit; the screens convert it for display.
 */

/** An activity's name, or the one it is shown by with none: "Morning run". */
export function activityName(
  activity: { name: string | null; sport: Sport; startedAt: string },
  timeZone: string,
): string {
  if (activity.name) return activity.name;
  return defaultName(activity.sport, Number(localOf(activity.startedAt, timeZone).slice(11, 13)));
}

/**
 * A result as a test's screen shows it. One from an activity is named by
 * the activity's own name once it is read (the answer holds its ID alone),
 * and "an activity" until then.
 */
export function resultView(
  row: FitnessTest,
  activities: ReadonlyMap<string, Activity>,
  timeZone: string,
  activityLink: (id: string) => Target,
): TestResultView {
  const activity = row.activityId ? activities.get(row.activityId) : undefined;
  return {
    id: row.id,
    day: row.localDate,
    value: row.value,
    note: row.note,
    activity: row.activityId
      ? {
          name: activity ? activityName(activity, timeZone) : strings.fitnessTests.anActivity,
          link: activityLink(row.activityId),
        }
      : null,
  };
}

/** An activity offered for a test: its name, a line with its day, distance and time, and what it gives. */
export function testActivityView(
  item: TestActivity,
  timeZone: string,
  unit: "mi" | "km",
): TestActivityView {
  const { activity } = item;
  return {
    id: activity.id,
    name: activityName(activity, timeZone),
    line: [
      strings.today.shortDay(activity.localDate),
      activity.distanceM === null ? null : distanceText(activity.distanceM, unit),
      clockText(activity.movingS),
    ]
      .filter(Boolean)
      .join(" · "),
    gives: item.gives,
  };
}

/**
 * The exercises the one-rep maximum's picker offers, by name: the member's
 * starred exercises and those in their routines, with the one last tested
 * and the one asked for. With none of those, the whole library.
 */
export function exerciseOptions(
  library: ExerciseListItem[] | "loading" | "failed",
  routines: readonly Routine[],
  lastTested: string | null,
  asked: string | null,
): { ref: string; name: string }[] {
  const all = typeof library === "string" ? [] : library;
  const names = new Map(all.map((item) => [item.ref, item.name]));
  for (const routine of routines) {
    for (const item of routine.items)
      if (!names.has(item.exerciseRef)) names.set(item.exerciseRef, item.name);
  }
  const wanted = new Set<string>([
    ...all.filter((item) => item.starred).map((item) => item.ref),
    ...routines.flatMap((routine) => routine.items.map((item) => item.exerciseRef)),
  ]);
  if (lastTested) wanted.add(lastTested);
  if (asked) wanted.add(asked);
  const refs = wanted.size > 0 ? [...wanted] : all.map((item) => item.ref);
  return refs
    .map((ref) => ({ ref, name: names.get(ref) ?? strings.fitnessTests.unknownExercise }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
