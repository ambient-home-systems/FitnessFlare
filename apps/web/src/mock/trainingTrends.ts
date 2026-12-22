import {
  addDays,
  daysBetween,
  type LocalDate,
  type Muscle,
  type Sport,
} from "@fitnessflare/schema";
import type { DistanceRow, StrengthDay, TrainingDay, ZoneDay } from "../pages/trends/trainingTypes";
import { MOCK_TODAY } from "./today";

/*
 * Alex's invented training for Training in Trends (T3.22): about thirteen
 * months, with lifting on Mondays and Thursdays, runs on Tuesdays and
 * Saturdays, a walk on some Wednesdays with no heart rate, a ride on some
 * Sundays, and a fortnight off in the summer. Nothing here is anyone's.
 */

export const TRAINING_FROM: LocalDate = addDays(MOCK_TODAY, -400);

/** A number from 0 to 1 fixed by the day, so every render draws the same history. */
function wobble(date: LocalDate, salt: number): number {
  let h = salt * 7919;
  for (const ch of date) h = (h * 31 + ch.charCodeAt(0)) % 104729;
  return (h % 1000) / 1000;
}

export const BENCH = "mock-exercise-bench";
export const SQUAT = "mock-exercise-squat";
export const DEADLIFT = "mock-exercise-deadlift";
export const EXERCISES = [
  { ref: BENCH, name: "Bench press" },
  { ref: SQUAT, name: "Back squat" },
  { ref: DEADLIFT, name: "Deadlift" },
];

const UPPER: Partial<Record<Muscle, number>> = { chest: 6, triceps: 4, shoulders: 3 };
const LOWER: Partial<Record<Muscle, number>> = { quadriceps: 6, hamstrings: 4, glutes: 4 };

const BREAK_FROM: LocalDate = "2026-07-13";
const BREAK_TO: LocalDate = "2026-07-26";
/** The one day Deadlift was done, for "An exercise done once". */
const DEADLIFT_DAY: LocalDate = addDays(MOCK_TODAY, -11);

type Activity = DistanceRow & { sport: Sport; zones: ZoneDay["seconds"] | null; below: number };

const strength: StrengthDay[] = [];
const activities: Activity[] = [];

for (let date = TRAINING_FROM; date <= MOCK_TODAY; date = addDays(date, 1)) {
  if (date >= BREAK_FROM && date <= BREAK_TO) continue;
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  const age = daysBetween(TRAINING_FROM, date);
  const w = wobble(date, 1);
  if ((weekday === 1 || weekday === 4) && (w > 0.12 || date === DEADLIFT_DAY)) {
    const upper = weekday === 1;
    const sets = upper ? 13 : 14;
    // The bench press climbs slowly over the months, with a little noise.
    const benchMax = 70 + age * 0.035 + (w - 0.5) * 3;
    const squatMax = 95 + age * 0.05 + (w - 0.5) * 4;
    const dead = date === DEADLIFT_DAY;
    strength.push({
      date,
      workouts: 1,
      workSets: sets,
      volumeKg: Math.round((upper ? 3100 : 4600) + age * 4 + w * 500),
      muscles: upper ? UPPER : LOWER,
      best: upper
        ? { oneRepKg: benchMax, heaviestKg: benchMax * 0.86 }
        : dead
          ? { oneRepKg: 140, heaviestKg: 125 }
          : { oneRepKg: squatMax, heaviestKg: squatMax * 0.85 },
    });
  }
  const run = (weekday === 2 || weekday === 6) && w > 0.1;
  const walk = weekday === 3 && w > 0.45;
  const ride = weekday === 0 && w > 0.55;
  if (run || walk || ride) {
    const sport: Sport = run ? "run" : walk ? "walk" : "ride";
    const km = run ? (weekday === 6 ? 8 + w * 4 : 4.5 + w * 2) : walk ? 3 + w * 2 : 22 + w * 18;
    const pace = run ? 345 - age * 0.04 + w * 20 : walk ? 640 + w * 40 : 150 - w * 20;
    const seconds = Math.round(km * pace);
    const avgHr = walk
      ? null
      : Math.round((run ? 152 : 138) + 7 * Math.sin(age / 8) + (w - 0.5) * 6);
    const z = seconds;
    activities.push({
      id: `mock-activity-${date}`,
      date,
      name: run ? (weekday === 6 ? "Long run" : "Easy run") : walk ? "Walk" : "Ride",
      metres: Math.round(km * 1000),
      seconds,
      avgHr,
      sport,
      zones:
        avgHr === null
          ? null
          : [
              Math.round(z * 0.15),
              Math.round(z * (run ? 0.35 : 0.5)),
              Math.round(z * (run ? 0.32 : 0.25)),
              Math.round(z * (run ? 0.12 : 0.05)),
              Math.round(z * (run ? 0.03 : 0)),
            ],
      below: avgHr === null ? 0 : Math.round(z * 0.03),
    });
  }
}

export const STRENGTH: StrengthDay[] = strength;

/** A day's strength with only the picked exercise's best kept. */
export function strengthFor(ref: string): StrengthDay[] {
  return STRENGTH.map((d) => {
    const weekday = new Date(`${d.date}T00:00:00Z`).getUTCDay();
    const done =
      ref === BENCH
        ? weekday === 1
        : ref === DEADLIFT
          ? d.date === DEADLIFT_DAY
          : weekday === 4 && d.date !== DEADLIFT_DAY;
    return { ...d, best: done ? d.best : null };
  });
}

export const ACTIVITIES: Activity[] = activities;

export function distanceFor(sport: Sport): DistanceRow[] {
  return ACTIVITIES.filter((a) => a.sport === sport).map(
    ({ id, date, name, metres, seconds, avgHr }) => ({ id, date, name, metres, seconds, avgHr }),
  );
}

export const ZONES: ZoneDay[] = ACTIVITIES.filter(
  (a): a is Activity & { zones: ZoneDay["seconds"] } => a.zones !== null,
).map((a) => ({ date: a.date, seconds: a.zones, below: a.below }));

/** Every day with training, from both lists. */
export function trainingDays(withLifts: boolean, withActivities: boolean): TrainingDay[] {
  const days = new Map<LocalDate, TrainingDay>();
  const day = (date: LocalDate) => {
    const found = days.get(date) ?? { date, workouts: 0, activities: 0, minutes: 0 };
    days.set(date, found);
    return found;
  };
  if (withLifts) {
    for (const s of STRENGTH) {
      const d = day(s.date);
      d.workouts += s.workouts;
      d.minutes += 55;
    }
  }
  if (withActivities) {
    for (const a of ACTIVITIES) {
      const d = day(a.date);
      d.activities += 1;
      d.minutes += Math.round(a.seconds / 60);
    }
  }
  return [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
}
