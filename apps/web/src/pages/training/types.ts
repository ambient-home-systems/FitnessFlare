import type {
  ContentLicense,
  Equipment,
  ExerciseCategory,
  ExerciseLevel,
  ExerciseSource,
  LiftUnit,
  LocalDate,
  Muscle,
  ProgressionRule,
  SetKind,
  SetRecords,
  Weekday,
} from "@fitnessflare/schema";
import type { Target } from "../../ui/AppLink";

/*
 * What Training's screens are given (T3.9): the library, an exercise, the
 * member's own exercises, routines and plans, drawn from the shared
 * package's shapes. Weights are kilograms, times seconds and distances
 * metres; the screens show them in the member's units.
 */

/** Whose an exercise is: a member's own carries a mark; a catalog one, none (feature spec §38.6). */
export type ExerciseMark = "yours" | "household" | "private" | null;

/** One row of the library, from the short form the phone keeps (§41.1). */
export type ExerciseListItem = {
  ref: string;
  name: string;
  primaryMuscles: Muscle[];
  secondaryMuscles: Muscle[];
  equipment: Equipment;
  starred: boolean;
  mark: ExerciseMark;
};

export type WhoseFilter = "all" | "starred" | "yours" | "household";

export type LibraryFilters = {
  muscle: Muscle | null;
  equipment: Equipment | null;
  whose: WhoseFilter;
};

/** Who made a catalog exercise or picture, and under what license (§41.2). */
export type Credit = {
  source: ExerciseSource;
  license: ContentLicense;
  author: string | null;
  /** The exercise or picture at its source. */
  url: string | null;
};

export type ExercisePicture = { src: string; credit: Credit };

/** What a member's settings for an exercise hold (§41.3). */
export type ExerciseSettingsView = {
  records: SetRecords | null;
  restSeconds: number | null;
  stepKg: number | null;
  note: string | null;
};

export type SettingsStatus = "idle" | "saving" | "saved" | "failed";

/** An exercise opened (§41.2). */
export type ExerciseDetail = ExerciseListItem & {
  category: ExerciseCategory;
  records: SetRecords;
  level: ExerciseLevel | null;
  /** Gone from the library: its source dropped it, or its maker archived it. */
  retired: boolean;
  pictures: ExercisePicture[];
  /**
   * Steps, for a catalog exercise; the text as typed, for a member's own;
   * or not on this phone with no connection.
   */
  instructions: { kind: "steps"; steps: string[] } | { kind: "text"; text: string } | "offline";
  credit: Credit | null;
  settings: ExerciseSettingsView;
};

/** The member's units and usual numbers, for the training screens. */
export type TrainingUnits = {
  lift: LiftUnit;
  distance: "mi" | "km";
  /** The member's usual rest after a set, in seconds (§54). */
  restSeconds: number;
};

/** A draft of a member's own exercise, as typed (§41.4). */
export type ExerciseDraft = {
  name: string;
  records: SetRecords;
  equipment: Equipment;
  category: ExerciseCategory;
  primaryMuscles: Muscle[];
  secondaryMuscles: Muscle[];
  instructions: string;
  private: boolean;
};

export type EditorStatus = "ready" | "saving" | "failed" | "conflict";

/** A planned set as the routine editor holds it (§49). */
export type PlannedSetView = {
  id: string;
  kind: SetKind;
  weightKg: number | null;
  reps: number | null;
  durationS: number | null;
  distanceM: number | null;
};

/** An exercise in a routine. */
export type RoutineItemView = {
  id: string;
  exerciseRef: string;
  name: string;
  records: SetRecords;
  superset: string | null;
  note: string | null;
  rule: ProgressionRule;
  /** The step a suggestion adds for this member, in kilograms. */
  stepKg: number;
  /** No longer in the library (§41.1). */
  retired: boolean;
  sets: PlannedSetView[];
};

/** A routine's timer in words, drawn by the timers' own screens (T3.11). */
export type RoutineTimer = { label: string; target: Target };

export type RoutineView = {
  id: string;
  name: string;
  note: string | null;
  items: RoutineItemView[];
  timer: RoutineTimer | null;
  lastUsed: LocalDate | null;
  /** The weekdays the plan in force puts it on. */
  onPlan: Weekday[];
};

/** A plan (§50). */
export type PlanView = {
  name: string;
  /** Each week of the cycle: a routine's name on a weekday, or null. */
  weeks: Record<Weekday, string | null>[];
  startsOn: LocalDate;
  endsOn: LocalDate | null;
  /** The week of the cycle today is in, from 1; null before the plan starts. */
  currentWeek: number | null;
  /** Today's weekday, marked on the current week. */
  today: Weekday;
  routineDeleted: boolean;
};

/** A plan as its editor holds it: routine IDs. */
export type PlanDraft = {
  name: string;
  weeks: Record<Weekday, string | null>[];
  startsOn: LocalDate;
  endsOn: LocalDate | "";
};

/** A source of the catalog, as Exercise library and Credits show it (§55). */
export type CatalogSource = {
  source: ExerciseSource;
  license: ContentLicense;
  licenseUrl: string;
  url: string;
  pictures: boolean;
  /** The last time it was brought in, or null. */
  last: { day: string; exercises: number; pictures: number } | null;
};

/** The catalog's import, as Exercise library shows it (§55.1). */
export type CatalogImport =
  | { state: "idle" }
  | { state: "confirming" }
  | { state: "reading"; done: number; total: number }
  | { state: "pictures"; done: number; total: number }
  | {
      state: "done";
      added: number;
      updated: number;
      retired: number;
      pictures: number;
      leftOut: { license: number; notImage: number };
    }
  | { state: "failed"; stage: "reading" | "pictures"; kept: number }
  | { state: "stopped" };
