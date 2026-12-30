import {
  DEFAULT_SETTINGS,
  LIMITS,
  type LocalDate,
  newId,
  pauseTimer,
  resumeTimer,
  skipLeadIn,
  startTimer,
  stopTimer,
  type TimedResult,
  type TimerRecord,
  type TimerShape,
  timerLength,
  timerState,
  trainingSettingsOf,
} from "@fitnessflare/schema";
import { Navigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useMe } from "../../api/queries";
import {
  isWaiting,
  useWaitingWorkouts,
  type WorkoutDraft,
  workoutStore,
} from "../../api/workoutStore";
import { strings } from "../../strings";
import { Notice } from "../../ui/Notice";
import { timeIn } from "../check-in/format";
import { cannotDo } from "../check-in/timerDevice";
import { phoneTimeZone, useToday } from "../today/useToday";
import { useNoAlert } from "./alertKeeper";
import { trainingLinks } from "./links";
import {
  kindName,
  type LogStatus,
  lengthWords,
  type RunKind,
  STARTING_SHAPES,
  TimerListScreen,
  TimerLoggedScreen,
  TimerResultScreen,
  TimerRunScreen,
  TimerSetupScreen,
} from "./TimerScreens";
import { PLACE_BACK, TrainingFrame } from "./TrainingPages";
import {
  keepLastShape,
  keepTimer,
  readLastShapes,
  readTimer,
  useRunningTimerFor,
  useRunningTimerKind,
} from "./timerKeep";
import { useTimerSignals } from "./timerSignals";
import { offerOf, useAlerts } from "./useAlerts";
import { useTrainingData } from "./useTrainingData";
import { emptyDraft } from "./workout/live";

/*
 * Training's timers on real data (T3.15; feature spec §51). One timer runs at
 * a time on a phone, kept in `localStorage` under the member's ID
 * (`timerKeep.ts`) as a record of moments, so it is worked out from the clock
 * whenever it is drawn: a locked phone, another app or a closed app finds the
 * round it truly reached, or its end and when. "Log it" makes a finished
 * workout of the timed kind in the phone's store, which the sender sends like
 * any other; nothing else here touches the server, so every timer runs with
 * no connection.
 */

const t = strings.timers;

/** How often a running timer is drawn again: often enough that a second never looks skipped. */
const DRAW_MS = 250;

/** The moment a finished timer ended: when it was ended, or when its whole length ran out. */
export function timerEndAt(record: TimerRecord): number {
  if (record.stoppedAt !== null) return record.stoppedAt;
  const length = timerLength(record.shape) ?? 0;
  return record.startedAt + record.pausedMs + record.leadInMs + length * 1000;
}

/**
 * A logged timer as a workout (§51): finished, of the timed kind, named for
 * its kind, from the end of its lead-in to its end, with its result and note.
 */
export function timedWorkout({
  id,
  record,
  result,
  note,
  date,
}: {
  id: string;
  record: TimerRecord;
  result: TimedResult;
  note: string | null;
  date: LocalDate;
}): WorkoutDraft {
  const start = record.startedAt + record.leadInMs;
  const end = Math.min(
    Math.max(timerEndAt(record), start + 1000),
    start + LIMITS.workoutSeconds * 1000,
  );
  const base = emptyDraft({
    id,
    name: kindName(record.shape.kind),
    date,
    startedAt: new Date(start).toISOString(),
  });
  return {
    ...base,
    workout: {
      ...base.workout,
      kind: "timed",
      endedAt: new Date(end).toISOString(),
      result,
      note,
    },
  };
}

/** The clock, moving while a timer is drawn. */
function useNow(running: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setNow(Date.now()), DRAW_MS);
    // Back from a locked phone or another app: drawn at once, from the clock.
    const onVisible = () => setNow(Date.now());
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [running]);
  return now;
}

type Logged = { id: string; name: string; length: string; result: TimedResult };

function TimersContent({ memberId, kind }: { memberId: string; kind: RunKind | null }) {
  // Alerts on a locked phone (plan §8.1, T3.34): offered once, and said when one could not be set.
  const alerts = useAlerts(memberId);
  const alertOffer = offerOf(alerts, memberId);
  const noAlert = useNoAlert(memberId, "timer");
  const today = useToday();
  const data = useTrainingData(memberId, today);
  const training = trainingSettingsOf(data.settings.data?.settings ?? DEFAULT_SETTINGS);
  const records = useWaitingWorkouts(memberId);

  // The timer kept on this phone, and whether it was there when the page opened (found again).
  const [record, setRecordState] = useState<TimerRecord | null>(() =>
    readTimer(localStorage, memberId),
  );
  const [foundAgain] = useState(() => {
    const kept = readTimer(localStorage, memberId);
    return kept !== null && !timerState(kept, Date.now()).finished;
  });
  const setRecord = (next: TimerRecord | null) => {
    keepTimer(localStorage, memberId, next);
    setRecordState(next);
  };
  const [ending, setEnding] = useState(false);
  const [status, setStatus] = useState<LogStatus>("ready");
  const [problem, setProblem] = useState<string | null>(null);
  const [logged, setLogged] = useState<Logged | null>(null);
  const [last, setLast] = useState(() => readLastShapes(localStorage, memberId));

  const now = useNow(record !== null);
  const state = record ? timerState(record, now) : null;
  const signals = useTimerSignals(record, now, {
    sound: training.sound,
    keepAwake: training.keepAwake,
  });

  // A timer that ended while the page was not looking says when it ended (§51).
  const firstSeenDone = useRef<number | null>(null);
  if (state?.finished && firstSeenDone.current === null) firstSeenDone.current = now;
  if (!state?.finished) firstSeenDone.current = null;

  if (logged) {
    const kept = records.find((each) => each.id === logged.id);
    return (
      <TimerLoggedScreen
        name={logged.name}
        length={logged.length}
        result={logged.result}
        day={strings.today.longDay(today)}
        waiting={kept ? isWaiting(kept) : false}
        links={{ today: { to: "/today" }, another: trainingLinks.timers }}
      />
    );
  }

  if (record && state) {
    if (state.finished) {
      const end = timerEndAt(record);
      const away = record.stoppedAt === null && (firstSeenDone.current ?? now) - end > 5000;
      return (
        <>
          {problem ? <Notice problem>{problem}</Notice> : null}
          <TimerResultScreen
            record={record}
            now={now}
            end={{ endedAt: away ? timeIn(new Date(end).toISOString(), phoneTimeZone()) : null }}
            day={strings.today.longDay(today)}
            status={status}
            onLog={(result, note) => {
              const store = workoutStore();
              if (!store) {
                setProblem(t.logFailed);
                return;
              }
              setStatus("logging");
              setProblem(null);
              const draft = timedWorkout({ id: newId(), record, result, note, date: today });
              store
                .start(memberId, draft)
                .then((answer) => {
                  if ("tooMany" in answer) {
                    setProblem(t.tooMany);
                    return;
                  }
                  setRecord(null);
                  setLogged({
                    id: draft.workout.id,
                    name: draft.workout.name,
                    length: lengthWords(
                      (Date.parse(draft.workout.endedAt ?? "") -
                        Date.parse(draft.workout.startedAt)) /
                        1000,
                    ),
                    result,
                  });
                })
                .catch(() => setProblem(t.logFailed))
                .finally(() => setStatus("ready"));
            }}
            onDone={() => setRecord(null)}
          />
        </>
      );
    }
    return (
      <TimerRunScreen
        record={record}
        now={now}
        foundAgain={foundAgain}
        ending={ending}
        noAlert={noAlert}
        onSkip={() => setRecord(skipLeadIn(record, Date.now()))}
        onPause={() => setRecord(pauseTimer(record, Date.now()))}
        onResume={() => {
          signals.prepare();
          setRecord(resumeTimer(record, Date.now()));
        }}
        onEnd={() => setEnding(true)}
        onFinish={() => setRecord(stopTimer(record, Date.now()))}
        onKeepGoing={() => setEnding(false)}
        onConfirmEnd={() => {
          setEnding(false);
          setRecord(stopTimer(record, Date.now()));
        }}
      />
    );
  }

  if (kind) {
    const cannot = cannotDo();
    return (
      <TimerSetupScreen
        kind={kind}
        start={last[kind] ?? STARTING_SHAPES[kind]}
        sound={training.sound}
        cannot={training.keepAwake ? cannot : cannot.filter((what) => what !== "awake")}
        links={{ settings: trainingLinks.settings }}
        alertOffer={alertOffer}
        alertsOn={alerts.state === "on"}
        onStart={(shape: TimerShape) => {
          // The tone is opened by the press that starts the timer (§51).
          signals.prepare();
          keepLastShape(localStorage, memberId, shape);
          setLast(readLastShapes(localStorage, memberId));
          setRecord(startTimer(shape, Date.now()));
        }}
      />
    );
  }

  return (
    <TimerListScreen
      last={last}
      links={{ open: (each) => ({ to: "/training/timers", search: { kind: each } }) }}
    />
  );
}

/**
 * The Timers place (`/training/timers`): the kinds, or with `?kind=` one set
 * up; while a timer is kept on this phone it is that timer, running or at its
 * end, whatever the address asks.
 */
export function TimersPage({ kind }: { kind?: RunKind }) {
  const me = useMe();
  const kept = useRunningTimerKind(me.data?.member.id);
  // A run program session's timer is drawn on the session's own screen (T3.25, §70.2).
  const forSession = useRunningTimerFor(me.data?.member.id);
  const titleKind = kept ?? kind ?? null;
  if (forSession) {
    return <Navigate {...trainingLinks.session(forSession.program, forSession.session)} replace />;
  }
  return (
    <TrainingFrame
      title={titleKind ? kindName(titleKind) : t.title}
      back={kind && !kept ? { label: t.title, target: trainingLinks.timers } : PLACE_BACK}
    >
      {(signedIn) => (
        <TimersContent
          key={`${signedIn.member.id} ${kind ?? ""}`}
          memberId={signedIn.member.id}
          kind={kind ?? null}
        />
      )}
    </TrainingFrame>
  );
}
