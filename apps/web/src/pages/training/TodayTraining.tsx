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
import { useNavigate } from "@tanstack/react-router";
import { activitiesQuery, recentActivitiesQuery, useActivityFiles } from "../../api/activities";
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
import { useOnline } from "../../api/useOnline";
import { syncStateOf } from "../../api/workoutSender";
import { isOpen, useWaitingWorkouts, type WaitingWorkout } from "../../api/workoutStore";
import { openFiles, summaryOf } from "./activities/fromServer";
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
  timeZone,
}: {
  profileId: string;
  date: LocalDate;
  today: LocalDate;
  /** The member's zone, for an activity's name when it has none (T3.24). */
  timeZone: string;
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
  // Activities (T3.24, feature spec §62): the day's, and on today the files to review.
  const online = useOnline();
  const navigate = useNavigate();
  const activitiesAnswer = useQuery(
    kept ? recentActivitiesQuery(profileId, today) : activitiesQuery(profileId, date, date),
  );
  const files = useActivityFiles(profileId, online && date === today);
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
                  return activity ? activityName(activity, timeZone) : null;
                })()
              : null,
          link: trainingLinks.session(enrolment.program, onDay.key),
        }
      : null;

  const activities = (activitiesAnswer.data?.activities ?? [])
    .filter((activity) => activity.localDate === date)
    .sort((x, y) => (x.startedAt < y.startedAt ? -1 : 1))
    .map((activity) => summaryOf(activity, timeZone, trainingLinks.activity(activity.id)));
  const toReview = date === today ? openFiles(files.data?.files) : [];
  const ready = toReview.filter((file) => file.status === "review");

  // Turned off, the card is drawn only on a day with a workout, an activity or a file to review,
  // or while one is open.
  if (
    !training.showOnToday &&
    workouts.length === 0 &&
    !open &&
    activities.length === 0 &&
    toReview.length === 0 &&
    !onDay
  ) {
    return null;
  }

  const day: TrainingDay = {
    date,
    today,
    planned: planned && !doneFromPlan ? planned.name : null,
    open: open
      ? { name: open.workout.name, startedAt: open.workout.startedAt, link: workoutLink(open.id) }
      : null,
    workouts,
    activities,
    toReview:
      toReview.length > 0
        ? {
            count: toReview.length,
            reading: ready.length === 0,
            // One ready opens its review; otherwise the list, in the add sheet.
            link:
              ready.length === 1 && toReview.length === 1
                ? trainingLinks.review((ready[0] as (typeof ready)[number]).id)
                : trainingLinks.addActivity("today"),
          }
        : null,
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
        distanceUnit={settings.data?.settings.units.distance ?? "mi"}
        onAddActivity={() => {
          const target = trainingLinks.addActivity("today");
          void navigate({ to: target.to, search: target.search } as never);
        }}
        activityOffline={!online}
      />
      {starter.sheet}
    </>
  );
}
