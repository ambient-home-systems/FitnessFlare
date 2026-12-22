import {
  defaultTrainingSettings,
  pauseTimer,
  resumeTimer,
  skipLeadIn,
  stopTimer,
  type TimerRecord,
  type TimerShape,
  type TrainingSettings,
  timerLength,
  timerState,
} from "@fitnessflare/schema";
import { type ReactNode, useEffect, useState } from "react";
import {
  kindName,
  lengthWords,
  type RunKind,
  STARTING_SHAPES,
  TimerListScreen,
  TimerLoggedScreen,
  TimerPanel,
  TimerResultScreen,
  TimerRunScreen,
  TimerSetupScreen,
} from "../pages/training/TimerScreens";
import {
  type SettingKey,
  type SettingStatus,
  TrainingSettingsScreen,
  usualSetOf,
} from "../pages/training/TrainingSettingsScreen";
import { AppShell } from "../shell/AppShell";
import { strings } from "../strings";
import { mockStrings } from "../strings/mock";
import type { Target } from "../ui/AppLink";
import { MOCK_ZONE } from "./checkIn";
import { me, shellLinks } from "./data";
import { TRENDS, useScene } from "./MockCheckIn";
import { MockControls } from "./MockControls";
import type { SceneOf } from "./scenes";
import { MOCK_TODAY } from "./today";

/*
 * T3.11's mock screens: Training's timers (feature spec §51) and Training
 * settings (§54). The timers run: each running state is a record started a
 * set time before the page opened, read through the shared `timerState()` as
 * the clock moves, so Pause, Skip, End and a timer reaching its end all work
 * as they will on the phone. Nothing is saved.
 */

const t = strings.timers;
const TIMERS = "/mock/training/timers";
const SETTINGS = "/mock/training/settings";

/** Where Training's screens lead back to; the Training place is T3.9's. */
const TRAINING_BACK = { label: t.training, target: { to: "/mock/shell/more" } };

/** A screen of Training, in the shell, with a back link. */
function Screen({
  scene,
  title,
  back = TRAINING_BACK,
  offline = false,
  children,
}: {
  scene: string;
  title: string;
  back?: { label: string; target: Target };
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
      links={shellLinks({})}
      trends={TRENDS}
      offline={offline}
    >
      {children}
    </AppShell>
  );
}

/** The clock, moving: the moment now, again every quarter second. */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

/** A local time of day, as the phone would say it: "12:17". */
function localTime(ms: number): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: MOCK_ZONE,
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(ms));
}

const S = 1000;
const LEAD = 10 * S;

const INTERVALS = STARTING_SHAPES.intervals;
const EVERY_MINUTE = STARTING_SHAPES.every_minute;
const AS_MANY = STARTING_SHAPES.as_many_rounds;
const CAPPED: TimerShape = { kind: "for_time", capSeconds: 20 * 60 };
const STEPS = STARTING_SHAPES.steps;

/** A record started so that `runSeconds` have run after the lead-in at `at`. */
function ranFor(shape: TimerShape, runSeconds: number, at: number, extra?: Partial<TimerRecord>) {
  return {
    shape,
    startedAt: at - LEAD - runSeconds * S,
    leadInMs: LEAD,
    pausedAt: null,
    pausedMs: 0,
    stoppedAt: null,
    ...extra,
  } satisfies TimerRecord;
}

/** A record that ran to its end, `ago` seconds before `at`. */
function finished(shape: TimerShape, at: number, ago = 5) {
  return ranFor(shape, (timerLength(shape) ?? 0) + ago, at);
}

/** A record ended by the member after `runSeconds`. */
function stoppedAfter(shape: TimerShape, runSeconds: number, at: number) {
  const record = ranFor(shape, runSeconds + 20, at);
  return { ...record, stoppedAt: record.startedAt + LEAD + runSeconds * S };
}

type TimerScene = SceneOf<"timers">;

const BEFORE: Partial<Record<TimerScene, RunKind>> = {
  "before-intervals": "intervals",
  "before-every-minute": "every_minute",
  "before-as-many-rounds": "as_many_rounds",
  "before-for-time": "for_time",
  "before-steps": "steps",
  "before-range": "intervals",
  "sound-off": "intervals",
  cannot: "intervals",
  offline: "intervals",
};

/** What each running or finished scene starts from, at the moment the page opened. */
function recordFor(scene: TimerScene, at: number): TimerRecord | null {
  switch (scene) {
    case "lead-in":
      return { ...ranFor(INTERVALS, 0, at), startedAt: at - 3 * S };
    case "work":
    case "end-early":
      return ranFor(INTERVALS, 2 * 60 + 15, at);
    case "rest":
      return ranFor(INTERVALS, 2 * 60 + 48, at);
    case "paused":
      return ranFor(INTERVALS, 100, at, { pausedAt: at - 30 * S, startedAt: at - LEAD - 130 * S });
    case "every-minute":
      return ranFor(EVERY_MINUTE, 72, at);
    case "found-again":
      return ranFor(EVERY_MINUTE, 6 * 60 + 22, at);
    case "as-many-rounds":
      return ranFor(AS_MANY, 5 * 60 + 20, at);
    case "for-time":
      return ranFor(CAPPED, 8 * 60 + 5, at);
    case "steps":
      return ranFor(STEPS, 6 * 60 + 30, at);
    case "ended-away":
      return finished(INTERVALS, at, 25 * 60);
    case "ended-early":
      return stoppedAfter(INTERVALS, 4 * 60 + 10, at);
    case "result-intervals":
      return finished(INTERVALS, at);
    case "result-every-minute":
      return finished(EVERY_MINUTE, at);
    case "result-as-many-rounds":
    case "result-range":
      return finished(AS_MANY, at);
    case "result-for-time":
      return stoppedAfter({ kind: "for_time", capSeconds: null }, 14 * 60 + 32, at);
    case "result-capped":
      return finished(CAPPED, at);
    case "result-steps":
      return finished(STEPS, at);
    case "routine":
      return ranFor(INTERVALS, 70, at);
    case "routine-done":
      return finished(AS_MANY, at);
    default:
      return null;
  }
}

export function MockTimers() {
  const { scene } = useScene("timers", TIMERS);
  return <TimersScene key={scene} scene={scene} />;
}

function TimersScene({ scene }: { scene: TimerScene }) {
  const { go, at } = useScene("timers", TIMERS);
  const controls = <MockControls screen="timers" scene={scene} path={TIMERS} />;
  const now = useNow();
  const [opened] = useState(() => Date.now());
  const [record, setRecord] = useState(() => recordFor(scene, opened));
  const [ending, setEnding] = useState(scene === "end-early");
  const today = strings.today.longDay(MOCK_TODAY);
  const beforeOf: Record<RunKind, TimerScene> = {
    intervals: "before-intervals",
    every_minute: "before-every-minute",
    as_many_rounds: "before-as-many-rounds",
    for_time: "before-for-time",
    steps: "before-steps",
  };

  if (scene === "list") {
    return (
      <Screen scene={scene} title={t.title}>
        <TimerListScreen
          last={{ intervals: { ...INTERVALS, workSeconds: 45, restSeconds: 15, rounds: 10 } }}
          links={{ open: (kind) => at(beforeOf[kind]) }}
        />
        {controls}
      </Screen>
    );
  }

  const kind = BEFORE[scene];
  if (kind) {
    const start: TimerShape =
      scene === "before-range"
        ? // Out of range on purpose, as typed: the form says what to check.
          ({ ...INTERVALS, restSeconds: 2, rounds: 0 } as TimerShape)
        : kind === "for_time"
          ? CAPPED
          : STARTING_SHAPES[kind];
    return (
      <Screen scene={scene} title={kindName(kind)} offline={scene === "offline"}>
        <TimerSetupScreen
          kind={kind}
          start={start}
          tried={scene === "before-range"}
          sound={scene !== "sound-off"}
          cannot={scene === "cannot" ? ["tone", "awake"] : []}
          links={{ settings: { to: SETTINGS } }}
          onStart={() => go("lead-in")}
        />
        {controls}
      </Screen>
    );
  }

  if (scene === "band") {
    return (
      <AppShell
        key={scene}
        place="today"
        title={strings.shell.places.today}
        me={{ name: me.member.displayName }}
        links={shellLinks({})}
        trends={TRENDS}
        timer={{ kind: kindName("intervals"), open: at("work") }}
      >
        <p className="px-1 text-subhead text-ink-secondary">{mockStrings.timers.bandNote}</p>
        {controls}
      </AppShell>
    );
  }

  if (scene === "logged" || scene === "logged-offline") {
    return (
      <Screen scene={scene} title={kindName("as_many_rounds")} offline={scene === "logged-offline"}>
        <TimerLoggedScreen
          name={t.workoutName(kindName("as_many_rounds"), null)}
          length={lengthWords(AS_MANY.seconds)}
          result={{ kind: "rounds", rounds: 12, reps: 5 }}
          day={today}
          waiting={scene === "logged-offline"}
          links={{ today: { to: "/mock/today" }, another: at("list") }}
        />
        {controls}
      </Screen>
    );
  }

  if (!record) return null;
  const state = timerState(record, now);

  if (scene === "routine" || scene === "routine-done") {
    return (
      <Screen scene={scene} title={mockStrings.timers.routine}>
        <TimerPanel
          record={record}
          now={now}
          result={scene === "routine-done" ? { kind: "rounds", rounds: 9, reps: 4 } : null}
          ending={ending}
          onSkip={() => setRecord((r) => r && skipLeadIn(r, Date.now()))}
          onPause={() => setRecord((r) => r && pauseTimer(r, Date.now()))}
          onResume={() => setRecord((r) => r && resumeTimer(r, Date.now()))}
          onEnd={() => setEnding(true)}
          onKeepGoing={() => setEnding(false)}
          onConfirmEnd={() => {
            setEnding(false);
            setRecord((r) => r && stopTimer(r, Date.now()));
          }}
          onResult={() => undefined}
        />
        <p className="mt-3 px-1 text-footnote text-ink-secondary">
          {mockStrings.timers.routineNote}
        </p>
        {controls}
      </Screen>
    );
  }

  if (state.finished) {
    const endedAway = scene === "ended-away";
    const endMs =
      record.stoppedAt ??
      record.startedAt + record.pausedMs + record.leadInMs + (timerLength(record.shape) ?? 0) * S;
    return (
      <Screen scene={scene} title={kindName(record.shape.kind)}>
        <TimerResultScreen
          record={record}
          now={now}
          end={{ endedAt: endedAway ? localTime(endMs) : null }}
          day={today}
          tried={scene === "result-range"}
          status="ready"
          onLog={() => go("logged")}
          onDone={() => go("list")}
        />
        {controls}
      </Screen>
    );
  }

  return (
    <Screen scene={scene} title={kindName(record.shape.kind)}>
      <TimerRunScreen
        record={record}
        now={now}
        foundAgain={scene === "found-again"}
        ending={ending}
        onSkip={() => setRecord((r) => r && skipLeadIn(r, Date.now()))}
        onPause={() => setRecord((r) => r && pauseTimer(r, Date.now()))}
        onResume={() => setRecord((r) => r && resumeTimer(r, Date.now()))}
        onEnd={() => setEnding(true)}
        onFinish={() => setRecord((r) => r && stopTimer(r, Date.now()))}
        onKeepGoing={() => setEnding(false)}
        onConfirmEnd={() => {
          setEnding(false);
          setRecord((r) => r && stopTimer(r, Date.now()));
        }}
      />
      {controls}
    </Screen>
  );
}

// Training settings (feature spec §54).

type SettingsScene = SceneOf<"trainingSettings">;

function settingsFor(scene: SettingsScene): TrainingSettings {
  const pounds = defaultTrainingSettings("lb");
  const kilograms = defaultTrainingSettings("kg");
  switch (scene) {
    case "kilograms":
      return kilograms;
    case "plates-own":
      return {
        ...kilograms,
        plates: [
          ...kilograms.plates.map((p) => (p.kg === 25 ? { ...p, pairs: 2 } : p)),
          { kg: 1, pairs: null },
        ].sort((a, b) => b.kg - a.kg),
      };
    case "brzycki":
      return { ...pounds, oneRepFormula: "brzycki" };
    case "offer":
      return { ...pounds, weightUnit: "kg" };
    case "saving":
    case "saved":
    case "failed":
      return { ...pounds, sound: false };
    default:
      return pounds;
  }
}

function statusFor(scene: SettingsScene): SettingStatus {
  switch (scene) {
    case "saving":
      return { key: "sound", state: "saving" };
    case "saved":
      return { key: "sound", state: "saved" };
    case "failed":
      return { key: "sound", state: "failed" };
    default:
      return null;
  }
}

export function MockTrainingSettings() {
  const { scene } = useScene("trainingSettings", SETTINGS);
  return <SettingsScene key={scene} scene={scene} />;
}

function SettingsScene({ scene }: { scene: SettingsScene }) {
  const { at } = useScene("trainingSettings", SETTINGS);
  const [settings, setSettings] = useState(() => settingsFor(scene));
  const [status, setStatus] = useState(() => statusFor(scene));
  const [offer, setOffer] = useState<"lb" | "kg" | null>(scene === "offer" ? "kg" : null);
  const plates = scene === "plates" || scene === "plates-own";
  const offline = scene === "offline";
  const change = (key: SettingKey, patch: Partial<TrainingSettings>) => {
    setSettings((s) => ({ ...s, ...patch }));
    setStatus({ key, state: "saved" });
    if (key === "weightUnit" && patch.weightUnit && patch.weightUnit !== settings.weightUnit) {
      setOffer(patch.weightUnit);
    }
  };
  return (
    <Screen
      scene={scene}
      title={plates ? strings.trainingSettings.platesTitle : strings.trainingSettings.title}
      back={
        plates ? { label: strings.trainingSettings.title, target: at("pounds") } : TRAINING_BACK
      }
      offline={offline}
    >
      <TrainingSettingsScreen
        settings={scene === "loading" ? "loading" : scene === "error" ? "failed" : settings}
        view={plates ? "plates" : "main"}
        status={status}
        offline={offline}
        cannot={scene === "cannot" ? ["tone", "awake"] : []}
        offer={offer}
        links={{
          plates: at("plates"),
          zones: {
            target: { to: "/mock/training/zones" },
            line: strings.activities.zones.rowSet(180),
          },
        }}
        onChange={change}
        onTakeOffer={() => {
          if (offer) setSettings((s) => ({ ...s, ...usualSetOf(offer), plateUnit: offer }));
          setOffer(null);
          setStatus({ key: "plates", state: "saved" });
        }}
        onDeclineOffer={() => setOffer(null)}
        onRetry={() => undefined}
      />
      <MockControls screen="trainingSettings" scene={scene} path={SETTINGS} />
    </Screen>
  );
}
