import {
  DEFAULT_SETTINGS,
  KG_BAR,
  LB_BAR,
  LIMITS,
  type LocalDate,
  newId,
  pauseTimer,
  type Routine,
  resumeTimer,
  type SetValues,
  setProblem,
  skipLeadIn,
  startTimer,
  stopTimer,
  type TimedResult,
  timerResult,
  timerState,
  trainingSettingsOf,
  usualStepKg,
} from "@fitnessflare/schema";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMe } from "../../../api/queries";
import { useSignedOut } from "../../../api/session";
import {
  createRoutine,
  putExerciseSettings,
  updateRoutine,
  workoutFromLists,
  workoutQuery,
} from "../../../api/training";
import { useOnline } from "../../../api/useOnline";
import { syncStateOf, useSending } from "../../../api/workoutSender";
import {
  finishWorkout,
  isOpen,
  removeExercise,
  useWaitingWorkouts,
  type WaitingWorkout,
  type WorkoutDraft,
  workoutStore,
} from "../../../api/workoutStore";
import { SignedInFrame } from "../../../shell/SignedInFrame";
import { strings } from "../../../strings";
import type { Target } from "../../../ui/AppLink";
import { Card } from "../../../ui/Card";
import { ScreenProblem } from "../../../ui/ScreenProblem";
import { Skeleton } from "../../../ui/Skeleton";
import { momentOf } from "../../check-in/format";
import { makeTone, makeWakeLock } from "../../check-in/timerDevice";
import { phoneTimeZone, useToday } from "../../today/useToday";
import { useNoAlert } from "../alertKeeper";
import { settingsRequest } from "../fromServer";
import { ExerciseChooserSheet } from "../library/ExerciseChooserSheet";
import { trainingLinks } from "../links";
import { TimerPanel } from "../TimerScreens";
import { useTimerSignals } from "../timerSignals";
import { offerOf, useAlerts } from "../useAlerts";
import { useTrainingData } from "../useTrainingData";
import { workoutLink } from "./addresses";
import { readDistance, readLift, readReps, readClock as readTyped } from "./format";
import {
  draftOfWorkout,
  finishSummaryOf,
  type PastEntry,
  routineItemsOf,
  type SetExtras,
  type WorkoutContext,
  workoutViewOf,
} from "./fromStore";
import { GuideScreen } from "./GuideScreen";
import { GuideView } from "./GuideView";
import { guidePlace, lastDoneExercise, setsLeft } from "./guide";
import {
  addExercises,
  addSet,
  addWarmUps,
  BAR_EQUIPMENT,
  type ExerciseChoice,
  exercisesOf,
  lastDoneAt,
  leaveSuperset,
  makeSuperset,
  missingField,
  moveExercise,
  nextSet,
  removeSet,
  rename,
  replaceExercise,
  restoreDeleted,
  restsAfter,
  rounder,
  setKind,
  setNote,
  setsOf,
  setValues,
  tick,
} from "./live";
import { PlatesSheet } from "./PlatesSheet";
import { usePast } from "./past";
import {
  countedDown,
  countedSeconds,
  keepClock,
  moveRest,
  readClock,
  restFrom,
  type WorkoutClock,
} from "./rest";
import type { SetField } from "./SetRow";
import { SummaryScreen } from "./SummaryScreen";
import type { FinishSummary, SyncState, TrainingUnits } from "./types";
import { type StartedFrom, useStartWorkout } from "./useStartWorkout";
import { type WorkoutActions, WorkoutScreen, type WorkoutSheet } from "./WorkoutScreen";

/*
 * A workout on real data (T3.14; feature spec §42 to §48, §53): logged as it
 * happens, read once finished, and changed afterwards. Every change goes to
 * the phone's store first (`workoutStore.ts`), which the sender sends when it
 * can, so nothing here waits on a connection. A finished workout the phone no
 * longer holds is read from the server, or from the days the phone keeps.
 */

const w = strings.workout;

/** How long the Undo band stays (§38.1). */
const UNDO_MS = 5000;

/** Opened this long after its last change, an open workout asks "Still going?" first (§43.6, Default). */
const STILL_GOING_MS = 12 * 60 * 60 * 1000;

/** Where "Done" and the back link lead, by where the workout was started. */
const BACK: Record<StartedFrom, { label: string; target: Target }> = {
  today: { label: strings.shell.places.today, target: { to: "/today" } },
  training: { label: strings.training.place.title, target: trainingLinks.place },
  log: { label: strings.shell.places.log, target: { to: "/log" } },
  history: { label: w.history.title, target: trainingLinks.history },
};

/** The lighter bars offered on the plates sheet for this once (§46.2), after the member's own. */
const LB = 0.45359237;
const OTHER_BARS = { lb: [LB_BAR, 35 * LB, 25 * LB, 15 * LB], kg: [KG_BAR, 15, 10] };

export function WorkoutPage({
  id,
  from,
  added = false,
  guide = false,
}: {
  id: string;
  from?: StartedFrom;
  added?: boolean;
  /** Shown as the guide (§52), one step at a time, while the workout is open. */
  guide?: boolean;
}) {
  const me = useMe();
  const memberId = me.data?.member.id;
  const records = useWaitingWorkouts(memberId);
  const record = records.find((each) => each.id === id);
  // The guide is only for a workout under way; a finished one shows its list.
  const guiding = guide && record !== undefined && isOpen(record);
  const back = guiding
    ? { label: w.guide.backShort, target: workoutLink(id, from) }
    : BACK[from ?? "training"];
  // After finishing, the summary takes the screen and its title (§43.7).
  const [finished, setFinished] = useState(false);
  const title = finished
    ? w.summary.title
    : guiding
      ? w.guide.title
      : (record?.workout.name ?? w.title);
  return (
    <SignedInFrame place="training" title={title} back={back}>
      {(signedIn) => (
        <WorkoutContent
          key={`${signedIn.member.id} ${id}`}
          memberId={signedIn.member.id}
          timeZone={signedIn.member.timeZone}
          id={id}
          record={record}
          storeRead={
            records.length > 0 || workoutStore()?.snapshot(signedIn.member.id) !== undefined
          }
          back={BACK[from ?? "training"].target}
          from={from}
          added={added}
          guide={guiding}
          onSummary={setFinished}
        />
      )}
    </SignedInFrame>
  );
}

/** The workout, from the store when the phone holds it, else from the server or the kept days. */
function useWorkoutSource(memberId: string, id: string, record: WaitingWorkout | undefined) {
  const queryClient = useQueryClient();
  const server = useQuery({ ...workoutQuery(memberId, id), enabled: !record });
  const listed = record ? undefined : workoutFromLists(queryClient, memberId, id);
  const answer = server.data ?? listed;
  const draft: WorkoutDraft | null = record
    ? { workout: record.workout, exercises: record.exercises, sets: record.sets }
    : answer
      ? draftOfWorkout(answer)
      : null;
  return { draft, server, answer };
}

function WorkoutContent({
  memberId,
  timeZone,
  id,
  record,
  storeRead,
  back,
  from,
  added,
  guide,
  onSummary,
}: {
  memberId: string;
  timeZone: string;
  id: string;
  record: WaitingWorkout | undefined;
  storeRead: boolean;
  back: Target;
  from: StartedFrom | undefined;
  added: boolean;
  guide: boolean;
  onSummary: (shown: boolean) => void;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const online = useOnline();
  const signedOut = useSignedOut();
  const sending = useSending(memberId, id);
  const today = useToday();
  const data = useTrainingData(memberId, today);
  const starter = useStartWorkout(memberId, "history");
  const { draft, server, answer } = useWorkoutSource(memberId, id, record);

  const settings = data.settings.data?.settings ?? DEFAULT_SETTINGS;
  const training = trainingSettingsOf(settings);
  const units: TrainingUnits = { weight: data.units.lift, distance: data.units.distance };

  const refs = useMemo(
    () => (draft ? exercisesOf(draft).map((row) => row.exerciseRef) : []),
    [draft],
  );
  const pastOf = usePast(memberId, refs);
  const routine: Routine | null =
    (draft?.workout.routineId &&
      data.routines.data?.routines.find((each) => each.id === draft.workout.routineId)) ||
    null;

  const catalogByRef = useMemo(
    () => new Map((data.catalog.data?.exercises ?? []).map((row) => [row.ref, row])),
    [data.catalog.data],
  );
  const ownByRef = useMemo(
    () => new Map((data.exercises.data?.exercises ?? []).map((row) => [row.ref, row])),
    [data.exercises.data],
  );
  const stepOf = useCallback(
    (ref: string) => data.byRef.get(ref)?.stepKg ?? usualStepKg(units.weight),
    [data.byRef, units.weight],
  );
  const ctx: WorkoutContext = {
    units,
    formula: training.oneRepFormula,
    pastOf,
    stepOf,
    noteOf: (ref) => data.byRef.get(ref)?.note ?? null,
    barOf: (ref) => {
      const equipment = catalogByRef.get(ref)?.equipment ?? ownByRef.get(ref)?.equipment;
      return equipment !== undefined && BAR_EQUIPMENT.includes(equipment);
    },
    retiredOf: (ref) => {
      const catalog = catalogByRef.get(ref);
      if (catalog) return catalog.retired;
      const own = ownByRef.get(ref);
      if (own) return own.archived;
      // Known to neither list once both are read: it has left the library.
      return Boolean(data.catalog.data && data.exercises.data);
    },
    routine,
  };

  // What the page keeps beside the workout: the clock, a field missing, the sheets.
  const [clock, setClockState] = useState<WorkoutClock>(() =>
    readClock(localStorage, memberId, id),
  );
  const setClock = useCallback(
    (next: (was: WorkoutClock) => WorkoutClock) =>
      setClockState((was) => {
        const value = next(was);
        keepClock(localStorage, memberId, value);
        return value;
      }),
    [memberId],
  );
  // Alerts on a locked phone on the rest band (plan §8.1, T3.34): offered once, and said when there is none.
  const alerts = useAlerts(memberId);
  const restOffer = offerOf(alerts, memberId);
  const restNoAlert = useNoAlert(memberId, "rest");
  const [missing, setMissing] = useState<SetExtras["missing"]>({});
  const [assisted, setAssisted] = useState<Record<string, boolean>>({});
  const [sheet, setSheet] = useState<WorkoutSheet | null>(null);
  const [editing, setEditing] = useState(added);
  const [choosing, setChoosing] = useState<{ replace: string | null } | null>(null);
  const [plates, setPlates] = useState<{ exerciseId: string; barKg: number } | null>(null);
  const [undo, setUndo] = useState<{ message: string; at: string } | null>(null);
  const [summary, setSummary] = useState<FinishSummary | null>(null);
  const [summaryNote, setSummaryNote] = useState("");
  useEffect(() => onSummary(summary !== null), [summary, onSummary]);
  const [updated, setUpdated] = useState<"done" | "failed" | null>(null);
  const [updating, setUpdating] = useState(false);
  const [timerEnding, setTimerEnding] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const tone = useRef(makeTone());
  const wake = useRef(makeWakeLock());
  const hiddenAt = useRef<number | null>(null);

  const at = () => new Date().toISOString();
  const open = record ? isOpen(record) : false;
  const live = open;
  const mode = live ? "live" : editing ? "edit" : "record";

  // The time gone, the rest and a timed set are drawn from the clock each second;
  // a routine's timer a quarter of a second, so its seconds never look skipped.
  const timerRuns = live && clock.timer !== undefined && clock.timer !== null;
  useEffect(() => {
    if (!live) return;
    const timer = setInterval(() => setNow(Date.now()), timerRuns ? 250 : 1000);
    return () => clearInterval(timer);
  }, [live, timerRuns]);
  // The routine's timer sounds at each change, as a timer does (§51); the workout keeps the screen awake.
  const signals = useTimerSignals(live ? (clock.timer ?? null) : null, now, {
    sound: training.sound,
    keepAwake: false,
  });

  // The screen kept awake while a workout is open, where the member chose it (§54).
  useEffect(() => {
    const lock = wake.current;
    if (live && training.keepAwake) lock.hold();
    else lock.release();
    return () => lock.release();
  }, [live, training.keepAwake]);
  useEffect(() => () => tone.current.close(), []);

  // A rest that ended while the app was away is said once (§44).
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt.current = Date.now();
        return;
      }
      const away = hiddenAt.current;
      hiddenAt.current = null;
      setClock((was) => {
        if (!was.rest || away === null || was.lockedLineShown) return was;
        const ends = Date.parse(was.rest.endsAt);
        if (ends < away || ends > Date.now()) return was;
        return { ...was, rest: { ...was.rest, endedUnseen: true }, lockedLineShown: true };
      });
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [setClock]);

  // Changed elsewhere is said once: read when the member leaves the workout (§53.4).
  const changedElsewhere = record?.changedElsewhere ?? false;
  useEffect(() => {
    if (!changedElsewhere) return;
    return () => void workoutStore()?.seen(memberId, id);
  }, [changedElsewhere, memberId, id]);

  // "Still going?" first, for an open workout last changed more than 12 hours ago (§43.6).
  const askedStill = useRef(false);
  useEffect(() => {
    if (!record || !isOpen(record) || askedStill.current) return;
    askedStill.current = true;
    if (Date.now() - Date.parse(record.changedAt) > STILL_GOING_MS) {
      setSheet({ kind: "stillGoing", lastChange: record.changedAt });
    }
  }, [record]);

  /** Changes the workout in the store; one the phone does not hold is brought onto it first. */
  const change = useCallback(
    async (edit: (draft: WorkoutDraft) => WorkoutDraft) => {
      const store = workoutStore();
      if (!store) return null;
      if (!record && answer) await store.adopt(memberId, answer);
      return store.change(memberId, id, edit);
    },
    [record, answer, memberId, id],
  );

  // A timed set counting down ends by itself: its time filled and the set ticked (§43.3).
  // biome-ignore lint/correctness/useExhaustiveDependencies: checked as the clock moves.
  useEffect(() => {
    for (const [setId, counting] of Object.entries(clock.counting)) {
      if (countedDown(counting, now)) void stopCounting(setId);
    }
  }, [now]);

  // A routine with a timer starts it with the workout, its lead-in first (§51).
  const routineTimer = routine?.timer && routine.timer.kind !== "rest" ? routine.timer : null;
  const timedNoResult = draft?.workout.kind === "timed" && draft.workout.result === null;
  useEffect(() => {
    if (!live || !routineTimer || !timedNoResult) return;
    setClock((was) => (was.timer ? was : { ...was, timer: startTimer(routineTimer, Date.now()) }));
  }, [live, routineTimer, timedNoResult, setClock]);

  // At the timer's end its result is kept with the workout at once; typed numbers change it (§51).
  const timerDone = clock.timer ? timerState(clock.timer, now).finished : false;
  // biome-ignore lint/correctness/useExhaustiveDependencies: kept once, when the timer ends.
  useEffect(() => {
    const record = clock.timer;
    if (!live || !timerDone || !record || !timedNoResult) return;
    const result = timerResult(record, Date.now());
    void change((d) => (d.workout.result ? d : { ...d, workout: { ...d.workout, result } }));
  }, [timerDone, timedNoResult]);

  // The rest's tone at zero, when timers sound and the app is on screen (§44).
  const rang = useRef<string | null>(null);
  useEffect(() => {
    const rest = clock.rest;
    if (!rest || !training.sound || rang.current === rest.endsAt) return;
    if (Date.parse(rest.endsAt) <= now && document.visibilityState === "visible") {
      rang.current = rest.endsAt;
      if (now - Date.parse(rest.endsAt) < 5000) tone.current.play();
    }
  }, [now, clock.rest, training.sound]);

  if (!draft) {
    if (!storeRead || server.isPending) {
      return (
        <Card>
          <span className="sr-only">{strings.common.loading}</span>
          <Skeleton className="h-6 w-2/3" />
          <Skeleton className="mt-3 h-4 w-1/2" />
        </Card>
      );
    }
    return (
      <ScreenProblem
        title={w.gone.title}
        body={online ? w.gone.body : w.gone.offline}
        onRetry={online ? () => void server.refetch() : undefined}
      />
    );
  }

  const exerciseRow = (exerciseId: string) => draft.exercises.find((row) => row.id === exerciseId);
  const restOf = (exerciseId: string) => {
    const exercise = exerciseRow(exerciseId);
    return (
      clock.restFor[exerciseId] ??
      (exercise ? data.byRef.get(exercise.exerciseRef)?.restSeconds : null) ??
      training.restSeconds
    );
  };
  /** When an added set is done in a finished workout: at its end (§48). */
  const doneAt = () => draft.workout.endedAt ?? at();

  async function stopCounting(setId: string) {
    const counting = clock.counting[setId];
    if (!counting) return;
    const seconds = Math.max(1, countedSeconds(counting, Date.now()));
    setClock((was) => {
      const { [setId]: _gone, ...rest } = was.counting;
      return { ...was, counting: rest };
    });
    await change((d) => tick(setValues(d, setId, { durationS: seconds }), setId, at()));
  }

  const startRest = (seconds: number) =>
    setClock((was) => ({ ...was, rest: restFrom(id, Date.now(), seconds) }));

  const sync: SyncState = syncStateOf(record, sending, signedOut) as SyncState;
  const view = workoutViewOf(
    draft,
    sync,
    ctx,
    { missing, counting: clock.counting },
    {
      changedElsewhere: record?.changedElsewhere,
      deletedElsewhere: record?.deletedElsewhere,
    },
  );
  for (const exercise of view.exercises) {
    exercise.restS = restOf(exercise.id);
    for (const set of exercise.sets) {
      if (assisted[set.id] !== undefined && (set.weightKg ?? 0) === 0)
        set.assisted = assisted[set.id];
    }
  }

  const leave = (target: Target = back) =>
    void navigate({ to: target.to, search: target.search ?? {} } as never);

  const finish = async (endedAt: string) => {
    // A routine's timer still running ends with the workout, and what it reached is kept (§51).
    const timer = clock.timer;
    const outcome: TimedResult | null =
      timer && draft.workout.result === null
        ? timerResult(stopTimer(timer, Date.now()), Date.now())
        : null;
    const before = await change((d) =>
      outcome && d.workout.result === null
        ? { ...d, workout: { ...d.workout, result: outcome } }
        : d,
    );
    if (!before) return;
    const finished = finishWorkout(before, endedAt);
    setSummary(finishSummaryOf(finished, ctx));
    setSummaryNote(finished.workout.note ?? "");
    setClock((was) => ({ ...was, rest: null, counting: {}, timer: null, skipped: [] }));
    await change((d) => finishWorkout(d, endedAt));
    setSheet(null);
  };

  /** A workout's end: now, or its last done set when "now" is past a day from its start. */
  const endNow = () => {
    const nowMs = Date.now();
    const start = Date.parse(draft.workout.startedAt);
    if (nowMs - start <= LIMITS.workoutSeconds * 1000 && nowMs > start) return at();
    const last = lastDoneAt(draft);
    return last && Date.parse(last) > start ? last : new Date(start + 60_000).toISOString();
  };

  const remove = async (
    edit: (d: WorkoutDraft, stamp: string) => WorkoutDraft,
    message: string,
  ) => {
    const stamp = at();
    setSheet(null);
    await change((d) => edit(d, stamp));
    setUndo({ message, at: stamp });
    setTimeout(() => setUndo((was) => (was?.at === stamp ? null : was)), UNDO_MS);
  };

  const discard = async () => {
    const store = workoutStore();
    setSheet(null);
    if (!store) return;
    // One the server has seen is deleted there too; one only here simply goes.
    if (record && Object.keys(record.taken).length === 0) await store.discard(memberId, id);
    else await change((d) => ({ ...d, workout: { ...d.workout, deletedAt: at() } }));
    setClock((was) => ({ ...was, rest: null, counting: {}, timer: null, skipped: [] }));
    leave();
  };

  const onField = (setId: string, field: SetField, text: string) => {
    const set = draft.sets.find((row) => row.id === setId);
    const exercise = set && exerciseRow(set.workoutExerciseId);
    if (!set || !exercise) return;
    const empty = text.trim() === "";
    let patch: Partial<SetValues> & { effort?: number | null } = {};
    switch (field) {
      case "weight": {
        const kg = empty ? null : readLift(text, units.weight);
        if (!empty && kg === null) return;
        const negative =
          exercise.records === "weighted_reps" && (assisted[setId] ?? (set.weightKg ?? 0) < 0);
        patch = { weightKg: kg === null ? null : negative ? -kg : kg };
        break;
      }
      case "reps": {
        const reps = empty ? null : readReps(text);
        if (!empty && (reps === null || reps > LIMITS.setReps)) return;
        patch = { reps };
        break;
      }
      case "time": {
        const seconds = empty ? null : readTyped(text);
        if (!empty && (seconds === null || seconds > LIMITS.setSeconds)) return;
        patch = { durationS: seconds };
        break;
      }
      case "distance": {
        const metres = empty ? null : readDistance(text, units.distance);
        if (!empty && (metres === null || metres > LIMITS.setMetres)) return;
        patch = { distanceM: metres };
        break;
      }
      case "effort": {
        const effort = empty ? null : readReps(text);
        if (!empty && (effort === null || effort < 1 || effort > 10)) return;
        patch = { effort };
        break;
      }
    }
    const next = { ...set, ...patch };
    if (setProblem({ ...next, done: false }, exercise.records) === "weight_range") return;
    setMissing(({ [setId]: _gone, ...rest }) => rest);
    void change((d) => setValues(d, setId, patch));
  };

  const chosen = (refs: string[]): ExerciseChoice[] =>
    refs.flatMap((ref) => {
      const catalog = catalogByRef.get(ref);
      const own = ownByRef.get(ref);
      const name = catalog?.name ?? own?.name;
      if (!name) return [];
      const records =
        data.byRef.get(ref)?.records ?? catalog?.records ?? own?.records ?? "weight_reps";
      return [{ ref, name, records }];
    });
  const pastMap = (ref: string): PastEntry | undefined => pastOf(ref);

  const actions: WorkoutActions = {
    onSheet: setSheet,
    onTick: (setId) => {
      tone.current.prepare();
      const set = draft.sets.find((row) => row.id === setId);
      const exercise = set && exerciseRow(set.workoutExerciseId);
      if (!set || !exercise) return;
      if (set.doneAt === null) {
        const field = missingField(set, exercise.records);
        if (field) {
          setMissing((was) => ({ ...was, [setId]: field }));
          return;
        }
        // With a routine's timer, no rest timer starts (§51).
        if (live && training.restAfterSet && !clock.timer && restsAfter(draft, setId)) {
          startRest(restOf(exercise.id));
        }
      }
      setMissing(({ [setId]: _gone, ...rest }) => rest);
      void change((d) => tick(d, setId, live ? at() : doneAt()));
    },
    onStart: (setId) => {
      tone.current.prepare();
      if (clock.counting[setId]) {
        void stopCounting(setId);
        return;
      }
      const set = draft.sets.find((row) => row.id === setId);
      setClock((was) => ({
        ...was,
        counting: {
          ...was.counting,
          [setId]: { startedAt: at(), plannedS: set?.durationS ?? null },
        },
      }));
    },
    onAddSet: (exerciseId) =>
      void change((d) => {
        const next = addSet(d, exerciseId, newId);
        if (live) return next;
        // Editing afterwards, a set added is done as it is added (§48).
        const added = setsOf(next, exerciseId).at(-1);
        return added && !setsOf(d, exerciseId).some((set) => set.id === added.id)
          ? {
              ...next,
              sets: next.sets.map((s) => (s.id === added.id ? { ...s, doneAt: doneAt() } : s)),
            }
          : next;
      }),
    onAddExercise: () => {
      setSheet(null);
      setChoosing({ replace: null });
    },
    onFinish: () => {
      const sets = exercisesOf(draft).flatMap((row) => setsOf(draft, row.id));
      const done = sets.filter((set) => set.doneAt !== null).length;
      if (done === 0) setSheet({ kind: "finishNothing" });
      else if (done < sets.length) setSheet({ kind: "finishLeft" });
      else void finish(endNow());
    },
    onFinishWithout: () => {
      // "Still going?" ends the workout at its last done set (§43.6); "Finish" ends it now.
      if (sheet?.kind === "stillGoing") {
        const last = lastDoneAt(draft);
        void finish(
          last && Date.parse(last) > Date.parse(draft.workout.startedAt) ? last : endNow(),
        );
      } else {
        void finish(endNow());
      }
    },
    onDiscard: () => void discard(),
    onWarmUps: (exerciseId) => {
      setSheet(null);
      const exercise = exerciseRow(exerciseId);
      if (!exercise) return;
      const onBar = ctx.barOf(exercise.exerciseRef);
      const round = rounder(
        onBar ? { barKg: training.barKg, stock: training.plates } : null,
        stepOf(exercise.exerciseRef),
      );
      void change((d) => addWarmUps(d, exerciseId, onBar ? training.barKg : 0, round, newId, at()));
    },
    onPlates: (exerciseId) => {
      setSheet(null);
      setPlates({ exerciseId, barKg: training.barKg });
    },
    onGuide: () => {
      setSheet(null);
      const link = workoutLink(id, from);
      void navigate({ to: link.to, search: { ...link.search, guide: "1" } } as never);
    },
    onRestLess: () =>
      setClock((was) => (was.rest ? { ...was, rest: moveRest(was.rest, -30, Date.now()) } : was)),
    onRestMore: () =>
      setClock((was) => (was.rest ? { ...was, rest: moveRest(was.rest, 30, Date.now()) } : was)),
    onRestSkip: () => setClock((was) => ({ ...was, rest: null })),
    onUndo: () => {
      const stamp = undo?.at;
      setUndo(null);
      if (stamp) void change((d) => restoreDeleted(d, stamp));
    },
    onPutBack: () => void workoutStore()?.putBack(memberId, id),
    onLetGo: () => {
      void workoutStore()
        ?.discard(memberId, id)
        .then(() => leave());
    },
    onEdit: () => setEditing(true),
    onDoneEditing: () => {
      setEditing(false);
      if (added) leave();
    },
    onAgain: () => starter.again(draft),
    onSaveRoutine: () => {
      const routineId = newId();
      void createRoutine(memberId, {
        id: routineId,
        name: draft.workout.name,
        note: null,
        items: routineItemsOf(draft, null, newId).slice(0, LIMITS.routineExercises),
        timer: null,
      })
        .then(() => {
          void queryClient.invalidateQueries({ queryKey: [memberId, "routines"] });
          leave(trainingLinks.editRoutine(routineId));
        })
        .catch(() => undefined);
    },
    onDelete: () => {
      setSheet(null);
      void change((d) => ({ ...d, workout: { ...d.workout, deletedAt: at() } })).then(() =>
        leave(),
      );
    },
    onField,
    onSign: (setId) => {
      const set = draft.sets.find((row) => row.id === setId);
      if (!set) return;
      if (set.weightKg !== null && set.weightKg !== 0) {
        const flipped = -set.weightKg;
        void change((d) => setValues(d, setId, { weightKg: flipped }));
      } else {
        setAssisted((was) => ({ ...was, [setId]: !(was[setId] ?? false) }));
      }
    },
    onRename: (name) => {
      setSheet(null);
      void change((d) => rename(d, name));
    },
    onNote: (exerciseId, text) => {
      setSheet(null);
      void change((d) => setNote(d, exerciseId, text));
    },
    onRest: (exerciseId, text) => {
      setSheet(null);
      const seconds = text.trim() === "0" ? 0 : readTyped(text);
      if (seconds === null || seconds > LIMITS.restSeconds) return;
      setClock((was) => ({ ...was, restFor: { ...was.restFor, [exerciseId]: seconds } }));
      // With a connection it is the exercise's usual rest from then on (§44).
      const exercise = exerciseRow(exerciseId);
      if (online && exercise) {
        const row = data.byRef.get(exercise.exerciseRef);
        void putExerciseSettings(
          memberId,
          exercise.exerciseRef,
          settingsRequest(row, { restSeconds: seconds }),
        )
          .then(() => queryClient.invalidateQueries({ queryKey: [memberId, "exerciseSettings"] }))
          .catch(() => undefined);
      }
      if (seconds > 0) startRest(seconds);
    },
    onSuperset: (exerciseId, others) => {
      setSheet(null);
      void change((d) => makeSuperset(d, exerciseId, others));
    },
    onLeaveSuperset: (exerciseId) => {
      setSheet(null);
      void change((d) => leaveSuperset(d, exerciseId));
    },
    onMove: (exerciseId, direction) => {
      setSheet(null);
      void change((d) => moveExercise(d, exerciseId, direction));
    },
    onReplace: (exerciseId) => {
      setSheet(null);
      setChoosing({ replace: exerciseId });
    },
    onRemoveExercise: (exerciseId) =>
      void remove(
        (d, stamp) => removeExercise(d, exerciseId, stamp),
        w.history.exerciseRemoved(exerciseRow(exerciseId)?.name ?? ""),
      ),
    onSetKind: (setId, kind) => {
      setSheet(null);
      void change((d) => setKind(d, setId, kind));
    },
    onRemoveSet: (setId) =>
      void remove((d, stamp) => removeSet(d, setId, stamp), w.history.removed),
    onTimes: ({ date, start, minutes }) => {
      const length = Number(minutes);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today) return;
      if (!/^\d{2}:\d{2}$/.test(start)) return;
      if (!Number.isInteger(length) || length < 1 || length > LIMITS.workoutSeconds / 60) return;
      const startedAt = momentOf(`${date}T${start}`, phoneTimeZone());
      const endedAt = new Date(Date.parse(startedAt) + length * 60_000).toISOString();
      void change((d) => ({
        ...d,
        workout: { ...d.workout, localDate: date as LocalDate, startedAt, endedAt },
      }));
    },
  };

  if (summary) {
    return (
      <SummaryScreen
        summary={summary}
        routineName={routine?.name ?? null}
        units={units}
        offline={!online}
        note={summaryNote}
        updating={updating}
        updated={updated}
        onNote={setSummaryNote}
        onUpdateRoutine={() => {
          if (!routine) return;
          setUpdating(true);
          void updateRoutine(memberId, routine.id, {
            version: routine.version,
            name: routine.name,
            note: routine.note,
            items: routineItemsOf(draft, routine, newId).slice(0, LIMITS.routineExercises),
            timer: routine.timer,
            archived: routine.archived,
          })
            .then(() => {
              setUpdated("done");
              void queryClient.invalidateQueries({ queryKey: [memberId, "routines"] });
            })
            .catch(() => setUpdated("failed"))
            .finally(() => setUpdating(false));
        }}
        onDone={() => {
          if (summaryNote.trim() !== (draft.workout.note ?? "")) {
            void change((d) => setNote(d, null, summaryNote));
          }
          leave();
        }}
      />
    );
  }

  // The routine's timer above the exercises (§51).
  const timer = clock.timer;
  const timerPanel =
    live && timer ? (
      <TimerPanel
        record={timer}
        now={now}
        result={draft.workout.result}
        ending={timerEnding}
        onSkip={() =>
          setClock((was) =>
            was.timer ? { ...was, timer: skipLeadIn(was.timer, Date.now()) } : was,
          )
        }
        onPause={() =>
          setClock((was) =>
            was.timer ? { ...was, timer: pauseTimer(was.timer, Date.now()) } : was,
          )
        }
        onResume={() => {
          signals.prepare();
          setClock((was) =>
            was.timer ? { ...was, timer: resumeTimer(was.timer, Date.now()) } : was,
          );
        }}
        onEnd={() => {
          // A stopwatch's Finish is its end; any other kind asks first.
          if (timer.shape.kind === "for_time") {
            setClock((was) =>
              was.timer ? { ...was, timer: stopTimer(was.timer, Date.now()) } : was,
            );
          } else {
            setTimerEnding(true);
          }
        }}
        onKeepGoing={() => setTimerEnding(false)}
        onConfirmEnd={() => {
          setTimerEnding(false);
          setClock((was) =>
            was.timer ? { ...was, timer: stopTimer(was.timer, Date.now()) } : was,
          );
        }}
        onResult={(result) => void change((d) => ({ ...d, workout: { ...d.workout, result } }))}
      />
    ) : undefined;

  // The guide (§52): the same workout, one step at a time, its place worked out from the sets.
  if (guide && live) {
    const skipped = new Set(clock.skipped ?? []);
    const place = guidePlace(view, skipped);
    const toList = () => {
      const link = workoutLink(id, from);
      void navigate({ to: link.to, search: link.search ?? {}, replace: true } as never);
    };
    const skip = (setIds: string[]) =>
      setClock((was) => ({ ...was, skipped: [...(was.skipped ?? []), ...setIds] }));
    const guideActions = {
      onDone: () => (place ? actions.onTick(place.set.id) : undefined),
      onStart: () => (place ? actions.onStart(place.set.id) : undefined),
      onSkipSet: () => (place ? skip([place.set.id]) : undefined),
      onSkipExercise: () => (place ? skip(setsLeft(place.exercise, skipped)) : undefined),
      onBack: toList,
      onRestMore: actions.onRestMore,
      onRestSkip: actions.onRestSkip,
      onFinish: () => {
        toList();
        actions.onFinish();
      },
      onField: actions.onField,
    };
    const resting = !timer && clock.rest !== null && Date.parse(clock.rest.endsAt) > now;
    if (resting && clock.rest) {
      const lastExercise = lastDoneExercise(draft.sets);
      const next = place
        ? place.exercise.id === lastExercise && place.set.kind === "work"
          ? w.guide.nextSet(place.number, place.of)
          : place.exercise.name
        : w.guide.nextFinish;
      return (
        <GuideScreen
          step={{ kind: "rest", endsAt: clock.rest.endsAt, next }}
          units={units}
          now={new Date(now).toISOString()}
          actions={{ ...guideActions, onMoreInstructions: () => undefined }}
        />
      );
    }
    if (!place) {
      return (
        <GuideScreen
          step={{ kind: "done" }}
          units={units}
          now={new Date(now).toISOString()}
          actions={{ ...guideActions, onMoreInstructions: () => undefined }}
        />
      );
    }
    const ref = exerciseRow(place.exercise.id)?.exerciseRef ?? "";
    return (
      <GuideView
        key={place.set.id}
        memberId={memberId}
        exerciseRef={ref}
        place={place}
        data={data}
        units={units}
        now={new Date(now).toISOString()}
        actions={guideActions}
      />
    );
  }

  const platesFor = plates ? exerciseRow(plates.exerciseId) : undefined;
  const platesSet = platesFor
    ? (() => {
        const sets = setsOf(draft, platesFor.id).filter((set) => set.kind === "work");
        return sets.find((set) => set.doneAt === null) ?? sets.at(-1) ?? null;
      })()
    : null;

  return (
    <>
      <WorkoutScreen
        workout={view}
        mode={mode}
        restAlert={{ offer: restOffer, noAlert: restNoAlert }}
        units={units}
        now={new Date(now).toISOString()}
        timeZone={timeZone}
        effortOn={training.effort}
        rest={
          live && clock.rest
            ? {
                endsAt: clock.rest.endsAt,
                ...(clock.rest.endedUnseen ? { endedUnseen: true } : {}),
              }
            : null
        }
        sound={training.sound}
        next={live ? nextSet(draft) : null}
        sheet={sheet}
        undo={undo?.message ?? null}
        offline={!online}
        editDay={mode === "edit" && added}
        guide={live}
        timer={timerPanel}
        actions={actions}
      />
      {choosing ? (
        <ExerciseChooserSheet
          exercises={typeof data.library === "string" ? [] : data.library}
          recent={data.recent}
          onAdd={(list) => {
            const picked = chosen(list);
            setChoosing(null);
            if (choosing.replace) {
              const [first] = picked;
              const replacing = choosing.replace;
              if (first) {
                void change((d) => replaceExercise(d, replacing, first, pastMap, newId, at()));
              }
            } else if (picked.length > 0) {
              void change((d) => addExercises(d, picked, pastMap, newId));
            }
          }}
          onClose={() => setChoosing(null)}
        />
      ) : null}
      {plates && platesSet ? (
        <PlatesSheet
          targetKg={platesSet.weightKg ?? 0}
          barKg={plates.barKg}
          bars={[
            training.barKg,
            ...OTHER_BARS[units.weight].filter((kg) => Math.abs(kg - training.barKg) > 1e-6),
          ]}
          stock={training.plates}
          plateUnit={training.plateUnit}
          units={units}
          setUp={settings.training !== undefined}
          settings={trainingLinks.plates}
          onUse={(kg) => {
            setPlates(null);
            void change((d) => setValues(d, platesSet.id, { weightKg: kg }));
          }}
          onBar={(kg) => setPlates({ ...plates, barKg: kg })}
          onClose={() => setPlates(null)}
        />
      ) : null}
      {starter.sheet}
    </>
  );
}
