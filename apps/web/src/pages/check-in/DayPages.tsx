import { addDays, type LocalDate, type MeResponse, newId } from "@fitnessflare/schema";
import { useNavigate } from "@tanstack/react-router";
import { type ReactNode, useEffect, useRef, useState } from "react";
import {
  createFast,
  createMindful,
  deleteFast,
  EARLIEST,
  updateFast,
  useFasts,
  useMindfulSessions,
  useMoodEntries,
  useSleepSessions,
} from "../../api/checkIn";
import { ApiError } from "../../api/client";
import { useProfile } from "../../api/goals";
import { putSettings } from "../../api/settings";
import { useSettings } from "../../api/today";
import { useOnline } from "../../api/useOnline";
import { SignedInFrame } from "../../shell/SignedInFrame";
import { strings } from "../../strings";
import type { Target } from "../../ui/AppLink";
import { useRefresh } from "../foods/shared";
import { UndoBand } from "../today/DayParts";
import { phoneTimeZone, useToday } from "../today/useToday";
import { type CheckInSheet, CheckInSheets, type CheckInUndo } from "./CheckInSheets";
import { dayLinks } from "./DaySheets";
import {
  FastHistoryScreen,
  FastScreen,
  type FastSheet,
  FastTimesSheet,
  StartFastSheet,
} from "./FastingScreens";
import { dateIn, localOf } from "./format";
import { toFast, toMindful, toMood, toSleep, under18On } from "./fromServer";
import { MindfulHistoryScreen, TimerScreen, type TimerState } from "./MindfulnessScreens";
import { MoodHistoryScreen } from "./MoodScreens";
import { NightScreen, SleepHistoryScreen } from "./SleepScreens";
import {
  ended,
  endsAt,
  keepTimer,
  pause,
  reachedLength,
  readTimer,
  resume,
  stateOf,
  type TimerRecord,
} from "./timer";
import { cannotDo, makeTone, makeWakeLock } from "./timerDevice";
import type { SheetStatus } from "./WeightSheet";

/*
 * T2.19's screens of their own, on the member's own data: every fast and a
 * fast, the mood, mindfulness and sleep histories, a night, and the timer
 * (feature spec §24 to §27). Each is under `/check-in/` with a back link to
 * Today. A fast and a night are opened on their list's address, so the
 * Undo band a delete offers stays while the list is drawn again.
 */

const c = strings.checkIn;

/** How long the Undo band stays (feature spec §18.1). */
const UNDO_MS = 5000;

const TODAY_BACK = { label: c.history.back, target: { to: "/today" } as Target };

const conflicted = (error: unknown) => error instanceof ApiError && error.status === 409;

/** Moves to an address the router does not type, as a `Target` is checked where it is made. */
function useGo() {
  const navigate = useNavigate();
  return (target: Target, replace = false) =>
    void navigate({ to: target.to, search: target.search ?? {}, replace } as never);
}

/** The Undo band of a screen (§18.1): five seconds, and the row sent again. */
function useUndo(refresh: () => Promise<unknown>) {
  const [undo, setUndo] = useState<CheckInUndo | null>(null);
  useEffect(() => {
    if (!undo) return;
    const timer = window.setTimeout(() => setUndo(null), UNDO_MS);
    return () => window.clearTimeout(timer);
  }, [undo]);
  const band: ReactNode = undo ? (
    <UndoBand
      message={undo.message}
      onUndo={() => {
        const pending = undo;
        setUndo(null);
        void pending.run().finally(() => void refresh());
      }}
    />
  ) : null;
  return { setUndo, band };
}

/** A count that moves on each minute, to draw a fast under way afresh from its start. */
function useMinute(on: boolean): string {
  const [now, setNow] = useState(() => new Date().toISOString());
  useEffect(() => {
    if (!on) return;
    const tick = () => setNow(new Date().toISOString());
    const timer = window.setInterval(tick, 60_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [on]);
  return now;
}

/** A Check-in sheet over a screen, and its Undo band. */
function SheetOver({
  profileId,
  sheet,
  today,
  online,
  refresh,
  onSheet,
  onUndo,
}: {
  profileId: string;
  sheet: CheckInSheet | null;
  today: LocalDate;
  online: boolean;
  refresh: () => Promise<unknown>;
  onSheet: (next: CheckInSheet | null) => void;
  onUndo: (undo: CheckInUndo) => void;
}) {
  if (!sheet) return null;
  return (
    <CheckInSheets
      profileId={profileId}
      sheet={sheet}
      today={today}
      online={online}
      refresh={refresh}
      onSheet={onSheet}
      onUndo={onUndo}
    />
  );
}

// Fasting (§24): every fast at `/check-in/fasting`, one at `?fast=<id>`.

function FastingContent({ me, fastId }: { me: MeResponse; fastId?: string }) {
  const profileId = me.member.id;
  const today = useToday();
  const online = useOnline();
  const refresh = useRefresh(profileId);
  const go = useGo();
  const settings = useSettings(profileId);
  const profile = useProfile(profileId, today);
  const fasts = useFasts(profileId, today);
  const { setUndo, band } = useUndo(refresh);
  const [sheet, setSheet] = useState<FastSheet>(null);
  const [adding, setAdding] = useState(false);
  const [status, setStatus] = useState<SheetStatus>("ready");
  const pastId = useRef(newId());
  const zone = phoneTimeZone();
  const list = fasts.data?.fasts.map(toFast);
  const fast = fastId ? list?.find((f) => f.id === fastId) : undefined;
  const now = useMinute(fast !== undefined && fast.endedAt === null);
  const offline = !online;

  const run = async (work: () => Promise<unknown>) => {
    setStatus("saving");
    try {
      await work();
      setStatus("ready");
      return true;
    } catch (error) {
      setStatus(conflicted(error) ? "conflict" : "failed");
      return false;
    } finally {
      void refresh();
    }
  };

  if (fast) {
    return (
      <>
        <FastScreen
          key={`${fast.id}-${fast.version}`}
          fast={fast}
          now={now}
          timeZone={zone}
          sheet={sheet}
          status={status}
          offline={offline}
          onOpenSheet={(next) => {
            setStatus("ready");
            setSheet(next);
          }}
          onEnd={(endedAt) =>
            void run(() => updateFast(profileId, fast.id, { version: fast.version, endedAt })).then(
              (done) => done && setSheet(null),
            )
          }
          onChange={(changed) =>
            void run(() =>
              updateFast(profileId, fast.id, {
                version: fast.version,
                localDate: dateIn(changed.startedAt, zone),
                startedAt: changed.startedAt,
                ...(fast.endedAt === null ? {} : { endedAt: changed.endedAt }),
                targetHours: changed.targetHours,
                note: changed.note,
              }),
            ).then((done) => done && setSheet(null))
          }
          onDelete={() => {
            const gone = fasts.data?.fasts.find((f) => f.id === fast.id);
            if (!gone) return;
            void run(() => deleteFast(profileId, gone.id)).then((done) => {
              if (!done) return;
              go(dayLinks.fasts, true);
              setUndo({
                message: c.undo.fast,
                run: () =>
                  createFast(profileId, {
                    id: gone.id,
                    localDate: gone.localDate,
                    startedAt: gone.startedAt,
                    endedAt: gone.endedAt,
                    targetHours: gone.targetHours,
                    note: gone.note,
                  }),
              });
            });
          }}
          onCloseSheet={() => setSheet(null)}
        />
        {band}
      </>
    );
  }

  const under18 = under18On(profile.data?.profile ?? null, today);
  const usual = settings.data?.settings.checkIn.fastTargetHours ?? 16;
  return (
    <>
      <FastHistoryScreen
        fasts={list ?? (fasts.isError ? "failed" : "loading")}
        now={now}
        timeZone={zone}
        offline={offline}
        onOpen={(id) => go(dayLinks.fast(id))}
        onAddPast={() => {
          pastId.current = newId();
          setStatus("ready");
          setAdding(true);
        }}
        onRetry={() => void fasts.refetch()}
      />
      {adding && under18 ? (
        <StartFastSheet
          now={now}
          timeZone={zone}
          usualTarget={usual}
          open={null}
          under18
          status="ready"
          offline={offline}
          onStart={() => {}}
          onOpenFast={() => {}}
          onClose={() => setAdding(false)}
        />
      ) : adding ? (
        <FastTimesSheet
          title={c.fast.pastTitle}
          now={new Date().toISOString()}
          timeZone={zone}
          usualTarget={usual}
          status={status}
          offline={offline}
          onSave={(made) =>
            void run(() =>
              createFast(profileId, {
                id: pastId.current,
                localDate: dateIn(made.startedAt, zone),
                ...made,
              }),
            ).then((done) => done && setAdding(false))
          }
          onClose={() => setAdding(false)}
        />
      ) : null}
      {band}
    </>
  );
}

/** Every fast, or one (feature spec §24.2, §24.3). */
export function FastingPage({ fastId }: { fastId?: string }) {
  return (
    <SignedInFrame place="today" title={fastId ? c.fast.title : c.fast.history} back={TODAY_BACK}>
      {(me) => <FastingContent key={me.member.id} me={me} fastId={fastId} />}
    </SignedInFrame>
  );
}

// Mood (§25) and mindfulness (§26.3): a history, and the day's sheet over it.

function MoodContent({ me }: { me: MeResponse }) {
  const profileId = me.member.id;
  const today = useToday();
  const online = useOnline();
  const refresh = useRefresh(profileId);
  const entries = useMoodEntries(profileId, today);
  const { setUndo, band } = useUndo(refresh);
  const [sheet, setSheet] = useState<CheckInSheet | null>(null);
  return (
    <>
      <MoodHistoryScreen
        entries={entries.data?.entries.map(toMood) ?? (entries.isError ? "failed" : "loading")}
        onOpen={(entry) => setSheet({ kind: "mood", date: entry.date, entryId: entry.id })}
        onRetry={() => void entries.refetch()}
      />
      <SheetOver
        profileId={profileId}
        sheet={sheet}
        today={today}
        online={online}
        refresh={refresh}
        onSheet={setSheet}
        onUndo={setUndo}
      />
      {band}
    </>
  );
}

export function MoodHistoryPage() {
  return (
    <SignedInFrame place="today" title={c.mood.history} back={TODAY_BACK}>
      {(me) => <MoodContent key={me.member.id} me={me} />}
    </SignedInFrame>
  );
}

function MindfulContent({ me }: { me: MeResponse }) {
  const profileId = me.member.id;
  const today = useToday();
  const online = useOnline();
  const refresh = useRefresh(profileId);
  const sessions = useMindfulSessions(profileId, today);
  const { setUndo, band } = useUndo(refresh);
  const [sheet, setSheet] = useState<CheckInSheet | null>(null);
  return (
    <>
      <MindfulHistoryScreen
        sessions={
          sessions.data?.sessions.map(toMindful) ?? (sessions.isError ? "failed" : "loading")
        }
        onOpen={(session) =>
          setSheet({ kind: "mindful", date: session.date, sessionId: session.id })
        }
        onRetry={() => void sessions.refetch()}
      />
      <SheetOver
        profileId={profileId}
        sheet={sheet}
        today={today}
        online={online}
        refresh={refresh}
        onSheet={setSheet}
        onUndo={setUndo}
      />
      {band}
    </>
  );
}

export function MindfulHistoryPage() {
  return (
    <SignedInFrame place="today" title={c.mindful.history} back={TODAY_BACK}>
      {(me) => <MindfulContent key={me.member.id} me={me} />}
    </SignedInFrame>
  );
}

// Sleep (§27): every sleep at `/check-in/sleep`, a night at `?night=<id>`.

function SleepContent({ me, nightId }: { me: MeResponse; nightId?: string }) {
  const profileId = me.member.id;
  const today = useToday();
  const online = useOnline();
  const refresh = useRefresh(profileId);
  const go = useGo();
  const sessions = useSleepSessions(profileId, EARLIEST, addDays(today, 1));
  const { setUndo, band } = useUndo(refresh);
  const [sheet, setSheet] = useState<CheckInSheet | null>(null);
  const zone = phoneTimeZone();
  const list = sessions.data?.sessions.map(toSleep);
  const night = nightId ? list?.find((s) => s.id === nightId) : undefined;

  const sheetOver = (
    <SheetOver
      profileId={profileId}
      sheet={sheet}
      today={today}
      online={online}
      refresh={refresh}
      onSheet={(next) => {
        // A night deleted from its own screen: back to every sleep.
        if (next === null && night && sheet?.kind === "sleep") {
          void sessions.refetch().then((answer) => {
            if (!answer.data?.sessions.some((s) => s.id === night.id)) go(dayLinks.sleep, true);
          });
        }
        setSheet(next);
      }}
      onUndo={setUndo}
    />
  );

  if (night) {
    return (
      <>
        <NightScreen
          session={night}
          timeZone={zone}
          offline={!online}
          onChange={() => setSheet({ kind: "sleep", date: night.date, sessionId: night.id })}
        />
        {sheetOver}
        {band}
      </>
    );
  }
  return (
    <>
      <SleepHistoryScreen
        sessions={list ?? (sessions.isError ? "failed" : "loading")}
        timeZone={zone}
        onOpen={(session) => go(dayLinks.night(session.id))}
        onRetry={() => void sessions.refetch()}
      />
      {sheetOver}
      {band}
    </>
  );
}

export function SleepPage({ nightId }: { nightId?: string }) {
  return (
    <SignedInFrame place="today" title={c.sleep.history} back={TODAY_BACK}>
      {(me) => <SleepContent key={me.member.id} me={me} nightId={nightId} />}
    </SignedInFrame>
  );
}

// The timer (§26.2): kept on the phone only, worked out from the clock.

/** The phone's local date and time now. */
function localNow(): { date: LocalDate; time: string } {
  const local = localOf(new Date().toISOString(), phoneTimeZone());
  return { date: local.slice(0, 10), time: local.slice(11) };
}

function TimerContent({ me }: { me: MeResponse }) {
  const profileId = me.member.id;
  const today = useToday();
  const online = useOnline();
  const refresh = useRefresh(profileId);
  const go = useGo();
  const settings = useSettings(profileId);
  const [record, setRecord] = useState<TimerRecord | null>(() =>
    readTimer(localStorage, profileId),
  );
  const [foundAgain] = useState(() => record !== null && record.endedAt === undefined);
  /** "Save 1 minute" chosen after a session under a minute. */
  const [oneMinute, setOneMinute] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [status, setStatus] = useState<SheetStatus>("ready");
  const [toneChoice, setToneChoice] = useState<boolean | null>(null);
  const sessionId = useRef(newId());
  const tone = useRef(makeTone());
  const wake = useRef(makeWakeLock());
  const [cannot] = useState(cannotDo);
  const toneOn = toneChoice ?? settings.data?.settings.checkIn.timerTone ?? true;

  const keep = (next: TimerRecord | null) => {
    keepTimer(localStorage, profileId, next);
    setRecord(next);
  };

  const running = record !== null && record.endedAt === undefined && record.pausedAt === null;

  // While it runs: the clock read each second, the screen kept awake, and
  // the tone at the set length. Leaving and coming back reads the clock again.
  useEffect(() => {
    if (!running) return;
    const tick = () => setNow(Date.now());
    const timer = window.setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    wake.current.hold();
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
      wake.current.release();
    };
  }, [running]);

  // At the set length the timer stops itself (§26.2); the tone plays only
  // when the app is on screen as it is reached.
  useEffect(() => {
    if (!record || record.endedAt !== undefined || !reachedLength(record, now)) return;
    const at = endsAt(record) ?? now;
    if (toneOn && document.visibilityState === "visible" && now - at < 5000) tone.current.play();
    keep({ ...record, endedAt: at });
  });

  useEffect(() => {
    const device = { tone: tone.current, wake: wake.current };
    return () => {
      device.wake.release();
      device.tone.close();
    };
  }, []);

  const state: TimerState = !record
    ? { step: "before" }
    : oneMinute
      ? { step: "done", date: record.date, session: { ...sessionOf(record), minutes: 1 } }
      : stateOf(record, now, foundAgain && record.endedAt === undefined);

  const save = (session: {
    minutes: number;
    kind: TimerRecord["kind"];
    time: string;
    note: string | null;
  }) => {
    if (!record) return;
    setStatus("saving");
    void createMindful(profileId, {
      id: sessionId.current,
      localDate: record.date,
      localTime: session.time,
      minutes: session.minutes,
      kind: session.kind,
      note: session.note,
    })
      .then(() => {
        keep(null);
        setOneMinute(false);
        sessionId.current = newId();
        setStatus("ready");
        go(dayLinks.mindful, true);
      })
      .catch(() => setStatus("failed"))
      .finally(() => void refresh());
  };

  return (
    <TimerScreen
      state={state}
      today={today}
      now={localNow().time}
      tone={toneOn}
      cannot={cannot}
      status={status}
      offline={!online}
      onTone={(on) => {
        setToneChoice(on);
        // The choice is kept with the member's settings when there is a connection.
        const current = settings.data;
        if (current && online) {
          void putSettings(profileId, {
            version: current.version,
            settings: {
              ...current.settings,
              checkIn: { ...current.settings.checkIn, timerTone: on },
            },
          })
            .catch(() => {})
            .finally(() => void refresh());
        }
      }}
      onStart={(chosen) => {
        tone.current.prepare();
        const at = localNow();
        const started = Date.now();
        setNow(started);
        setStatus("ready");
        keep({
          kind: chosen.kind,
          length: chosen.length,
          startedAt: started,
          pausedAt: null,
          pausedMs: 0,
          date: at.date,
          time: at.time,
        });
      }}
      onPause={() => record && keep(pause(record, Date.now()))}
      onResume={() => {
        if (!record) return;
        const at = Date.now();
        setNow(at);
        keep(resume(record, at));
      }}
      onEnd={() => {
        if (!record) return;
        const at = Date.now();
        setNow(at);
        keep({ ...record, endedAt: record.pausedAt ?? at });
      }}
      onSave={save}
      onSaveOne={() => setOneMinute(true)}
      onDiscard={() => {
        keep(null);
        setOneMinute(false);
      }}
    />
  );
}

function sessionOf(record: TimerRecord) {
  const result = ended(record, record.endedAt ?? Date.now());
  return result.step === "done"
    ? result.session
    : { minutes: 1, kind: record.kind, time: record.time, note: null };
}

export function TimerPage() {
  return (
    <SignedInFrame
      place="today"
      title={c.timer.title}
      back={{ label: c.mindful.history, target: dayLinks.mindful }}
    >
      {(me) => <TimerContent key={me.member.id} me={me} />}
    </SignedInFrame>
  );
}
