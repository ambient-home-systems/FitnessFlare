import { defaultTrainingSettings, startTimer, type TimerRecord } from "@fitnessflare/schema";
import { type ReactNode, useEffect, useState } from "react";
import type { AlertOffer } from "../pages/training/AlertParts";
import {
  kindName,
  STARTING_SHAPES,
  TimerRunScreen,
  TimerSetupScreen,
} from "../pages/training/TimerScreens";
import { TrainingSettingsScreen } from "../pages/training/TrainingSettingsScreen";
import { AppShell } from "../shell/AppShell";
import { strings } from "../strings";
import type { AlertsState } from "../strings/alerts";
import type { Target } from "../ui/AppLink";
import { me, shellLinks } from "./data";
import { NOTHING, TRENDS, useScene } from "./MockCheckIn";
import { MockControls } from "./MockControls";
import { AlertRestScene } from "./MockWorkout";
import type { SceneOf } from "./scenes";

/*
 * T3.33's mock of alerts on a locked phone (plan §8.1): the switch in
 * Training settings in each state iOS and the install allow, the one-time
 * offer on a timer's set-up and on the rest band, and the line a timer or a
 * rest shows when its alert could not be set.
 */

const PATH = "/mock/training/alerts";
type Scene = SceneOf<"lockedAlerts">;

const SWITCH_STATES: Partial<Record<Scene, AlertsState>> = {
  off: "off",
  asking: "asking",
  on: "on",
  refused: "refused",
  "not-installed": "notInstalled",
  unsupported: "unsupported",
  "not-set-up": "notSetUp",
  failed: "failed",
  offline: "off",
};

export function MockAlerts() {
  const { scene } = useScene("lockedAlerts", PATH);
  return <AlertsScene key={scene} scene={scene} />;
}

function Frame({
  title,
  back,
  offline = false,
  children,
}: {
  title: string;
  back: { label: string; target: Target };
  offline?: boolean;
  children: ReactNode;
}) {
  return (
    <AppShell
      place="training"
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

const TRAINING_BACK = { label: strings.training.place.back, target: { to: "/mock/training" } };
const TIMERS_BACK = { label: strings.timers.title, target: { to: "/mock/training/timers" } };

function AlertsScene({ scene }: { scene: Scene }) {
  const { go } = useScene("lockedAlerts", PATH);
  const [now, setNow] = useState(() => Date.now());
  const [record] = useState<TimerRecord>(() =>
    startTimer(STARTING_SHAPES.intervals, Date.now() - 12_000, false),
  );
  useEffect(() => {
    const tick = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(tick);
  }, []);
  const controls = <MockControls screen="lockedAlerts" scene={scene} path={PATH} />;
  const offer: AlertOffer = { onTurnOn: () => go("asking"), onNotNow: () => go("off") };

  if (scene === "offer-rest" || scene === "no-alert-rest") {
    return (
      <AlertRestScene
        scene={scene}
        path={PATH}
        restAlert={scene === "offer-rest" ? { offer } : { noAlert: "offline" }}
        onDone={() => go("off")}
      />
    );
  }

  if (scene === "offer-timer" || scene === "timer-on") {
    return (
      <Frame title={kindName("intervals")} back={TIMERS_BACK}>
        <TimerSetupScreen
          kind="intervals"
          start={STARTING_SHAPES.intervals}
          sound
          cannot={[]}
          links={{ settings: { to: PATH, search: { scene: "off" } } }}
          onStart={() => go("no-alert-timer")}
          alertOffer={scene === "offer-timer" ? offer : undefined}
          alertsOn={scene === "timer-on"}
        />
        {controls}
      </Frame>
    );
  }

  if (scene === "no-alert-timer") {
    return (
      <Frame title={kindName("intervals")} back={TIMERS_BACK}>
        <TimerRunScreen
          record={record}
          now={now}
          noAlert="offline"
          onSkip={NOTHING}
          onPause={NOTHING}
          onResume={NOTHING}
          onEnd={NOTHING}
          onFinish={NOTHING}
          onKeepGoing={NOTHING}
          onConfirmEnd={NOTHING}
        />
        {controls}
      </Frame>
    );
  }

  const state = SWITCH_STATES[scene] ?? "off";
  const offline = scene === "offline";
  return (
    <Frame title={strings.trainingSettings.title} back={TRAINING_BACK} offline={offline}>
      <TrainingSettingsScreen
        settings={defaultTrainingSettings("lb")}
        view="main"
        status={null}
        offline={offline}
        cannot={[]}
        offer={null}
        links={{ plates: { to: "/mock/training/settings", search: { scene: "plates" } } }}
        onChange={NOTHING}
        onTakeOffer={NOTHING}
        onDeclineOffer={NOTHING}
        onRetry={NOTHING}
        alerts={{
          state,
          onChange: (on) => go(on ? (state === "failed" ? "on" : "asking") : "off"),
        }}
      />
      {controls}
    </Frame>
  );
}
