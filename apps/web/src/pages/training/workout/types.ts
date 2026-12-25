import type {
  LiftUnit,
  LocalDate,
  OneRepFormula,
  RecordKind,
  SetKind,
  SetRecords,
  SuggestionReason,
  TimedResult,
} from "@fitnessflare/schema";
import type { Target } from "../../../ui/AppLink";

/*
 * The shapes the workout screens are given (feature spec §40 to §53). A
 * screen is handed one of these and fetches nothing: the mock harness feeds
 * them from fixtures, and the pages (T3.14) will feed them from the phone's
 * store and the server.
 */

/** The units a training screen shows: weights lifted, and a set's distance (§38.3). */
export type TrainingUnits = { weight: LiftUnit; distance: "mi" | "km" };

/**
 * Where a workout is on its way to the server (§53.2). `kept` covers both no
 * connection and a send that did not get through, which is tried again by
 * itself; `refused` names a reason that will not pass.
 */
export type SyncState =
  | { kind: "sent" }
  | { kind: "kept" }
  | { kind: "sending" }
  | { kind: "signIn" }
  | { kind: "refused"; reason: RefusedReason };

export type RefusedReason = "too_big" | "bad_day";

/** A set's numbers, in stored units: kilograms, seconds, metres. */
export type SetNumbers = {
  weightKg: number | null;
  reps: number | null;
  durationS: number | null;
  distanceM: number | null;
};

/** A set on the workout screen (§43.2). Planned until it is done. */
export type SetView = SetNumbers & {
  id: string;
  kind: SetKind;
  done: boolean;
  /** How hard it felt, 1 to 10, when the member asks for it. */
  effort: number | null;
  /** The same set last time, or null when there is none (§43.2). */
  last: SetNumbers | null;
  /** The records this set made as it was ticked (§47). */
  records: RecordKind[];
  /** A tick was tried with this field empty. */
  missing?: "weight" | "reps" | "time" | "distance";
  /** Added or assisted weight with no weight typed yet: which the switch shows (§43.3). */
  assisted?: boolean;
  /** A timed set counting from the clock: when it started and its planned length (§43.3). */
  counting?: { startedAt: string; plannedS: number | null };
};

/** The line under an exercise's name: a suggestion's case (§45), or that the phone holds no last time. */
export type SuggestionLine = SuggestionReason | { kind: "needs_connection" };

/** An exercise in a workout: its card (§43.1). */
export type ExerciseView = {
  id: string;
  name: string;
  records: SetRecords;
  /** A superset's letter, shared by the exercises walked in turn (§43.4). */
  superset: string | null;
  /** The member's own note for the exercise, from its settings. */
  memberNote: string | null;
  /** A note for this exercise in this workout. */
  todayNote: string | null;
  suggestion: SuggestionLine | null;
  sets: SetView[];
  /** Lifted on a bar, so plates are offered (§46.2). */
  bar: boolean;
  /** The exercise is no longer in the library: its name is kept (§43.8). */
  retired?: boolean;
  /** The step weights move by, in kilograms. */
  stepKg: number;
  /** The rest after its sets, in seconds, for the Rest sheet (§44). */
  restS?: number;
};

/** What the screen is: logging as it happens, a finished one read, or a finished one changed (§48). */
export type WorkoutMode = "live" | "record" | "edit";

export type WorkoutView = {
  id: string;
  name: string;
  date: LocalDate;
  startedAt: string;
  /** Null while it is open. */
  endedAt: string | null;
  /** The routine it was started from, by name. */
  routineName: string | null;
  note: string | null;
  exercises: ExerciseView[];
  sync: SyncState;
  /** Shown once, when what came back from the server differs from what this phone sent (§53.4). */
  changedElsewhere?: boolean;
  /** Deleted on another device while this phone still had it (§53.4). */
  deletedElsewhere?: boolean;
};

/** The rest timer (§44): worked out from the clock, never counted in ticks. */
export type RestView = {
  /** When the rest ends, as a moment. */
  endsAt: string;
  /** The rest ended while the phone was locked, and nothing could sound. */
  endedUnseen?: boolean;
};

/** A record as a set or the summary marks it: the most volume is marked in the summary alone (§47). */
export type RecordKindShown = RecordKind | "workout_volume";

/** A record an exercise holds, with the day it was made (§47). */
export type HeldRecord = {
  kind:
    | "heaviest"
    | "one_rep"
    | "workout_volume"
    | "reps"
    | "workout_reps"
    | "most_added"
    | "least_assistance"
    | "longest_time"
    | "longest_distance";
  /** In stored units: kilograms, reps, seconds or metres. */
  value: number;
  date: LocalDate;
  link: Target;
};

/** An exercise's records and history, as the exercise screen holds them (§47, §48). */
export type ExerciseHistory = {
  name: string;
  records: SetRecords;
  formula: OneRepFormula;
  held: HeldRecord[];
  /** The most reps at each weight, lightest first (weight and reps, and added weight). */
  repsAtWeight: { weightKg: number; reps: number; date: LocalDate }[];
  /** The latest workouts that held it, newest first. */
  workouts: {
    id: string;
    date: LocalDate;
    name: string;
    /** Each with its kind, so a warm-up and a drop set are marked as on the workout screen (§43.3). */
    sets: (SetNumbers & { kind?: SetKind })[];
    link: Target;
  }[];
};

/** A workout in a list: on Today, in History, on the waiting screen (§40, §48, §53.3). */
export type WorkoutSummary = {
  id: string;
  name: string;
  date: LocalDate;
  /** When it started, for ordering it among a day's activities (§62). */
  startedAt?: string;
  /** Seconds, or null while it is open. */
  durationS: number | null;
  setsDone: number;
  volumeKg: number;
  sync: SyncState;
  /** A timed workout's result, shown in place of its sets (§51). */
  result?: TimedResult;
  link: Target;
};

/** A routine as the start sheet lists it (§42). */
export type RoutineChoice = { id: string; name: string; exercises: number; fromPlan?: boolean };

/** The summary after finishing (§43.7). */
export type FinishSummary = {
  durationS: number;
  setsDone: number;
  volumeKg: number;
  /** Sets that do not count toward volume were done. */
  uncounted: boolean;
  records: { exercise: string; kind: RecordKindShown }[];
  /** What "Update the routine" would change, when it is offered. */
  routineChange: { added: number; removed: number; sets: number } | null;
};
