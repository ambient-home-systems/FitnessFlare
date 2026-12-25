import {
  type LocalDate,
  newId,
  type Routine,
  routineOnDay,
  usualStepKg,
} from "@fitnessflare/schema";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { routineRefs, trainingOnPhone } from "../../../api/training";
import { useOnline } from "../../../api/useOnline";
import {
  finishWorkout,
  isOpen,
  useWaitingWorkouts,
  type WorkoutDraft,
  workoutStore,
} from "../../../api/workoutStore";
import { strings } from "../../../strings";
import { momentOf } from "../../check-in/format";
import { phoneTimeZone, useToday } from "../../today/useToday";
import { lastUsedByRoutine } from "../fromServer";
import { trainingLinks } from "../links";
import { useTrainingData } from "../useTrainingData";
import type { StartedFrom } from "./addresses";
import { draftAgain, draftFromRoutine, emptyDraft, lastDoneAt, partOfDay } from "./live";
import { fetchPast } from "./past";
import { type StartBlock, StartSheet } from "./StartSheet";
import type { RoutineChoice } from "./types";

export { type StartedFrom, startLink, workoutLink } from "./addresses";

/*
 * Starting a workout (T3.14; feature spec §42, §48): from a routine, empty,
 * again from a finished one, or added to an earlier day. The workout exists
 * from the first press: it is put in the phone's store at once and the
 * workout screen opened, with or without a connection. Today, Log and the
 * Training place each call `useStartWorkout()` and draw its sheet.
 */

/** How long a start waits for the exercises' past with a connection before it goes without. */
const PAST_WAIT_MS = 3000;

/** A workout's length when it is added to an earlier day, until the member types its own. */
const ADDED_MINUTES = 60;

/** The time of day a workout added to an earlier day starts at, until the member types its own. */
const ADDED_START = "18:00";

/** The routines as the start sheet lists them: the plan's for today first, then the latest used (§42). */
export function routineChoices(
  routines: readonly Routine[],
  plannedId: string | null,
  lastUsed: Map<string, LocalDate>,
): RoutineChoice[] {
  const live = routines.filter((routine) => !routine.archived);
  const planned = live.find((routine) => routine.id === plannedId);
  const rest = live
    .filter((routine) => routine !== planned)
    .sort((a, b) => {
      const at = lastUsed.get(a.id) ?? "";
      const bt = lastUsed.get(b.id) ?? "";
      if (at !== bt) return at < bt ? 1 : -1;
      return a.name.localeCompare(b.name, "en");
    });
  return [
    ...(planned
      ? [{ id: planned.id, name: planned.name, exercises: planned.items.length, fromPlan: true }]
      : []),
    ...rest.map((routine) => ({
      id: routine.id,
      name: routine.name,
      exercises: routine.items.length,
    })),
  ];
}

export function useStartWorkout(
  profileId: string,
  from: StartedFrom,
  { replace = false, onClosed }: { replace?: boolean; onClosed?: () => void } = {},
) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const today = useToday();
  const online = useOnline();
  const data = useTrainingData(profileId, today);
  const records = useWaitingWorkouts(profileId);
  const open = records.find(isOpen) ?? null;
  const [sheet, setSheet] = useState(false);
  const [block, setBlock] = useState<StartBlock | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const routines = data.routines.data?.routines ?? [];
  const plannedId = routineOnDay(data.plans.data?.plans ?? [], today);
  const stepOf = (ref: string) => data.byRef.get(ref)?.stepKg ?? usualStepKg(data.units.lift);

  const go = (id: string, search: Record<string, string> = {}) =>
    void navigate({
      to: `/training/workout/${encodeURIComponent(id)}`,
      search: { from, ...search },
      replace,
    } as never);

  /** Puts a new workout in the store and opens it; or says why it cannot start. */
  const begin = async (
    make: (base: WorkoutDraft) => Promise<WorkoutDraft> | WorkoutDraft,
    date: LocalDate = today,
    added = false,
  ): Promise<void> => {
    setProblem(null);
    const store = workoutStore();
    if (!store || (!online && !trainingOnPhone(queryClient, profileId))) {
      setBlock("neverOnline");
      setSheet(true);
      return;
    }
    const zone = phoneTimeZone();
    // A workout added afterwards is typed in, finished (§48): today it ends now.
    const earlier = added || date < today;
    const startedAt =
      date < today
        ? momentOf(`${date}T${ADDED_START}`, zone)
        : earlier
          ? new Date(Date.now() - ADDED_MINUTES * 60_000).toISOString()
          : new Date().toISOString();
    const name = strings.workout.start.emptyName[partOfDay(new Date(startedAt).getHours())];
    const base = emptyDraft({ id: newId(), name, date, startedAt });
    try {
      const draft = await make(base);
      if (earlier) {
        draft.workout.endedAt = new Date(
          Date.parse(startedAt) + ADDED_MINUTES * 60_000,
        ).toISOString();
      }
      const answer = await store.start(profileId, draft);
      if ("tooMany" in answer) {
        setBlock("tooManyWaiting");
        setSheet(true);
        return;
      }
      if ("open" in answer) {
        setSheet(true);
        return;
      }
      setSheet(false);
      go(draft.workout.id, earlier ? { added: "1" } : {});
    } catch {
      setProblem(strings.workout.start.failed);
      setSheet(true);
    }
  };

  const fromRoutine = (routine: Routine, date: LocalDate) =>
    begin(async (base) => {
      const past = await fetchPast(queryClient, profileId, routineRefs(routine), PAST_WAIT_MS);
      return draftFromRoutine({
        routine,
        base,
        pastOf: (ref) => past.get(ref),
        stepOf,
        // Nothing is suggested in a workout typed for an earlier day (§45).
        suggest: date === today,
        newId,
      });
    }, date);

  const startRoutine = (id: string, date: LocalDate = today) => {
    const routine = routines.find((each) => each.id === id);
    // A routine no longer there (archived, or another phone's): the sheet offers the rest.
    if (routine) void fromRoutine(routine, date);
    else setSheet(true);
  };

  const startEmpty = (date: LocalDate = today) => void begin((base) => base, date);

  /** "Do it again" (§48): the same exercises and sets, planned, today. */
  const again = (finished: WorkoutDraft) =>
    void begin((base) => draftAgain(finished, base, newId), today);

  /** "Finish it and start another" (§42): the open one ends at its last done set, then the sheet. */
  const finishAndStart = async () => {
    const store = workoutStore();
    if (!store || !open) return;
    const at = lastDoneAt(open) ?? new Date().toISOString();
    const endedAt =
      Date.parse(at) > Date.parse(open.workout.startedAt)
        ? at
        : new Date(Date.parse(open.workout.startedAt) + 60_000).toISOString();
    await store.change(profileId, open.id, (draft) => finishWorkout(draft, endedAt));
  };

  const choices = routineChoices(
    routines,
    plannedId,
    lastUsedByRoutine(data.workouts.data?.workouts ?? []),
  );

  const element: ReactNode = sheet ? (
    <StartSheet
      routines={choices}
      open={open ? open.workout.name : null}
      block={block}
      problem={problem}
      links={{ timers: trainingLinks.timers, waiting: trainingLinks.waiting }}
      onStart={(id) => startRoutine(id)}
      onEmpty={() => startEmpty()}
      onResume={() => {
        setSheet(false);
        if (open) go(open.id);
      }}
      onFinishAndStart={() => void finishAndStart()}
      onClose={() => {
        setSheet(false);
        setBlock(null);
        onClosed?.();
      }}
    />
  ) : null;

  return {
    /** Whether the member's routines have been read, from the server or the phone. */
    ready: data.routines.data !== undefined || data.routines.isError,
    /** Whether this routine is among the routines read so far. */
    hasRoutine: (id: string) => routines.some((each) => each.id === id),
    /**
     * Whether the routines have been asked of the server since this page
     * opened, or cannot be: the copy read back from the phone may be older
     * than a routine made since (on another phone, or a moment before the
     * copy was saved), so a routine missing from it is not yet gone.
     */
    routinesFresh: data.routines.isFetchedAfterMount || data.routines.isError || !online,
    /** Asks the server for the routines again. */
    readRoutines: () => void data.routines.refetch(),
    /** Opens the start sheet (§42). */
    openSheet: () => {
      setBlock(null);
      setSheet(true);
    },
    startRoutine,
    startEmpty,
    again,
    /** "Add a workout" (§48): an empty one for the day, finished, its sets typed in. */
    addOn: (date: LocalDate) => void begin((base) => base, date < today ? date : today, true),
    open,
    sheet: element,
    problem,
  };
}
