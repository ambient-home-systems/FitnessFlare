import {
  DEFAULT_SETTINGS,
  type EnrolmentsResponse,
  type LocalDate,
  type MeResponse,
  newId,
  type ProgramEnrolment,
  type ProgramKey,
  pauseTimer,
  programOf,
  resumeTimer,
  type SessionKey,
  type SessionMarkRequest,
  sessionPlace,
  sessionTimer,
  skipLeadIn,
  startTimer,
  stopTimer,
  type TimerRecord,
  timerState,
  trainingSettingsOf,
  type Weekday,
} from "@fitnessflare/schema";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { ApiError } from "../../../api/client";
import { useResultActivities } from "../../../api/fitness";
import {
  changeWeekdays,
  markSession,
  moveWeek,
  repeatWeek,
  startProgram,
  stopProgram,
  unmarkSession,
  usePrograms,
  useSessionActivities,
} from "../../../api/programs";
import { keys } from "../../../api/queries";
import { useOnline } from "../../../api/useOnline";
import { useForecast } from "../../../api/weather";
import { strings } from "../../../strings";
import { Card } from "../../../ui/Card";
import { ScreenProblem } from "../../../ui/ScreenProblem";
import { useToday } from "../../today/useToday";
import { useNoAlert } from "../alertKeeper";
import { ListLoading } from "../library/LibraryScreen";
import { trainingLinks } from "../links";
import { timerEndAt } from "../TimerPages";
import { TimerRunScreen } from "../TimerScreens";
import { PLACE_BACK, TrainingFrame } from "../TrainingPages";
import { keepTimerFor, readTimer, readTimerFor, useRunningTimerFor } from "../timerKeep";
import { useTimerSignals } from "../timerSignals";
import { useTrainingData } from "../useTrainingData";
import { forecastOf, weatherUnitsOf } from "../weather";
import { programName } from "./format";
import {
  earlierView,
  enrolmentView,
  placeOf,
  sessionActivityView,
  weekNow,
  whereNext,
} from "./fromServer";
import {
  ProgramScreen,
  type ProgramSheet,
  type ProgramStatus,
  ProgramsScreen,
  SessionEndScreen,
  SessionScreen,
  type SessionSheet,
} from "./ProgramScreens";

/*
 * Run programs on real data (T3.25, feature spec §70): the list, a program
 * and a session, on T3.18's routes with the options the owner approved on
 * 24 Dec 2026 (§70.6): a week to begin at, two or three days a week, a week
 * just done offered again, and moving to another week. The programs are
 * kept on the phone, so a session and its timer open with no connection;
 * every change needs one and answers the program as it then is, which is
 * put in the kept answer at once.
 */

const p = strings.programs;
const LIST_BACK = { label: p.back, target: trainingLinks.programs };

function Problem({ onRetry }: { onRetry: () => void }) {
  return <ScreenProblem title={p.loadFailed.title} body={p.loadFailed.body} onRetry={onRetry} />;
}

/** The kept answer with a program as the server now has it. */
function withEnrolment(
  answer: EnrolmentsResponse | undefined,
  enrolment: ProgramEnrolment,
): EnrolmentsResponse {
  const earlier = (answer?.earlier ?? []).filter((row) => row.id !== enrolment.id);
  const current = answer?.current ?? null;
  if (enrolment.endedOn === null) return { current: enrolment, earlier };
  return {
    current: current && current.id !== enrolment.id ? current : null,
    earlier: [enrolment, ...earlier],
  };
}

/**
 * A change to a program, sent, with its answer put in the kept copy: a
 * conflict puts the program as it now is there and says so.
 */
function useChange(profileId: string) {
  const client = useQueryClient();
  const [status, setStatus] = useState<ProgramStatus>("ready");
  const put = (enrolment: ProgramEnrolment) =>
    client.setQueryData<EnrolmentsResponse>(keys.programs(profileId), (old) =>
      withEnrolment(old, enrolment),
    );
  const send = async (
    request: () => Promise<{ enrolment: ProgramEnrolment }>,
    after?: () => void,
  ): Promise<ApiError | null> => {
    setStatus("saving");
    try {
      const { enrolment } = await request();
      put(enrolment);
      setStatus("ready");
      after?.();
      return null;
    } catch (error) {
      const body = error instanceof ApiError ? (error.body as { enrolment?: unknown }) : null;
      if (error instanceof ApiError && error.code === "version_conflict" && body?.enrolment) {
        await client.invalidateQueries({ queryKey: keys.programs(profileId) });
        setStatus("conflict");
        return error;
      }
      setStatus("failed");
      return error instanceof ApiError ? error : null;
    }
  };
  return { status, setStatus, send };
}

// The list (§70.1).

function ProgramsContent({ me }: { me: MeResponse }) {
  const profileId = me.member.id;
  const online = useOnline();
  const programs = usePrograms(profileId);
  if (programs.data === undefined) {
    return programs.isError ? <Problem onRetry={() => void programs.refetch()} /> : <ListLoading />;
  }
  const { current, earlier } = programs.data;
  return (
    <ProgramsScreen
      current={current ? { key: current.program, next: whereNext(current) } : null}
      earlier={earlier.map(earlierView)}
      offline={!online}
      links={{ program: trainingLinks.program }}
    />
  );
}

/** Run programs (feature spec §70.1): the one in progress, which one fits, every program, earlier ones. */
export function ProgramsPage() {
  return (
    <TrainingFrame title={p.title} back={PLACE_BACK}>
      {(me) => <ProgramsContent key={me.member.id} me={me} />}
    </TrainingFrame>
  );
}

// A program (§70.1, §70.3, §70.4, §70.6).

function ProgramContent({ me, programKey }: { me: MeResponse; programKey: ProgramKey }) {
  const profileId = me.member.id;
  const timeZone = me.member.timeZone;
  const online = useOnline();
  const today = useToday();
  const data = useTrainingData(profileId, today);
  const programs = usePrograms(profileId);
  const [sheet, setSheet] = useState<ProgramSheet>(null);
  const { status, setStatus, send } = useChange(profileId);
  const fresh = useRef(newId());
  const current = programs.data?.current ?? null;
  const mine = current?.program === programKey ? current : null;
  const activities = useResultActivities(
    profileId,
    mine
      ? Object.values(mine.done).flatMap((mark) =>
          mark.kind === "activity" ? [mark.activityId] : [],
        )
      : [],
  );
  if (programs.data === undefined) {
    return programs.isError ? <Problem onRetry={() => void programs.refetch()} /> : <ListLoading />;
  }
  const other = current && current.program !== programKey ? current : null;
  const close = () => {
    setSheet(null);
    if (status !== "conflict") setStatus("ready");
  };
  return (
    <ProgramScreen
      programKey={programKey}
      enrolment={mine ? enrolmentView(mine, activities, timeZone) : null}
      other={other ? { key: other.program, week: weekNow(other) } : null}
      today={today}
      distanceUnit={data.units.distance}
      sheet={sheet}
      status={status}
      offline={!online}
      links={{
        session: (key) => trainingLinks.session(programKey, key),
        program: trainingLinks.program,
      }}
      onAskStart={() => {
        setStatus("ready");
        setSheet(other && sheet !== "switch" ? "switch" : "start");
      }}
      onStart={(startsOn: LocalDate, weekdays: Weekday[], firstWeek: number) => {
        void send(
          () =>
            startProgram(profileId, {
              id: fresh.current,
              program: programKey,
              startsOn,
              weekdays,
              firstWeek,
              replaces: other ? { id: other.id, version: other.version, endedOn: today } : null,
            }),
          () => {
            fresh.current = newId();
            setSheet(null);
            // The program stopped by this start is now an earlier one.
            if (other) void programs.refetch();
          },
        ).then((error) => {
          // Another program started elsewhere since this one was read: ask again with it.
          if (error?.code === "program_in_progress") {
            void programs.refetch();
            setSheet("switch");
          }
        });
      }}
      onAskStop={() => setSheet("stop")}
      onStop={() => {
        if (!mine) return;
        void send(
          () => stopProgram(profileId, mine.id, { version: mine.version, endedOn: today }),
          () => setSheet(null),
        );
      }}
      onAskWeekdays={() => setSheet("weekdays")}
      onSaveWeekdays={(weekdays) => {
        if (!mine) return;
        void send(
          () => changeWeekdays(profileId, mine.id, { version: mine.version, weekdays }),
          () => setSheet(null),
        );
      }}
      onRepeatWeek={() => {
        if (!mine) return;
        void send(() => repeatWeek(profileId, mine.id, mine.version));
      }}
      onAskMove={() => setSheet("move")}
      onMove={(week) => {
        if (!mine) return;
        void send(
          () => moveWeek(profileId, mine.id, { version: mine.version, week, day: today }),
          () => setSheet(null),
        );
      }}
      onClose={close}
    />
  );
}

/** A program opened (feature spec §70.1): every week written out, and the member's place on it. */
export function ProgramPage({ programKey }: { programKey: ProgramKey }) {
  return (
    <TrainingFrame title={programName(programKey)} back={LIST_BACK}>
      {(me) => (
        <ProgramContent key={`${me.member.id} ${programKey}`} me={me} programKey={programKey} />
      )}
    </TrainingFrame>
  );
}

// A session (§70.2), and its timer.

/** How often a running timer is drawn again. */
const DRAW_MS = 250;

function useNow(running: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setNow(Date.now()), DRAW_MS);
    const onVisible = () => setNow(Date.now());
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [running]);
  return now;
}

/**
 * The session's timer (§70.2): 3A's Steps timer, kept on the phone with the
 * session it runs, so the band and a phone opened again find it here; at its
 * end, Done or Add it as an activity.
 */
function SessionTimer({
  memberId,
  programKey,
  session,
  record,
  setRecord,
  sound,
  keepAwake,
  status,
  offline,
  onDone,
}: {
  memberId: string;
  programKey: ProgramKey;
  session: SessionKey;
  record: TimerRecord;
  setRecord: (record: TimerRecord | null) => void;
  sound: boolean;
  keepAwake: boolean;
  status: ProgramStatus;
  offline: boolean;
  onDone: () => void;
}) {
  const now = useNow(true);
  const state = timerState(record, now);
  const signals = useTimerSignals(record, now, { sound, keepAwake });
  // A locked phone's alert for the session's timer (plan §8.1, T3.34), and why there is none.
  const noAlert = useNoAlert(memberId, "timer");
  const [ending, setEnding] = useState(false);
  const [foundAgain] = useState(() => {
    const kept = readTimer(localStorage, memberId);
    return kept !== null && !timerState(kept, Date.now()).finished;
  });
  const place = sessionPlace(programOf(programKey), session);
  if (state.finished) {
    const end = timerEndAt(record);
    const seconds = Math.max(
      0,
      (end - record.startedAt - record.leadInMs - record.pausedMs) / 1000,
    );
    // "Add it as an activity": a typed run or walk filled from the timer, which does the session.
    const activity = trainingLinks.sessionActivity({
      program: programKey,
      session,
      startedAt: record.startedAt + record.leadInMs,
      seconds,
    });
    return (
      <SessionEndScreen
        programKey={programKey}
        sessionKey={session}
        seconds={seconds}
        status={status}
        offline={offline}
        links={{ activity }}
        onDone={onDone}
      />
    );
  }
  return (
    <>
      {place ? (
        <Card>
          <p className="text-subhead text-ink-secondary">
            {p.timerOf(programName(programKey), place.week, place.session)}
          </p>
        </Card>
      ) : null}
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
    </>
  );
}

function SessionContent({
  me,
  programKey,
  session,
  timer,
}: {
  me: MeResponse;
  programKey: ProgramKey;
  session: SessionKey;
  timer: boolean;
}) {
  const profileId = me.member.id;
  const timeZone = me.member.timeZone;
  const online = useOnline();
  const today = useToday();
  const data = useTrainingData(profileId, today);
  const training = trainingSettingsOf(data.settings.data?.settings ?? DEFAULT_SETTINGS);
  const programs = usePrograms(profileId);
  const [sheet, setSheet] = useState<SessionSheet>(null);
  const { status, setStatus, send } = useChange(profileId);
  const current = programs.data?.current ?? null;
  const mine = current?.program === programKey ? current : null;
  const marked = useResultActivities(
    profileId,
    mine
      ? Object.values(mine.done).flatMap((mark) =>
          mark.kind === "activity" ? [mark.activityId] : [],
        )
      : [],
  );
  const free = useSessionActivities(profileId, today, mine?.done ?? {}, sheet === "activity");
  // The next hours, asked when the screen opens with a connection (T3.27, §75.2).
  const forecastAnswer = useForecast(profileId, online);

  // The timer kept on this phone for this session, if it is this one's.
  const keptFor = useRunningTimerFor(profileId);
  const ours = keptFor?.program === programKey && keptFor.session === session;
  const [record, setRecordState] = useState<TimerRecord | null>(() =>
    ours ? readTimer(localStorage, profileId) : null,
  );
  const setRecord = (next: TimerRecord | null) => {
    keepTimerFor(localStorage, profileId, next, next ? { program: programKey, session } : null);
    setRecordState(next);
  };
  const steps = sessionPlace(programOf(programKey), session)?.steps ?? [];
  const shape = sessionTimer(steps, p.steps);
  const signals = useTimerSignals(null, 0, {
    sound: training.sound,
    keepAwake: training.keepAwake,
  });

  // `?timer=1` from "Start with the timer": started once, unless another timer is kept.
  const started = useRef(false);
  useEffect(() => {
    if (!timer || started.current || shape === null) return;
    started.current = true;
    if (readTimer(localStorage, profileId) !== null && !ours) return;
    if (record === null) {
      signals.prepare();
      setRecord(startTimer(shape, Date.now()));
    }
  });

  if (programs.data === undefined) {
    return programs.isError ? <Problem onRetry={() => void programs.refetch()} /> : <ListLoading />;
  }

  const mark = (request: SessionMarkRequest, after?: () => void) => {
    if (!mine) return;
    void send(
      () => markSession(profileId, mine.id, session, { version: mine.version, mark: request }),
      () => {
        setSheet(null);
        after?.();
      },
    );
  };

  if (record && (ours || readTimerFor(localStorage, profileId) === null)) {
    return (
      <SessionTimer
        memberId={profileId}
        programKey={programKey}
        session={session}
        record={record}
        setRecord={setRecord}
        sound={training.sound}
        keepAwake={training.keepAwake}
        status={status}
        offline={!online}
        onDone={() =>
          mine ? mark({ kind: "tick", day: today }, () => setRecord(null)) : setRecord(null)
        }
      />
    );
  }

  const view = mine ? enrolmentView(mine, marked, timeZone) : null;
  const hours = forecastAnswer.data?.forecast;
  const forecast = forecastAnswer.isError
    ? ("failed" as const)
    : hours
      ? forecastOf(
          hours,
          weatherUnitsOf(data.settings.data?.settings ?? DEFAULT_SETTINGS),
          timeZone,
        )
      : undefined;
  return (
    <SessionScreen
      programKey={programKey}
      sessionKey={session}
      place={placeOf(mine, programKey, session, today)}
      mark={view?.marks[session] ?? null}
      today={today}
      distanceUnit={data.units.distance}
      sheet={sheet}
      activities={(free.data ?? []).map((activity) =>
        sessionActivityView(activity, timeZone, data.units.distance),
      )}
      forecast={forecast !== undefined && forecast.length === 0 ? undefined : forecast}
      status={status}
      offline={!online}
      links={{
        timer:
          shape === null
            ? { to: "/training/timers", search: { kind: "for_time" } }
            : { ...trainingLinks.session(programKey, session), search: { timer: "1" } },
        program: trainingLinks.program(programKey),
      }}
      onAskDone={() => {
        setStatus("ready");
        setSheet("done");
      }}
      onDone={(day) => mark({ kind: "tick", day })}
      onAskActivity={() => {
        setStatus("ready");
        setSheet("activity");
      }}
      onUseActivity={(activityId) => mark({ kind: "activity", activityId })}
      onSkip={() => mark({ kind: "skipped", day: today })}
      onNotDone={() => {
        if (!mine) return;
        void send(() => unmarkSession(profileId, mine.id, session, mine.version));
      }}
      onClose={() => {
        setSheet(null);
        if (status !== "conflict") setStatus("ready");
      }}
    />
  );
}

/** A session (feature spec §70.2): its steps, the timer, and marking it. */
export function SessionPage({
  programKey,
  session,
  timer = false,
}: {
  programKey: ProgramKey;
  session: SessionKey;
  timer?: boolean;
}) {
  const place = sessionPlace(programOf(programKey), session);
  return (
    <TrainingFrame
      title={place ? p.sessionTitle(place.week, place.session) : p.title}
      back={{ label: programName(programKey), target: trainingLinks.program(programKey) }}
    >
      {(me) => (
        <SessionContent
          key={`${me.member.id} ${programKey} ${session}`}
          me={me}
          programKey={programKey}
          session={session}
          timer={timer}
        />
      )}
    </TrainingFrame>
  );
}
