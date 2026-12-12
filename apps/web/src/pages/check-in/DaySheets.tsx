import { addDays, type LocalDate, newId } from "@fitnessflare/schema";
import { useNavigate } from "@tanstack/react-router";
import { useRef, useState } from "react";
import {
  createFast,
  createMindful,
  createMood,
  createSleep,
  deleteMindful,
  deleteMood,
  deleteSleep,
  updateMindful,
  updateMood,
  updateSleep,
  useCheckInDayToEdit,
  useSleepSessions,
} from "../../api/checkIn";
import { ApiError } from "../../api/client";
import { useProfile } from "../../api/goals";
import { useSettings } from "../../api/today";
import { strings } from "../../strings";
import type { Target } from "../../ui/AppLink";
import { phoneTimeZone } from "../today/useToday";
import { FastTimesSheet, StartFastSheet } from "./FastingScreens";
import { dateIn, localOf } from "./format";
import { toFast, toMindful, toMood, toSleep, under18On, usualSleep } from "./fromServer";
import { MindfulSheet } from "./MindfulnessScreens";
import { MoodSheet } from "./MoodScreens";
import { SleepSheet } from "./SleepScreens";
import type { SheetStatus } from "./WeightSheet";

const c = strings.checkIn;

/** T2.19's sheets: starting or adding a fast, and a day's mood, mindfulness and sleep. */
export type DaySheet =
  | { kind: "startFast"; date: LocalDate }
  | { kind: "pastFast"; date: LocalDate }
  | { kind: "mood"; date: LocalDate; entryId?: string }
  | { kind: "mindful"; date: LocalDate; sessionId?: string }
  | { kind: "sleep"; date: LocalDate; sessionId?: string };

export const DAY_SHEET_KINDS = new Set<string>([
  "startFast",
  "pastFast",
  "mood",
  "mindful",
  "sleep",
]);

/** What a delete offers to put back for five seconds (§18.1), and how. */
type Undo = { message: string; run: () => Promise<unknown> };

/** Where T2.19's screens are (§19). */
export const dayLinks = {
  fasts: { to: "/check-in/fasting" } as Target,
  fast: (id: string): Target => ({ to: "/check-in/fasting", search: { fast: id } }),
  mood: { to: "/check-in/mood" } as Target,
  moodTags: { to: "/more/check-in/mood-tags" } as Target,
  mindful: { to: "/check-in/mindfulness" } as Target,
  timer: { to: "/check-in/mindfulness/timer" } as Target,
  sleep: { to: "/check-in/sleep" } as Target,
  night: (id: string): Target => ({ to: "/check-in/sleep", search: { night: id } }),
  photos: (date: LocalDate): Target => ({ to: "/check-in/photos", search: { day: date } }),
  allPhotos: { to: "/check-in/photos" } as Target,
  compare: { to: "/check-in/photos/compare" } as Target,
};

/** The phone's time now, to the minute: "07:40". */
function nowTime(): string {
  return localOf(new Date().toISOString(), phoneTimeZone()).slice(11);
}

const sameMoment = (a: string, b: string) => Date.parse(a) === Date.parse(b);

const conflicted = (error: unknown) => error instanceof ApiError && error.status === 409;

/**
 * Fasting's start and past-fast sheets, and the mood, mindfulness and sleep
 * sheets, on real data (T2.19). Each reads the day it is opened for, from
 * the same Check-in answer as Today's card, and writes the member's own
 * rows. A delete closes the sheet and offers Undo, which sends the same row
 * again with its own ID.
 */
export function DaySheets({
  profileId,
  sheet,
  today,
  online,
  refresh,
  onSheet,
  onUndo,
}: {
  profileId: string;
  sheet: DaySheet;
  today: LocalDate;
  online: boolean;
  refresh: () => Promise<unknown>;
  onSheet: (next: DaySheet | null) => void;
  onUndo: (undo: Undo) => void;
}) {
  const navigate = useNavigate();
  const date = sheet.date;
  const day = { data: useCheckInDayToEdit(profileId, date) };
  const settings = useSettings(profileId);
  const profile = useProfile(profileId, today);
  const around = useSleepSessions(
    profileId,
    addDays(date, -14),
    addDays(date, 1),
    sheet.kind === "sleep",
  );
  const [status, setStatus] = useState<SheetStatus>("ready");
  /** IDs made once per sheet, so a Save sent again after a dropped answer makes one row. */
  const ids = useRef(new Map<string, string>());
  const idFor = (key: string) => {
    let id = ids.current.get(key);
    if (!id) {
      id = newId();
      ids.current.set(key, id);
    }
    return id;
  };

  if (!day.data || !settings.data) return null;
  const answer = day.data;
  const choices = settings.data.settings.checkIn;
  const zone = phoneTimeZone();
  const now = new Date().toISOString();
  const offline = !online;
  const close = () => onSheet(null);

  /** Runs a write: busy, then the sheet named, or the problem shown. */
  const run = async (work: () => Promise<unknown>, then: DaySheet | null) => {
    setStatus("saving");
    try {
      await work();
      setStatus("ready");
      ids.current.clear();
      onSheet(then);
      return true;
    } catch (error) {
      setStatus(conflicted(error) ? "conflict" : "failed");
      return false;
    } finally {
      void refresh();
    }
  };

  if (sheet.kind === "startFast") {
    // Under 18 on the phone's today: a fast starts now or earlier today.
    const under18 = under18On(profile.data?.profile ?? null, today);
    const open = answer.openFast ? toFast(answer.openFast) : null;
    return (
      <StartFastSheet
        now={now}
        timeZone={zone}
        usualTarget={choices.fastTargetHours ?? 16}
        draft={choices.fastTargetHours === null ? { target: null } : undefined}
        open={open}
        under18={under18}
        status={status}
        offline={offline}
        onStart={(fast) =>
          void run(
            () =>
              createFast(profileId, {
                id: idFor("fast"),
                localDate: dateIn(fast.startedAt, zone),
                startedAt: fast.startedAt,
                targetHours: fast.targetHours,
              }),
            null,
          )
        }
        onOpenFast={() => {
          if (open) void navigate(dayLinks.fast(open.id) as never);
        }}
        onClose={close}
      />
    );
  }

  if (sheet.kind === "pastFast") {
    const under18 = under18On(profile.data?.profile ?? null, date);
    if (under18) {
      return (
        <StartFastSheet
          now={now}
          timeZone={zone}
          usualTarget={16}
          open={null}
          under18
          status="ready"
          offline={offline}
          onStart={() => {}}
          onOpenFast={() => {}}
          onClose={close}
        />
      );
    }
    return (
      <FastTimesSheet
        title={c.fast.pastTitle}
        now={now}
        timeZone={zone}
        usualTarget={choices.fastTargetHours ?? 16}
        draft={{ start: `${date}T20:00`, end: "" }}
        status={status}
        offline={offline}
        onSave={(fast) =>
          void run(
            () =>
              createFast(profileId, {
                id: idFor("past-fast"),
                localDate: dateIn(fast.startedAt, zone),
                ...fast,
              }),
            null,
          )
        }
        onClose={close}
      />
    );
  }

  if (sheet.kind === "mood") {
    const entries = answer.mood.map(toMood);
    const entry = sheet.entryId ? entries.find((e) => e.id === sheet.entryId) : undefined;
    return (
      <MoodSheet
        key={`${date}-${entry?.id ?? "new"}-${entry?.version ?? 0}`}
        date={date}
        today={today}
        now={nowTime()}
        entries={entries}
        tagList={choices.moodTags}
        entry={entry}
        status={status}
        offline={offline}
        links={{ editTags: dayLinks.moodTags, history: dayLinks.mood }}
        onSave={(saved) =>
          void run(
            () =>
              entry
                ? updateMood(profileId, entry.id, {
                    version: entry.version,
                    localTime: saved.time,
                    mood: saved.mood,
                    energy: saved.energy,
                    tags: saved.tags,
                    note: saved.note,
                  })
                : createMood(profileId, {
                    id: idFor("mood"),
                    localDate: date,
                    localTime: saved.time,
                    mood: saved.mood,
                    energy: saved.energy,
                    tags: saved.tags,
                    note: saved.note,
                  }),
            null,
          )
        }
        onOpen={(other) => {
          setStatus("ready");
          onSheet({ kind: "mood", date, entryId: other.id });
        }}
        onDelete={() => {
          const gone = answer.mood.find((e) => e.id === entry?.id);
          if (!gone) return;
          void run(() => deleteMood(profileId, gone.id), null).then(
            (done) =>
              done &&
              onUndo({
                message: c.undo.mood,
                run: () =>
                  createMood(profileId, {
                    id: gone.id,
                    localDate: gone.localDate,
                    localTime: gone.localTime,
                    mood: gone.mood,
                    energy: gone.energy,
                    tags: gone.tags,
                    note: gone.note,
                  }),
              }),
          );
        }}
        onClose={close}
      />
    );
  }

  if (sheet.kind === "mindful") {
    const sessions = answer.mindfulness.map(toMindful);
    const session = sheet.sessionId ? sessions.find((s) => s.id === sheet.sessionId) : undefined;
    return (
      <MindfulSheet
        key={`${date}-${session?.id ?? "new"}-${session?.version ?? 0}`}
        date={date}
        today={today}
        now={nowTime()}
        sessions={sessions}
        session={session}
        status={status}
        offline={offline}
        links={{ timer: dayLinks.timer, history: dayLinks.mindful }}
        onSave={(saved) =>
          void run(
            () =>
              session
                ? updateMindful(profileId, session.id, {
                    version: session.version,
                    localTime: saved.time,
                    minutes: saved.minutes,
                    kind: saved.kind,
                    note: saved.note,
                  })
                : createMindful(profileId, {
                    id: idFor("mindful"),
                    localDate: date,
                    localTime: saved.time,
                    minutes: saved.minutes,
                    kind: saved.kind,
                    note: saved.note,
                  }),
            null,
          )
        }
        onOpen={(other) => {
          setStatus("ready");
          onSheet({ kind: "mindful", date, sessionId: other.id });
        }}
        onDelete={() => {
          const gone = answer.mindfulness.find((s) => s.id === session?.id);
          if (!gone) return;
          void run(() => deleteMindful(profileId, gone.id), null).then(
            (done) =>
              done &&
              onUndo({
                message: c.undo.mindful,
                run: () =>
                  createMindful(profileId, {
                    id: gone.id,
                    localDate: gone.localDate,
                    localTime: gone.localTime,
                    minutes: gone.minutes,
                    kind: gone.kind,
                    note: gone.note,
                  }),
              }),
          );
        }}
        onClose={close}
      />
    );
  }

  // Sleep: the sessions around the day give the overlap line and the usual times.
  if (around.isPending && !around.isError) return null;
  const nearby = (around.data?.sessions ?? answer.sleep).map(toSleep);
  for (const own of answer.sleep) {
    if (!nearby.some((s) => s.id === own.id)) nearby.push(toSleep(own));
  }
  const session = sheet.sessionId ? nearby.find((s) => s.id === sheet.sessionId) : undefined;
  return (
    <SleepSheet
      key={`${date}-${session?.id ?? "new"}-${session?.version ?? 0}`}
      date={date}
      today={today}
      now={now}
      timeZone={zone}
      usual={usualSleep(nearby, zone)}
      sessions={nearby}
      session={session}
      status={status}
      offline={offline}
      links={{ history: dayLinks.sleep }}
      onSave={(saved) => {
        const wokeOn = dateIn(saved.wakeAt, zone);
        void run(
          () =>
            session
              ? updateSleep(profileId, session.id, {
                  version: session.version,
                  localDate: wokeOn,
                  // Unchanged times are not sent, so a night's stages stay (§27).
                  ...(sameMoment(saved.bedAt, session.bedAt) ? {} : { startedAt: saved.bedAt }),
                  ...(sameMoment(saved.wakeAt, session.wakeAt) ? {} : { endedAt: saved.wakeAt }),
                  note: saved.note,
                })
              : createSleep(profileId, {
                  id: idFor("sleep"),
                  localDate: wokeOn,
                  startedAt: saved.bedAt,
                  endedAt: saved.wakeAt,
                  note: saved.note,
                }),
          null,
        );
      }}
      onOpen={(other) => {
        setStatus("ready");
        onSheet({ kind: "sleep", date: other.date, sessionId: other.id });
      }}
      onDelete={() => {
        const gone = (around.data?.sessions ?? answer.sleep).find((s) => s.id === session?.id);
        if (!gone) return;
        void run(() => deleteSleep(profileId, gone.id), null).then(
          (done) =>
            done &&
            onUndo({
              message: c.undo.sleep,
              run: () =>
                createSleep(profileId, {
                  id: gone.id,
                  localDate: gone.localDate,
                  startedAt: gone.startedAt,
                  endedAt: gone.endedAt,
                  asleepMinutes: gone.asleepMinutes,
                  awakeMinutes: gone.awakeMinutes,
                  lightMinutes: gone.lightMinutes,
                  deepMinutes: gone.deepMinutes,
                  remMinutes: gone.remMinutes,
                  stages: gone.stages,
                  note: gone.note,
                }),
            }),
        );
      }}
      onClose={close}
    />
  );
}
