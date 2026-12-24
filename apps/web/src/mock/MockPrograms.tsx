import {
  type ProgramKey,
  programOf,
  type SessionKey,
  sessionPlace,
  sessionSeconds,
  sessionTimer,
  type TimerRecord,
} from "@fitnessflare/schema";
import { type ReactNode, useEffect, useState } from "react";
import { programName } from "../pages/training/programs/format";
import {
  type EnrolmentView,
  ProgramScreen,
  type ProgramSheet,
  ProgramsScreen,
  SessionEndScreen,
  type SessionPlace,
  SessionScreen,
  type SessionSheet,
  type StartDraft,
} from "../pages/training/programs/ProgramScreens";
import { TimerRunScreen } from "../pages/training/TimerScreens";
import { AppShell } from "../shell/AppShell";
import { strings } from "../strings";
import type { Target } from "../ui/AppLink";
import { Card } from "../ui/Card";
import { me, shellLinks } from "./data";
import { NOTHING, TRENDS, useScene } from "./MockCheckIn";
import { MockControls } from "./MockControls";
import {
  EARLIER,
  FIRST_5K_BEGAN_LATER,
  FIRST_5K_DONE_ACTIVITY,
  FIRST_5K_DONE_TICK,
  FIRST_5K_DUE,
  FIRST_5K_EARLY,
  FIRST_5K_FINISHED,
  FIRST_5K_SKIPPED,
  FIRST_5K_WAITING,
  FIRST_5K_WEEK_DONE,
  FORECAST,
  FREE_ACTIVITIES,
  TEN_K_LAST,
  WHERE,
} from "./programs";
import type { SceneOf } from "./scenes";
import { MOCK_TODAY } from "./today";

/*
 * T3.22's mock screens for run programs (feature spec §70, §71): the list,
 * each program, and a session in each of its states, with the Steps timer
 * running a session from the clock. Nothing is saved.
 */

const p = strings.programs;
const LIST = "/mock/training/programs";
const PROGRAM = "/mock/training/program";
const SESSION = "/mock/training/program-session";
const UNIT = "mi" as const;

const TRAINING_BACK = { label: strings.training.place.back, target: { to: "/mock/training" } };
const LIST_BACK = { label: p.back, target: { to: LIST } };

/** The shell around a program's screen, under Training. */
export function TrainingFrame({
  scene,
  title,
  back,
  offline = false,
  children,
}: {
  scene: string;
  title: string;
  back: { label: string; target: Target };
  offline?: boolean;
  children: ReactNode;
}) {
  return (
    <AppShell
      key={scene}
      place="more"
      title={title}
      back={back}
      me={{ name: me.member.displayName }}
      links={{ ...shellLinks({}), today: { to: "/mock/training/today" } }}
      trends={TRENDS}
      offline={offline}
    >
      {children}
    </AppShell>
  );
}

const programAt = (key: ProgramKey): Target => ({
  to: PROGRAM,
  search: {
    scene:
      key === "5k_to_10k"
        ? "read-10k"
        : key === "steady_running"
          ? "read-steady"
          : key === "walking_start"
            ? "read-walking"
            : "read",
  },
});

// The list (§70.1).

export function MockPrograms() {
  const { scene } = useScene("programs", LIST);
  return (
    <TrainingFrame scene={scene} title={p.title} back={TRAINING_BACK} offline={scene === "offline"}>
      <ProgramsScreen
        current={scene === "none" ? null : { key: "first_5k", next: WHERE }}
        earlier={scene === "earlier" ? EARLIER : []}
        offline={scene === "offline"}
        links={{
          program: (key) =>
            key === "first_5k" && scene !== "none"
              ? { to: PROGRAM, search: { scene: "in-progress" } }
              : programAt(key),
        }}
      />
      <MockControls screen="programs" scene={scene} path={LIST} />
    </TrainingFrame>
  );
}

// A program (§70.1, §70.3, §70.4).

/** The start sheet part way: week 3, two days a week, Tuesday and Saturday. */
const LATER_DRAFT: StartDraft = { week: 3, daysAWeek: 2, weekdays: ["tuesday", "saturday"] };

function programScene(scene: SceneOf<"program">): {
  key: ProgramKey;
  enrolment: EnrolmentView | null;
  sheet: ProgramSheet;
  draft?: StartDraft;
  moveTo?: number;
} {
  switch (scene) {
    case "read-walking":
      return { key: "walking_start", enrolment: null, sheet: null };
    case "start-later":
      return { key: "first_5k", enrolment: null, sheet: "start", draft: LATER_DRAFT };
    case "began-later":
      return { key: "first_5k", enrolment: FIRST_5K_BEGAN_LATER, sheet: null };
    case "week-done":
      return { key: "first_5k", enrolment: FIRST_5K_WEEK_DONE, sheet: null };
    case "move":
      return { key: "first_5k", enrolment: FIRST_5K_DUE, sheet: "move" };
    case "move-forward":
      return { key: "first_5k", enrolment: FIRST_5K_DUE, sheet: "move", moveTo: 5 };
    case "move-back":
      return { key: "first_5k", enrolment: FIRST_5K_DUE, sheet: "move", moveTo: 2 };
    case "weekdays-two":
      return { key: "first_5k", enrolment: FIRST_5K_BEGAN_LATER, sheet: "weekdays" };
    case "read-10k":
    case "switch":
      return { key: "5k_to_10k", enrolment: null, sheet: scene === "switch" ? "switch" : null };
    case "read-steady":
      return { key: "steady_running", enrolment: null, sheet: null };
    case "start":
      return { key: "first_5k", enrolment: null, sheet: "start" };
    case "in-progress":
    case "conflict":
    case "offline":
      return { key: "first_5k", enrolment: FIRST_5K_DUE, sheet: null };
    case "weekdays":
      return { key: "first_5k", enrolment: FIRST_5K_DUE, sheet: "weekdays" };
    case "stop":
      return { key: "first_5k", enrolment: FIRST_5K_DUE, sheet: "stop" };
    case "finished":
      return { key: "first_5k", enrolment: FIRST_5K_FINISHED, sheet: null };
    default:
      return { key: "first_5k", enrolment: null, sheet: null };
  }
}

const sessionAt = (key: SessionKey): Target => ({
  to: SESSION,
  search: key === "3-1" ? {} : key.startsWith("8-") ? { scene: "distance" } : { scene: "later" },
});

export function MockProgram() {
  const { scene, go } = useScene("program", PROGRAM);
  const shown = programScene(scene);
  return (
    <TrainingFrame
      scene={scene}
      title={programName(shown.key)}
      back={LIST_BACK}
      offline={scene === "offline"}
    >
      <ProgramScreen
        programKey={shown.key}
        enrolment={shown.enrolment}
        other={scene === "switch" ? { key: "first_5k", week: WHERE.week } : null}
        today={MOCK_TODAY}
        distanceUnit={UNIT}
        sheet={shown.sheet}
        startDraft={shown.draft}
        moveTo={shown.moveTo}
        status={scene === "conflict" ? "conflict" : "ready"}
        offline={scene === "offline"}
        links={{ session: sessionAt, program: programAt }}
        onAskStart={() => go("start")}
        onStart={() => go("in-progress")}
        onAskStop={() => go("stop")}
        onStop={() => go("read")}
        onAskWeekdays={() => go("weekdays")}
        onSaveWeekdays={() => go("in-progress")}
        onRepeatWeek={NOTHING}
        onAskMove={() => go("move")}
        onMove={() => go("in-progress")}
        onClose={() =>
          go(shown.enrolment ? "in-progress" : shown.key === "5k_to_10k" ? "read-10k" : "read")
        }
      />
      <MockControls screen="program" scene={scene} path={PROGRAM} />
    </TrainingFrame>
  );
}

// A session (§70.2).

/** The clock, moving: the moment now, again every quarter second. */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

const LEAD = 10_000;

/** Week 3's first session of First 5K on the Steps timer, `runSeconds` in. */
function sessionRecord(runSeconds: number, at: number): TimerRecord {
  const steps = (sessionPlace(programOf("first_5k"), "3-1")?.steps ?? []) as Parameters<
    typeof sessionTimer
  >[0];
  const shape = sessionTimer(steps, p.steps) ?? { kind: "steps", steps: [] };
  return {
    shape,
    startedAt: at - LEAD - runSeconds * 1000,
    leadInMs: LEAD,
    pausedAt: null,
    pausedMs: 0,
    stoppedAt: null,
  };
}

function SessionTimer({ scene }: { scene: SceneOf<"programSession"> }) {
  const now = useNow();
  const [opened] = useState(now);
  // A walk step two minutes in; a run step eleven and a half minutes in.
  const [record, setRecord] = useState(() =>
    sessionRecord(scene === "timer-walk" ? 120 : 11.5 * 60, opened),
  );
  const pause = () => setRecord((r) => ({ ...r, pausedAt: Date.now() }));
  const resume = () =>
    setRecord((r) =>
      r.pausedAt === null
        ? r
        : { ...r, pausedMs: r.pausedMs + Date.now() - r.pausedAt, pausedAt: null },
    );
  return (
    <>
      <Card>
        <p className="text-subhead text-ink-secondary">
          {p.timerOf(programName("first_5k"), 3, 1)}
        </p>
      </Card>
      <TimerRunScreen
        record={record}
        now={now}
        onSkip={NOTHING}
        onPause={pause}
        onResume={resume}
        onEnd={NOTHING}
        onFinish={NOTHING}
        onKeepGoing={NOTHING}
        onConfirmEnd={NOTHING}
      />
    </>
  );
}

function sessionScene(scene: SceneOf<"programSession">): {
  key: ProgramKey;
  session: SessionKey;
  enrolment: EnrolmentView;
  place: SessionPlace;
  sheet: SessionSheet;
} {
  const first = (enrolment: EnrolmentView, place: SessionPlace, sheet: SessionSheet = null) => ({
    key: "first_5k" as const,
    session: "3-1",
    enrolment,
    place,
    sheet,
  });
  switch (scene) {
    case "waiting":
      return first(FIRST_5K_WAITING, "waiting");
    case "early":
      return first(FIRST_5K_EARLY, "early");
    case "distance":
      return {
        key: "5k_to_10k",
        session: "8-3",
        enrolment: TEN_K_LAST,
        place: "due",
        sheet: null,
      };
    case "later":
      return { ...first(FIRST_5K_DUE, "later"), session: "5-2" };
    case "passed":
      return { ...first(FIRST_5K_BEGAN_LATER, "marked"), session: "2-1" };
    case "mark-done":
      return first(FIRST_5K_DUE, "due", "done");
    case "use-activity":
    case "no-activities":
      return first(FIRST_5K_DUE, "due", "activity");
    case "done-activity":
      return first(FIRST_5K_DONE_ACTIVITY, "marked");
    case "done-tick":
      return first(FIRST_5K_DONE_TICK, "marked");
    case "skipped":
      return first(FIRST_5K_SKIPPED, "marked");
    default:
      return first(FIRST_5K_DUE, "due");
  }
}

export function MockProgramSession() {
  const { scene, go } = useScene("programSession", SESSION);
  const programBack = {
    label: programName("first_5k"),
    target: { to: PROGRAM, search: { scene: "in-progress" } },
  };
  if (scene === "timer-walk" || scene === "timer-run") {
    return (
      <TrainingFrame scene={scene} title={strings.timers.kinds.steps} back={programBack}>
        <SessionTimer scene={scene} />
        <MockControls screen="programSession" scene={scene} path={SESSION} />
      </TrainingFrame>
    );
  }
  if (scene === "timer-end" || scene === "timer-end-offline") {
    const steps = sessionPlace(programOf("first_5k"), "3-1")?.steps ?? [];
    return (
      <TrainingFrame
        scene={scene}
        title={p.endTitle}
        back={programBack}
        offline={scene === "timer-end-offline"}
      >
        <SessionEndScreen
          programKey="first_5k"
          sessionKey="3-1"
          seconds={sessionSeconds(steps) ?? 0}
          status="ready"
          offline={scene === "timer-end-offline"}
          links={{ activity: { to: "/mock/training/activities" } }}
          onDone={() => go("done-tick")}
        />
        <MockControls screen="programSession" scene={scene} path={SESSION} />
      </TrainingFrame>
    );
  }
  const shown = sessionScene(scene);
  const place = sessionPlace(programOf(shown.key), shown.session);
  return (
    <TrainingFrame
      scene={scene}
      title={place ? p.sessionTitle(place.week, place.session) : p.title}
      back={{
        label: programName(shown.key),
        target: { to: PROGRAM, search: { scene: "in-progress" } },
      }}
      offline={scene === "offline"}
    >
      <SessionScreen
        programKey={shown.key}
        sessionKey={shown.session}
        place={shown.place}
        mark={shown.enrolment.marks[shown.session] ?? null}
        today={MOCK_TODAY}
        distanceUnit={UNIT}
        sheet={shown.sheet}
        activities={scene === "no-activities" ? [] : FREE_ACTIVITIES}
        forecast={
          scene === "forecast" ? FORECAST : scene === "forecast-failed" ? "failed" : undefined
        }
        status="ready"
        offline={scene === "offline"}
        links={{
          timer: { to: SESSION, search: { scene: "timer-walk" } },
          program: { to: PROGRAM, search: { scene: "in-progress" } },
        }}
        onAskDone={() => go("mark-done")}
        onDone={() => go("done-tick")}
        onAskActivity={() => go("use-activity")}
        onUseActivity={() => go("done-activity")}
        onSkip={() => go("skipped")}
        onNotDone={() => go("due")}
        onClose={() => go("due")}
      />
      <MockControls screen="programSession" scene={scene} path={SESSION} />
    </TrainingFrame>
  );
}
