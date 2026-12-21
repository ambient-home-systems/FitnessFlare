import { z } from "zod";
import { daysBetween, LocalDate } from "./dates";
import { Id } from "./id";
import { LIMITS, Timestamp } from "./primitives";
import {
  ExerciseRef,
  OneRepFormula,
  SetKind,
  SetRecords,
  SetValues,
  Workout,
  WorkoutKind,
} from "./training";

/*
 * Reading workouts back (Phase 3 plan §6 and §7; T3.7): a range of days'
 * workouts, an exercise's history and records, and the last workouts of a
 * workout's exercises with their bests, for "last time", the suggestions
 * and a record marked as a set is ticked. The one write is
 * `PutWorkoutRequest` in `training.ts`.
 *
 * Nothing deleted is in any of these: no deleted workout, exercise in a
 * workout or set. Only `GET /workouts/:id` and the write's answer hold
 * deleted rows, so a phone can mark them taken.
 */

// ---------------------------------------------------------------------------
// A range of days.

/** `GET /workouts?from&to`: both days included, at most `LIMITS.workoutRangeDays` of them. */
export const WorkoutsQuery = z
  .object({ from: LocalDate, to: LocalDate })
  .strict()
  .refine((range) => range.from <= range.to, { message: "From comes first", path: ["to"] })
  .refine((range) => daysBetween(range.from, range.to) < LIMITS.workoutRangeDays, {
    message: `At most ${LIMITS.workoutRangeDays} days`,
    path: ["to"],
  });
export type WorkoutsQuery = z.infer<typeof WorkoutsQuery>;

/**
 * The workouts of a range of days, each whole with its exercises and sets,
 * none deleted, the latest started first. Open ones are there too: a
 * workout open on one phone shows on the member's others (feature spec
 * §43.6). This is Today's card for a day, and the phone's seven days.
 */
export const WorkoutsResponse = z.object({ workouts: z.array(Workout) });
export type WorkoutsResponse = z.infer<typeof WorkoutsResponse>;

// ---------------------------------------------------------------------------
// Past workouts of an exercise.

/** A done set of a past workout, with what its exercise recorded in that workout. */
export const PastSetRow = z.object({
  id: Id,
  workoutExerciseId: Id,
  sort: z.number().int(),
  kind: SetKind,
  ...SetValues.shape,
  effort: z.number().int().nullable(),
  doneAt: Timestamp,
  records: SetRecords,
});
export type PastSetRow = z.infer<typeof PastSetRow>;

/** A workout that held an exercise, with that exercise's done sets in order (every card of it). */
export const PastWorkout = z.object({
  workoutId: Id,
  localDate: LocalDate,
  startedAt: Timestamp,
  endedAt: Timestamp.nullable(),
  name: z.string(),
  kind: WorkoutKind,
  sets: z.array(PastSetRow),
});
export type PastWorkout = z.infer<typeof PastWorkout>;

/** `GET /exercise-history/:ref?before=`: a page of workouts started before `before`. */
export const ExerciseHistoryQuery = z.object({ before: Timestamp.optional() }).strict();
export type ExerciseHistoryQuery = z.infer<typeof ExerciseHistoryQuery>;

/**
 * An exercise's history (feature spec §41.2): the workouts with a done set
 * of it, the latest started first, `LIMITS.historyWorkouts` a page; `next`
 * is the `before` of the next page, or null after the last.
 */
export const ExerciseHistoryResponse = z.object({
  ref: ExerciseRef,
  workouts: z.array(PastWorkout),
  next: Timestamp.nullable(),
});
export type ExerciseHistoryResponse = z.infer<typeof ExerciseHistoryResponse>;

// ---------------------------------------------------------------------------
// Bests and records.

const Kg = z.number();

/** `Bests` of `strength.ts`, as the API sends them. */
export const BestsSchema = z.object({
  heaviestKg: Kg.nullable(),
  oneRepKg: Kg.nullable(),
  repsAtWeight: z.array(z.object({ weightKg: Kg, reps: z.number().int() })),
  workoutVolumeKg: Kg.nullable(),
  reps: z.number().int().nullable(),
  workoutReps: z.number().int().nullable(),
  leastAssistanceKg: Kg.nullable(),
  longestS: z.number().nullable(),
  longestM: z.number().nullable(),
});

const Place = z.object({ workoutId: Id, localDate: LocalDate });

/** `BestsMadeIn` of `strength.ts`: where each best was first made. */
export const BestsMadeInSchema = z.object({
  heaviestKg: Place.nullable(),
  oneRepKg: Place.nullable(),
  repsAtWeight: z.array(Place),
  workoutVolumeKg: Place.nullable(),
  reps: Place.nullable(),
  workoutReps: Place.nullable(),
  leastAssistanceKg: Place.nullable(),
  longestS: Place.nullable(),
  longestM: Place.nullable(),
});

/**
 * `GET /exercise-history/:ref/records`: an exercise's records (feature spec
 * §47), worked out when read from its done work and drop sets, each with
 * where it was made. `records` is what the exercise recorded the last time
 * it was in a workout, and only sets that recorded the same count; null,
 * with no bests, for an exercise never done. `formula` is the member's.
 */
export const ExerciseRecordsResponse = z.object({
  ref: ExerciseRef,
  records: SetRecords.nullable(),
  formula: OneRepFormula,
  bests: BestsSchema,
  madeIn: BestsMadeInSchema,
});
export type ExerciseRecordsResponse = z.infer<typeof ExerciseRecordsResponse>;

// ---------------------------------------------------------------------------
// The last workouts of a workout's exercises.

/** `GET /exercise-history?refs=a,b`: the exercises of a workout, by reference, each once. */
export const LastSetsQuery = z
  .object({
    refs: z
      .string()
      .transform((list) => list.split(","))
      .pipe(
        z
          .array(ExerciseRef)
          .min(1)
          .max(LIMITS.lastSetsExercises)
          .refine((refs) => new Set(refs).size === refs.length, "Each exercise once"),
      ),
  })
  .strict();
export type LastSetsQuery = z.infer<typeof LastSetsQuery>;

/**
 * For each exercise asked: its latest finished workouts, at most
 * `LIMITS.lastWorkouts`, the latest first, with their done sets ("last
 * time" and `suggestSets()`'s history), and its bests over every done set
 * (`newRecords()`'s history), as the records route works them out. What the
 * phone is given when a workout is opened, and keeps for one with no
 * connection.
 */
export const LastSetsResponse = z.object({
  exercises: z.array(
    z.object({
      ref: ExerciseRef,
      records: SetRecords.nullable(),
      workouts: z.array(PastWorkout),
      bests: BestsSchema,
    }),
  ),
  formula: OneRepFormula,
});
export type LastSetsResponse = z.infer<typeof LastSetsResponse>;
