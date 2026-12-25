import {
  addDays,
  LIMITS,
  type LocalDate,
  type MeResponse,
  type Workout,
} from "@fitnessflare/schema";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { activitiesQuery, useActivityFiles, useRecentActivities } from "../../../api/activities";
import { useSignedOut } from "../../../api/session";
import { workoutsQuery } from "../../../api/training";
import { useOnline } from "../../../api/useOnline";
import { sendBeforeSignOut, syncStateOf } from "../../../api/workoutSender";
import {
  isWaiting,
  useWaitingWorkouts,
  type WaitingWorkout,
  workoutStore,
} from "../../../api/workoutStore";
import { strings } from "../../../strings";
import { Card } from "../../../ui/Card";
import { Skeleton } from "../../../ui/Skeleton";
import { useToday } from "../../today/useToday";
import { openFiles, pendingOf, summaryOf } from "../activities/fromServer";
import { useLocalFiles } from "../activities/uploads";
import { trainingLinks } from "../links";
import { PLACE_BACK, TrainingFrame } from "../TrainingPages";
import { useTrainingData } from "../useTrainingData";
import { draftOfWorkout, summaryRowOf } from "./fromStore";
import { type OlderState, WorkoutHistoryScreen } from "./HistoryScreen";
import type { SyncState, WorkoutSummary } from "./types";
import { type StartedFrom, useStartWorkout, workoutLink } from "./useStartWorkout";
import { WaitingScreen } from "./WaitingScreen";

/*
 * History and the waiting list on real data (T3.14; feature spec §48, §53.3).
 * Both draw the phone's own store first, so a workout logged with no
 * connection is listed at once; History adds what the server holds, the
 * seven days the phone keeps and older ones a month at a time.
 */

const w = strings.workout;

/** Older history is asked for a month at a time (§48, Default). */
const MONTH_DAYS = LIMITS.workoutRangeDays;

/** After this many months in a row with nothing, History stops asking for older ones. */
const EMPTY_MONTHS_TO_STOP = 3;

/** A record's line (§53.2). */
function syncOf(record: WaitingWorkout | undefined, signedOut: boolean): SyncState {
  return syncStateOf(record, false, signedOut) as SyncState;
}

/**
 * Every workout to list: the phone's own records, and the server's not held
 * here, none deleted, the latest started first.
 */
export function historyRows(
  records: readonly WaitingWorkout[],
  server: readonly Workout[],
  signedOut: boolean,
): WorkoutSummary[] {
  const held = new Set(records.map((record) => record.id));
  const rows: { startedAt: string; row: WorkoutSummary }[] = [];
  for (const record of records) {
    if (record.workout.deletedAt !== null) continue;
    rows.push({
      startedAt: record.workout.startedAt,
      row: summaryRowOf(record, syncOf(record, signedOut), workoutLink(record.id, "history")),
    });
  }
  const seen = new Set<string>();
  for (const answer of server) {
    const id = answer.workout.id;
    if (held.has(id) || seen.has(id) || answer.workout.deletedAt !== null) continue;
    seen.add(id);
    rows.push({
      startedAt: answer.workout.startedAt,
      row: summaryRowOf(draftOfWorkout(answer), { kind: "sent" }, workoutLink(id, "history")),
    });
  }
  return rows.sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1)).map(({ row }) => row);
}

function HistoryContent({ me }: { me: MeResponse }) {
  const profileId = me.member.id;
  const today = useToday();
  const online = useOnline();
  const signedOut = useSignedOut();
  const data = useTrainingData(profileId, today);
  const records = useWaitingWorkouts(profileId);
  const starter = useStartWorkout(profileId, "history");
  const [months, setMonths] = useState(0);
  const sentinel = useRef<HTMLDivElement>(null);

  // Before the seven days the phone keeps, a month at a time, as the list is scrolled.
  const keptFrom = addDays(today, -6);
  const windows = useMemo(
    () =>
      Array.from({ length: months }, (_, index) => {
        const to = addDays(keptFrom, -1 - index * MONTH_DAYS);
        return { from: addDays(to, -(MONTH_DAYS - 1)) as LocalDate, to };
      }),
    [months, keptFrom],
  );
  const older = useQueries({
    queries: windows.map((range) => workoutsQuery(profileId, range.from, range.to)),
  });
  // Activities beside them (T3.24, feature spec §62): the same seven days, then the same months.
  const recentActivities = useRecentActivities(profileId, today);
  const olderActivities = useQueries({
    queries: windows.map((range) => activitiesQuery(profileId, range.from, range.to)),
  });
  const files = useActivityFiles(profileId, online);
  const localFiles = useLocalFiles(profileId);
  const navigate = useNavigate();

  const emptyRun = (() => {
    let run = 0;
    for (let index = older.length - 1; index >= 0; index--) {
      const answer = older[index]?.data;
      const others = olderActivities[index]?.data;
      if (!answer || answer.workouts.length > 0 || (others?.activities.length ?? 0) > 0) break;
      run++;
    }
    return run;
  })();
  const olderState: OlderState = older.some(
    (query) => query.isPending && query.fetchStatus !== "idle",
  )
    ? "loading"
    : older.some((query) => query.isError) || (!online && months === 0)
      ? online
        ? "more"
        : "needsConnection"
      : emptyRun >= EMPTY_MONTHS_TO_STOP
        ? "end"
        : "more";

  useEffect(() => {
    const target = sentinel.current;
    if (!target || olderState !== "more" || !online) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) setMonths((was) => was + 1);
    });
    observer.observe(target);
    return () => observer.disconnect();
  }, [olderState, online]);

  const server = [
    ...(data.workouts.data?.workouts ?? []),
    ...older.flatMap((query) => query.data?.workouts ?? []),
  ];
  const rows =
    data.workouts.isError && !data.workouts.data && records.length === 0
      ? "failed"
      : historyRows(records, server, signedOut);

  const seenActivities = new Set<string>();
  const activityRows = [
    ...(recentActivities.data?.activities ?? []),
    ...olderActivities.flatMap((query) => query.data?.activities ?? []),
  ]
    .filter((activity) => {
      if (seenActivities.has(activity.id)) return false;
      seenActivities.add(activity.id);
      return true;
    })
    .sort((x, y) => (x.startedAt < y.startedAt ? 1 : -1))
    .map((activity) =>
      summaryOf(activity, me.member.timeZone, trainingLinks.activity(activity.id)),
    );

  return (
    <>
      <WorkoutHistoryScreen
        workouts={rows}
        older={olderState}
        units={{ weight: data.units.lift, distance: data.units.distance }}
        onAdd={() => starter.addOn(today)}
        onRetry={() => void data.workouts.refetch()}
        activities={activityRows}
        toReview={[
          ...localFiles,
          ...openFiles(files.data?.files).map((file) =>
            pendingOf(file, { review: trainingLinks.review, activity: trainingLinks.activity }),
          ),
        ]}
        expired={(files.data?.files ?? []).some((file) => file.expired)}
        onAddActivity={() =>
          void navigate({
            to: trainingLinks.addActivity("history").to,
            search: trainingLinks.addActivity("history").search,
          } as never)
        }
      />
      <div ref={sentinel} aria-hidden="true" className="h-px" />
      {starter.sheet}
    </>
  );
}

export function WorkoutHistoryPage() {
  return (
    <TrainingFrame title={w.history.title} back={PLACE_BACK}>
      {(me) => <HistoryContent key={me.member.id} me={me} />}
    </TrainingFrame>
  );
}

/** Whether the phone has promised to keep what the app stores (T3.3): asked once. */
function usePersisted(): boolean | null {
  const [persisted, setPersisted] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const answer = (await navigator.storage?.persisted?.()) ?? true;
        if (live) setPersisted(answer);
      } catch {
        if (live) setPersisted(true);
      }
    })();
    return () => {
      live = false;
    };
  }, []);
  return persisted;
}

function WaitingContent({ me }: { me: MeResponse }) {
  const profileId = me.member.id;
  const queryClient = useQueryClient();
  const online = useOnline();
  const signedOut = useSignedOut();
  const records = useWaitingWorkouts(profileId);
  const persisted = usePersisted();
  const [sending, setSending] = useState(false);
  const [discarding, setDiscarding] = useState<string | null>(null);

  const waiting = records.filter((record) => isWaiting(record) || record.refused !== null);
  const rows = waiting.map((record) =>
    summaryRowOf(record, syncOf(record, signedOut), workoutLink(record.id, "training")),
  );
  return (
    <WaitingScreen
      workouts={rows}
      sending={sending}
      offline={!online}
      storageLine={persisted === false && rows.length > 0}
      discarding={rows.find((row) => row.id === discarding) ?? null}
      onSend={() => {
        setSending(true);
        void sendBeforeSignOut(profileId, queryClient).finally(() => setSending(false));
      }}
      onDiscard={setDiscarding}
      onConfirmDiscard={() => {
        const id = discarding;
        setDiscarding(null);
        if (id) void workoutStore()?.discard(profileId, id);
      }}
      onCancelDiscard={() => setDiscarding(null)}
    />
  );
}

export function WaitingPage() {
  return (
    <TrainingFrame title={w.waiting.title} back={PLACE_BACK}>
      {(me) => <WaitingContent key={me.member.id} me={me} />}
    </TrainingFrame>
  );
}

/** Where closing the start sheet returns to, by where it was opened. */
const START_BACK: Record<StartedFrom, string> = {
  today: "/today",
  training: "/training",
  log: "/log",
  history: "/training/history",
};

function StartContent({
  me,
  from,
  routine,
}: {
  me: MeResponse;
  from: StartedFrom;
  routine?: string;
}) {
  const navigate = useNavigate();
  const close = () => void navigate({ to: START_BACK[from], replace: true } as never);
  const starter = useStartWorkout(me.member.id, from, { replace: true, onClosed: close });
  const started = useRef(false);
  // With a routine it starts at once; otherwise the sheet is opened (§42). A
  // routine not in the copy the phone read back is looked for in the server's
  // answer before the sheet stands in for it: the copy can be a moment older
  // than the routine (T3.29: the end-to-end run's routine starts that never
  // opened, a routine made just after Today's routines were saved).
  const known = routine !== undefined && starter.hasRoutine(routine);
  const settled = routine === undefined || known || starter.routinesFresh;
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when the routines are read.
  useEffect(() => {
    if (started.current || !starter.ready) return;
    if (!settled) {
      starter.readRoutines();
      return;
    }
    started.current = true;
    if (routine) starter.startRoutine(routine);
    else starter.openSheet();
  }, [starter.ready, settled]);
  // Behind the sheet, nothing; while the routines are read or one starts, a placeholder.
  const waiting = !starter.ready || (routine !== undefined && starter.sheet === null);
  return (
    <>
      {waiting ? (
        <Card>
          <span className="sr-only">{strings.common.loading}</span>
          <Skeleton className="h-6 w-2/3" />
        </Card>
      ) : null}
      {starter.sheet}
    </>
  );
}

/**
 * The start sheet at its own address (`/training/start`), for the links that
 * start a workout: the Training place, a routine, the plan's routine and
 * Log's Workout row. It opens the workout in its place.
 */
export function StartPage({ from, routine }: { from: StartedFrom; routine?: string }) {
  return (
    <TrainingFrame title={w.start.title} back={PLACE_BACK}>
      {(me) => <StartContent key={me.member.id} me={me} from={from} routine={routine} />}
    </TrainingFrame>
  );
}
