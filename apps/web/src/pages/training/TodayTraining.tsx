import {
  DEFAULT_SETTINGS,
  daysBetween,
  type LocalDate,
  routineOnDay,
  trainingSettingsOf,
  workoutDuration,
  workoutSummary,
} from "@fitnessflare/schema";
import { useQuery } from "@tanstack/react-query";
import { useResultActivities } from "../../api/fitness";
import { usePrograms } from "../../api/programs";
import { useSignedOut } from "../../api/session";
import { useSettings } from "../../api/today";
import {
  KEPT_WORKOUT_DAYS,
  recentWorkoutsQuery,
  useRoutines,
  useTrainingPlans,
  workoutsQuery,
} from "../../api/training";
import { syncStateOf } from "../../api/workoutSender";
import { isOpen, useWaitingWorkouts, type WaitingWorkout } from "../../api/workoutStore";
import { phoneTimeZone } from "../today/useToday";
import { trainingLinks } from "./links";
import { programName } from "./programs/format";
import { sessionOnDay } from "./programs/fromServer";
import { activityName } from "./tests/fromServer";
import { type SessionRow, TrainingCard, type TrainingDay } from "./workout/TrainingCard";
import type { SyncState, WorkoutSummary } from "./workout/types";
import { useStartWorkout, workoutLink as workoutLinkFrom } from "./workout/useStartWorkout";

/** A workout's address, from Today. */
const workoutLink = (id: string) => workoutLinkFrom(id, "today");

/** A record kept on this phone, as the card lists it. */
function summaryOfRecord(record: WaitingWorkout, signedOut: boolean): WorkoutSummary {
  const records = new Map(record.exercises.map((e) => [e.id, e.records]));
  const counted = workoutSummary(
    record.sets.filter(
      (set) => !record.exercises.find((e) => e.id === set.workoutExerciseId)?.deletedAt,
    ),
    (set) => records.get(set.workoutExerciseId) ?? "weight_reps",
  );
  return {
    id: record.id,
    name: record.workout.name,
    date: record.workout.localDate,
    durationS: workoutDuration(record.workout.startedAt, record.workout.endedAt),
    setsDone: counted.setsDone,
    volumeKg: counted.volumeKg,
    sync: syncStateOf(record, false, signedOut) as SyncState,
    ...(record.workout.result ? { result: record.workout.result } : {}),
    link: workoutLink(record.id),
  };
}

/**
 * The Training card on Today (feature spec §40), for the day shown: the
 * plan's routine, a workout open on this phone, and the day's finished
 * workouts, from their own answer and from the phone's store. Its failure is
 * its own; the rest of Today stands. "Start" and the workouts lead to the
 * workout screens, which T3.14 connects.
 */
export function TodayTraining({
  profileId,
  date,
  today,
}: {
  profileId: string;
  date: LocalDate;
  today: LocalDate;
}) {
  const settings = useSettings(profileId);
  const plans = useTrainingPlans(profileId);
  const routines = useRoutines(profileId);
  // The phone keeps today and the six days before (§40): one answer for them all.
  const gap = daysBetween(date, today);
  const kept = gap >= 0 && gap < KEPT_WORKOUT_DAYS;
  const week = useQuery(
    kept ? recentWorkoutsQuery(profileId, today) : workoutsQuery(profileId, date, date),
  );
  const records = useWaitingWorkouts(profileId);
  const signedOut = useSignedOut();
  const starter = useStartWorkout(profileId, "today");
  // The run program's session (§62, §70.3): kept on the phone like the rest.
  const programs = usePrograms(profileId);
  const enrolment = programs.data?.current ?? null;
  const onDay = enrolment ? sessionOnDay(enrolment, date, today) : null;
  const doneBy = useResultActivities(
    profileId,
    onDay?.mark?.kind === "activity" ? [onDay.mark.activityId] : [],
  );

  const training = trainingSettingsOf(settings.data?.settings ?? DEFAULT_SETTINGS);
  const plannedId = routineOnDay(plans.data?.plans ?? [], date);
  const planned = (routines.data?.routines ?? []).find((r) => r.id === plannedId) ?? null;
  const open = date === today ? (records.find(isOpen) ?? null) : null;

  const onPhone = new Map(
    records
      .filter(
        (record) =>
          record.workout.localDate === date && !isOpen(record) && !record.workout.deletedAt,
      )
      .map((record) => [record.id, record]),
  );
  const fromServer = (week.data?.workouts ?? []).filter(
    (w) =>
      w.workout.localDate === date &&
      w.workout.deletedAt === null &&
      w.workout.endedAt !== null &&
      !onPhone.has(w.workout.id),
  );
  const workouts: WorkoutSummary[] = [
    ...fromServer.map((w) => ({
      id: w.workout.id,
      name: w.workout.name,
      date: w.workout.localDate,
      durationS: w.workout.durationS,
      setsDone: w.workout.setsDone,
      volumeKg: w.workout.volumeKg,
      sync: { kind: "sent" } as SyncState,
      ...(w.workout.result ? { result: w.workout.result } : {}),
      link: workoutLink(w.workout.id),
      startedAt: w.workout.startedAt,
    })),
    ...[...onPhone.values()].map((record) => ({
      ...summaryOfRecord(record, signedOut),
      startedAt: record.workout.startedAt,
    })),
  ]
    .sort((a, b) => (a.startedAt < b.startedAt ? -1 : 1))
    .map(({ startedAt: _startedAt, ...summary }) => summary);

  // Offered until a workout from it is finished that day (§40).
  const doneFromPlan =
    plannedId !== null &&
    [...fromServer.map((w) => w.workout), ...[...onPhone.values()].map((r) => r.workout)].some(
      (w) => w.routineId === plannedId && w.endedAt !== null,
    );

  // Turned off, the card is drawn only on a day with a workout, or while one is open.
  if (!training.showOnToday && workouts.length === 0 && !open && !onDay) return null;

  const session: SessionRow | null =
    enrolment && onDay
      ? {
          program: programName(enrolment.program),
          week: onDay.week,
          session: onDay.session,
          minutes: onDay.minutes,
          done: onDay.mark !== null,
          doneBy:
            onDay.mark?.kind === "activity"
              ? (() => {
                  const activity = doneBy.get(onDay.mark.activityId);
                  return activity ? activityName(activity, phoneTimeZone()) : null;
                })()
              : null,
          link: trainingLinks.session(enrolment.program, onDay.key),
        }
      : null;

  const day: TrainingDay = {
    date,
    today,
    planned: planned && !doneFromPlan ? planned.name : null,
    open: open
      ? { name: open.workout.name, startedAt: open.workout.startedAt, link: workoutLink(open.id) }
      : null,
    workouts,
    failed: week.isError && !week.data,
    session,
  };
  return (
    <>
      <TrainingCard
        day={day}
        now={new Date().toISOString()}
        links={{ training: trainingLinks.place }}
        onStart={() =>
          planned && !doneFromPlan ? starter.startRoutine(planned.id) : starter.openSheet()
        }
        onAdd={() => starter.addOn(date)}
        onRetry={() => void week.refetch()}
      />
      {starter.sheet}
    </>
  );
}
