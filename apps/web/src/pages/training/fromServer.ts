import {
  addDays,
  type CatalogExercise,
  type CatalogExerciseSummary,
  type CatalogImportView,
  type CatalogSourceStatus,
  type ContentLicense,
  type CreateExerciseRequest,
  convert,
  type ExerciseSettings,
  type ExerciseSource,
  type LocalDate,
  localDateIn,
  type OwnExercise,
  type PlannedSet,
  type PlanWeek,
  type PutExerciseSettingsRequest,
  planInForce,
  planWeekIndex,
  type Routine,
  type RoutineItem,
  type Settings,
  type TimerShape,
  type TrainingPlan,
  trainingSettingsOf,
  usualStepKg,
  WEEKDAYS,
  type Weekday,
  type Workout,
  weekdayOf,
} from "@fitnessflare/schema";
import { strings } from "../../strings";
import type { Target } from "../../ui/AppLink";
import type { ItemDraft, RoutineDraft, SetDraft } from "./routines/RoutineEditorScreen";
import { kindName, RUN_KINDS, type RunKind, STARTING_SHAPES, wholeLine } from "./TimerScreens";
import type {
  CatalogImport,
  CatalogSource,
  ExerciseDetail,
  ExerciseDraft,
  ExerciseListItem,
  ExerciseMark,
  ExerciseSettingsView,
  PlanDraft,
  PlanView,
  RoutineItemView,
  RoutineView,
  TrainingUnits,
} from "./types";

/*
 * The server's training answers mapped to what Training's screens are given
 * (T3.13), and the screens' drafts back to requests. Weights stay kilograms,
 * times seconds and distances metres until a screen shows them.
 */

/** The member's units and usual rest, from their settings (feature spec §38.3, §54). */
export function trainingUnitsOf(settings: Settings): TrainingUnits {
  const training = trainingSettingsOf(settings);
  return {
    lift: training.weightUnit,
    distance: settings.units.distance ?? "mi",
    restSeconds: training.restSeconds,
  };
}

/** Each of the member's settings for an exercise, by its reference. */
export function settingsByRef(list: readonly ExerciseSettings[]): Map<string, ExerciseSettings> {
  return new Map(list.map((row) => [row.exerciseRef, row]));
}

/** Whose an own exercise is, as its row is marked (§38.6). */
export function markOf(exercise: Pick<OwnExercise, "mine" | "visibility">): ExerciseMark {
  if (!exercise.mine) return "household";
  return exercise.visibility === "private" ? "private" : "yours";
}

/**
 * The library's rows (§41.1): the catalog's exercises still at their
 * source, and the member's own and the household's, each with the member's
 * star. What has left the library is not listed.
 */
export function libraryItems(
  catalog: readonly CatalogExerciseSummary[],
  own: readonly OwnExercise[],
  settings: Map<string, ExerciseSettings>,
): ExerciseListItem[] {
  const starred = (ref: string) => settings.get(ref)?.starred ?? false;
  const items: ExerciseListItem[] = [
    ...catalog
      .filter((exercise) => !exercise.retired)
      .map((exercise) => ({
        ref: exercise.ref,
        name: exercise.name,
        primaryMuscles: exercise.primaryMuscles,
        secondaryMuscles: exercise.secondaryMuscles,
        equipment: exercise.equipment,
        starred: starred(exercise.ref),
        mark: null,
      })),
    ...own
      .filter((exercise) => !exercise.archived)
      .map((exercise) => ({
        ref: exercise.ref,
        name: exercise.name,
        primaryMuscles: exercise.primaryMuscles,
        secondaryMuscles: exercise.secondaryMuscles,
        equipment: exercise.equipment,
        starred: starred(exercise.ref),
        mark: markOf(exercise),
      })),
  ];
  return items.sort((a, b) => a.name.localeCompare(b.name, "en"));
}

export function settingsViewOf(row: ExerciseSettings | undefined): ExerciseSettingsView {
  return {
    records: row?.records ?? null,
    restSeconds: row?.restSeconds ?? null,
    stepKg: row?.stepKg ?? null,
    note: row?.note ?? null,
  };
}

/** The member's settings for an exercise, changed as the screen asks, to send whole. */
export function settingsRequest(
  row: ExerciseSettings | undefined,
  change: Partial<ExerciseSettingsView & { starred: boolean }>,
): PutExerciseSettingsRequest {
  return {
    version: row?.version ?? null,
    starred: change.starred ?? row?.starred ?? false,
    restSeconds: change.restSeconds !== undefined ? change.restSeconds : (row?.restSeconds ?? null),
    stepKg: change.stepKg !== undefined ? change.stepKg : (row?.stepKg ?? null),
    records: change.records !== undefined ? change.records : (row?.records ?? null),
    note: change.note !== undefined ? change.note : (row?.note ?? null),
  };
}

/** A catalog exercise opened: whole when the phone has it, or its short form with instructions to come. */
export function catalogDetail(
  exercise: CatalogExercise | CatalogExerciseSummary,
  settings: ExerciseSettings | undefined,
  imageUrl: (imageId: string) => string,
): ExerciseDetail {
  const whole = "instructions" in exercise ? exercise : null;
  return {
    ref: exercise.ref,
    name: exercise.name,
    primaryMuscles: exercise.primaryMuscles,
    secondaryMuscles: exercise.secondaryMuscles,
    equipment: exercise.equipment,
    starred: settings?.starred ?? false,
    mark: null,
    category: exercise.category,
    records: exercise.records,
    level: exercise.level,
    retired: exercise.retired,
    pictures: whole
      ? whole.images.map((image) => ({
          src: imageUrl(image.id),
          credit: {
            source: whole.source,
            license: image.license,
            author: image.author,
            url: image.sourceUrl,
          },
        }))
      : [],
    instructions: whole ? { kind: "steps", steps: whole.instructions } : "offline",
    credit: whole
      ? {
          source: whole.source,
          license: whole.license,
          author: whole.author,
          url: whole.sourceUrl,
        }
      : null,
    settings: settingsViewOf(settings),
  };
}

/** A member's own exercise or a household one, opened. It has no pictures in Phase 3. */
export function ownDetail(
  exercise: OwnExercise,
  settings: ExerciseSettings | undefined,
): ExerciseDetail {
  return {
    ref: exercise.ref,
    name: exercise.name,
    primaryMuscles: exercise.primaryMuscles,
    secondaryMuscles: exercise.secondaryMuscles,
    equipment: exercise.equipment,
    starred: settings?.starred ?? false,
    mark: markOf(exercise),
    category: exercise.category,
    records: exercise.records,
    level: null,
    retired: exercise.archived,
    pictures: [],
    instructions: { kind: "text", text: exercise.instructions },
    credit: null,
    settings: settingsViewOf(settings),
  };
}

export const NEW_EXERCISE: ExerciseDraft = {
  name: "",
  records: "weight_reps",
  equipment: "barbell",
  category: "strength",
  primaryMuscles: [],
  secondaryMuscles: [],
  instructions: "",
  private: false,
};

/** An exercise as its editor starts: the member's own, or a copy (§41.2: a catalog one's lists, not its words). */
export function exerciseDraftOf(
  exercise: OwnExercise | CatalogExerciseSummary,
  copy: boolean,
): ExerciseDraft {
  const own = "visibility" in exercise ? exercise : null;
  return {
    name: exercise.name,
    records: exercise.records,
    equipment: exercise.equipment,
    category: exercise.category,
    primaryMuscles: [...exercise.primaryMuscles],
    secondaryMuscles: [...exercise.secondaryMuscles],
    // A household exercise's words were typed by a member of the house; a
    // catalog one's are their author's, and stay with it.
    instructions: own ? own.instructions : "",
    private: own && !copy ? own.visibility === "private" : false,
  };
}

/** What saving the exercise editor sends, but its ID or version. */
export function exerciseFields(draft: ExerciseDraft): Omit<CreateExerciseRequest, "id"> {
  return {
    name: draft.name.trim(),
    visibility: draft.private ? "private" : "household",
    category: draft.category,
    equipment: draft.equipment,
    records: draft.records,
    primaryMuscles: draft.primaryMuscles,
    secondaryMuscles: draft.secondaryMuscles.filter((m) => !draft.primaryMuscles.includes(m)),
    instructions: draft.instructions.trim(),
  };
}

// Routines (§49).

/** Whether a routine's or a workout's exercise is still in the library the phone holds. */
export function inLibrary(
  ref: string,
  catalog: readonly CatalogExerciseSummary[] | undefined,
  own: readonly OwnExercise[] | undefined,
): boolean {
  if (ref.startsWith("catalog:")) {
    // Before the catalog arrives, nothing is called gone.
    if (!catalog) return true;
    const found = catalog.find((exercise) => exercise.ref === ref);
    return found !== undefined && !found.retired;
  }
  if (!own) return true;
  return own.some((exercise) => exercise.ref === ref && !exercise.archived);
}

/** The weekdays a plan's weeks put a routine on, Monday first. */
export function daysOnPlan(plan: TrainingPlan | null, routineId: string): Weekday[] {
  if (!plan) return [];
  return WEEKDAYS.filter((day) => plan.weeks.some((week) => week[day] === routineId));
}

/** The last day each routine was started on, from the workouts the phone holds. */
export function lastUsedByRoutine(workouts: readonly Workout[]): Map<string, LocalDate> {
  const last = new Map<string, LocalDate>();
  for (const { workout } of workouts) {
    if (workout.deletedAt !== null || workout.routineId === null) continue;
    const before = last.get(workout.routineId);
    if (!before || workout.localDate > before) last.set(workout.routineId, workout.localDate);
  }
  return last;
}

export type RoutineContext = {
  units: TrainingUnits;
  catalog: readonly CatalogExerciseSummary[] | undefined;
  own: readonly OwnExercise[] | undefined;
  settings: Map<string, ExerciseSettings>;
  plan: TrainingPlan | null;
  lastUsed: Map<string, LocalDate>;
  /** Where a routine's timer opens: the timers' own screens. */
  timerLink: Target;
};

export function routineView(routine: Routine, context: RoutineContext): RoutineView {
  return {
    id: routine.id,
    name: routine.name,
    note: routine.note,
    items: routine.items.map((item) => routineItemView(item, context)),
    timer: routine.timer ? { label: wholeLine(routine.timer), target: context.timerLink } : null,
    lastUsed: context.lastUsed.get(routine.id) ?? null,
    onPlan: daysOnPlan(context.plan, routine.id),
  };
}

function routineItemView(item: RoutineItem, context: RoutineContext): RoutineItemView {
  return {
    id: item.id,
    exerciseRef: item.exerciseRef,
    name: item.name,
    records: item.records,
    superset: item.superset,
    note: item.note,
    rule: item.rule,
    stepKg: context.settings.get(item.exerciseRef)?.stepKg ?? usualStepKg(context.units.lift),
    retired: !inLibrary(item.exerciseRef, context.catalog, context.own),
    sets: item.sets.map((set) => ({ ...set })),
  };
}

/** The timers a routine can carry, by value (§51): its own, and each kind's starting shape. */
export function timerChoices(current: TimerShape | null): { value: string; label: string }[] {
  return [
    ...(current ? [{ value: "current", label: wholeLine(current) }] : []),
    ...RUN_KINDS.map((kind) => ({
      value: kind,
      label: `${kindName(kind)} · ${wholeLine(STARTING_SHAPES[kind])}`,
    })),
  ];
}

/** The timer a value of `timerChoices()` names. */
export function timerOfChoice(value: string, current: TimerShape | null): TimerShape | null {
  if (value === "") return null;
  if (value === "current") return current;
  return (RUN_KINDS as readonly string[]).includes(value)
    ? STARTING_SHAPES[value as RunKind]
    : current;
}

/** "1:30", "90", "1:02:03" read as seconds; null for anything else. */
export function secondsOf(typed: string): number | null {
  const text = typed.trim();
  if (text === "") return null;
  if (!/^\d+(:\d{1,2}){0,2}$/.test(text)) return null;
  return text.split(":").reduce((total, part) => total * 60 + Number(part), 0);
}

/** A number typed, or null when nothing or something else was typed. */
function numberOf(typed: string): number | null {
  const text = typed.trim();
  if (text === "") return null;
  const n = Number(text);
  return Number.isFinite(n) ? n : null;
}

/** A planned set as typed, in stored units. Fields its exercise leaves out are sent as null. */
export function plannedSetOf(set: SetDraft, units: TrainingUnits): PlannedSet {
  const weight = numberOf(set.weight);
  const reps = numberOf(set.reps);
  const distance = numberOf(set.distance);
  return {
    id: set.id,
    kind: set.kind,
    // Only a work set carries a starting weight.
    weightKg:
      set.kind !== "work" || weight === null
        ? null
        : units.lift === "kg"
          ? weight
          : convert(weight, "lb", "kg"),
    reps: reps === null ? null : Math.round(reps),
    durationS: secondsOf(set.time),
    distanceM: distance === null ? null : units.distance === "km" ? distance : distance * 0.9144,
  };
}

/** The routine editor's draft as a request's fields, but its ID or version. */
export function routineFields(
  draft: RoutineDraft,
  units: TrainingUnits,
  currentTimer: TimerShape | null,
): Pick<Routine, "name" | "note" | "items" | "timer"> {
  return {
    name: draft.name.trim(),
    note: draft.note.trim() === "" ? null : draft.note.trim(),
    items: draft.items.map((item: ItemDraft) => {
      const sets = item.sets.map((set) => plannedSetOf(set, units));
      return {
        id: item.id,
        exerciseRef: item.exerciseRef,
        name: item.name,
        records: item.records,
        superset: item.superset,
        note: item.note,
        rule: item.rule,
        // A field the exercise does not record is never sent.
        sets: sets.map((set) => keepRecorded(set, item.records)),
      };
    }),
    timer: timerOfChoice(draft.timer, currentTimer),
  };
}

const RECORDED: Record<RoutineItem["records"], readonly (keyof PlannedSet)[]> = {
  weight_reps: ["weightKg", "reps"],
  reps: ["reps"],
  weighted_reps: ["weightKg", "reps"],
  time: ["durationS"],
  distance_time: ["distanceM", "durationS"],
};

function keepRecorded(set: PlannedSet, records: RoutineItem["records"]): PlannedSet {
  const kept = RECORDED[records];
  return {
    id: set.id,
    kind: set.kind,
    weightKg: kept.includes("weightKg") ? set.weightKg : null,
    reps: kept.includes("reps") ? set.reps : null,
    durationS: kept.includes("durationS") ? set.durationS : null,
    distanceM: kept.includes("distanceM") ? set.distanceM : null,
  };
}

/** The value a routine's timer starts the editor at. */
export function timerValueOf(routine: Pick<Routine, "timer"> | null): string {
  return routine?.timer ? "current" : "";
}

/**
 * A new item for an exercise picked from the chooser (§49): one work set,
 * and "Add weight when every set is done" where it records weight and reps.
 */
export function newItem(
  exercise: ExerciseListItem,
  records: RoutineItem["records"],
  stepKg: number,
  newId: () => string,
): ItemDraft {
  const weighted = records === "weight_reps";
  return {
    id: newId(),
    exerciseRef: exercise.ref,
    name: exercise.name,
    records,
    superset: null,
    note: null,
    rule: weighted ? { kind: "add_when_done" } : { kind: "none" },
    stepKg,
    retired: false,
    sets: [
      {
        id: newId(),
        kind: "work",
        weight: "",
        reps: records === "time" || records === "distance_time" ? "" : "8",
        time: "",
        distance: "",
      },
    ],
  };
}

// Plans (§50).

/** The plan the plan screen shows: the one in force today, or else the next to start. */
export function shownPlan(plans: readonly TrainingPlan[], today: LocalDate): TrainingPlan | null {
  const now = planInForce(plans, today);
  if (now) return now;
  const ahead = plans
    .filter((plan) => plan.startsOn > today)
    .sort((a, b) =>
      a.startsOn === b.startsOn ? (a.id < b.id ? -1 : 1) : a.startsOn < b.startsOn ? -1 : 1,
    );
  return ahead[0] ?? null;
}

export function planView(
  plan: TrainingPlan,
  routines: readonly Pick<Routine, "id" | "name">[],
  today: LocalDate,
): PlanView {
  const names = new Map(routines.map((routine) => [routine.id, routine.name]));
  let deleted = false;
  const weeks = plan.weeks.map(
    (week) =>
      Object.fromEntries(
        WEEKDAYS.map((day) => {
          const id = week[day];
          if (id === null) return [day, null];
          const name = names.get(id);
          if (name === undefined) deleted = true;
          return [day, name ?? null];
        }),
      ) as Record<Weekday, string | null>,
  );
  const started = plan.startsOn <= today;
  return {
    name: plan.name,
    weeks,
    startsOn: plan.startsOn,
    endsOn: plan.endsOn,
    currentWeek: started ? planWeekIndex(plan, today) + 1 : null,
    today: weekdayOf(today),
    routineDeleted: deleted,
  };
}

/**
 * The plan editor's start: a copy of the plan shown, starting today or on its
 * own later start (§50: changing it saves a new plan from today), with a
 * deleted routine's days left as nothing.
 */
export function planDraftOf(
  plan: TrainingPlan | null,
  routines: readonly Pick<Routine, "id">[],
  today: LocalDate,
): PlanDraft {
  const empty = () =>
    Object.fromEntries(WEEKDAYS.map((day) => [day, null])) as Record<Weekday, string | null>;
  if (!plan) return { name: "", weeks: [empty()], startsOn: today, endsOn: "" };
  const ids = new Set(routines.map((routine) => routine.id));
  return {
    name: plan.name,
    weeks: plan.weeks.map(
      (week) =>
        Object.fromEntries(
          WEEKDAYS.map((day) => {
            const id = week[day];
            return [day, id !== null && ids.has(id) ? id : null];
          }),
        ) as Record<Weekday, string | null>,
    ),
    startsOn: plan.startsOn > today ? plan.startsOn : today,
    endsOn: plan.endsOn !== null && plan.endsOn >= today ? plan.endsOn : "",
  };
}

export function planFields(
  draft: PlanDraft,
): Pick<TrainingPlan, "name" | "weeks" | "startsOn" | "endsOn"> {
  return {
    name: draft.name.trim(),
    weeks: draft.weeks.map((week) => ({ ...week }) as PlanWeek),
    startsOn: draft.startsOn,
    endsOn: draft.endsOn === "" ? null : draft.endsOn,
  };
}

/**
 * "Stop this plan" (§50): it ends yesterday. A plan that has not begun
 * before today has no yesterday to end on, and is removed instead.
 */
export function stopOf(plan: TrainingPlan, today: LocalDate): { endsOn: LocalDate } | "delete" {
  const yesterday = addDays(today, -1);
  return plan.startsOn > yesterday ? "delete" : { endsOn: yesterday };
}

// Exercise library and Credits (§55).

const SOURCE_FACTS: Record<
  ExerciseSource,
  { license: ContentLicense; licenseUrl: string; url: string; pictures: boolean }
> = {
  free_exercise_db: {
    license: "unlicense",
    licenseUrl: "https://unlicense.org/",
    url: "https://github.com/yuhonas/free-exercise-db",
    // Its pictures are not cleared, so none is brought in (the plan's decision 1).
    pictures: false,
  },
  wger: {
    // Each of its entries names its own license; most are this one.
    license: "cc-by-sa-4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
    url: "https://wger.de/",
    pictures: true,
  },
};

/** A source's card: what it is, and what it gave this install when last read. */
export function sourceOf(status: CatalogSourceStatus, timeZone: string): CatalogSource {
  return {
    source: status.source,
    ...SOURCE_FACTS[status.source],
    last:
      status.lastImportedAt === null
        ? null
        : {
            day: strings.formatDay(localDateIn(timeZone, new Date(status.lastImportedAt))),
            exercises: status.exercises,
            pictures: status.pictures,
          },
  };
}

/** An import as Exercise library shows it (§55.1). */
export function catalogImportOf(
  view: CatalogImportView | null,
  sources: readonly CatalogSourceStatus[],
): CatalogImport {
  if (view === null) return { state: "idle" };
  const counts = view.counts;
  switch (view.status) {
    case "working": {
      const progress = view.progress;
      const done = progress?.done ?? 0;
      const total = Math.max(progress?.total ?? done, done, 1);
      if (progress?.phase === "pictures" || progress?.phase === "finishing") {
        return { state: "pictures", done: progress.phase === "finishing" ? total : done, total };
      }
      return { state: "reading", done, total };
    }
    case "done":
      return {
        state: "done",
        added: counts.added,
        updated: counts.updated,
        retired: counts.retired,
        pictures: counts.picturesAdded,
        leftOut: { license: counts.leftOut.license ?? 0, notImage: counts.leftOut.not_image ?? 0 },
      };
    case "failed":
      // A member who stopped being an admin has the import stopped, and the screen says so.
      if (view.failure === "not_admin") return { state: "stopped" };
      return {
        state: "failed",
        stage: view.progress?.phase === "exercises" || !view.progress ? "reading" : "pictures",
        kept: sources.reduce((sum, source) => sum + source.exercises, 0),
      };
    case "cancelled":
      return { state: "stopped" };
  }
}
