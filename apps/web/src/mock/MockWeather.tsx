import { defaultTrainingSettings } from "@fitnessflare/schema";
import { useState } from "react";
import { MoreScreen } from "../pages/account/MoreScreen";
import { WeatherSettingsScreen } from "../pages/household/WeatherSettingsScreen";
import { TrainingSettingsScreen } from "../pages/training/TrainingSettingsScreen";
import { AppShell } from "../shell/AppShell";
import { strings } from "../strings";
import { me, shellLinks } from "./data";
import { MORE_LINKS, NOTHING, TRENDS, useScene } from "./MockCheckIn";
import { MockControls } from "./MockControls";
import type { SceneOf } from "./scenes";

/*
 * T3.22's mock of weather (feature spec §75.2): the install's switch under
 * More for the owner and admins, the More row, and a member's own switch in
 * Training settings, drawn only when the install has it on. A session's
 * forecast is drawn on the program session's mock.
 */

const PATH = "/mock/more/weather";
const w = strings.weather;
const MORE_BACK = {
  label: strings.more.title,
  target: { to: PATH, search: { scene: "more-admin" } },
};

export function MockWeather() {
  const { scene } = useScene("weatherSettings", PATH);
  return <WeatherScene key={scene} scene={scene} />;
}

function WeatherScene({ scene }: { scene: SceneOf<"weatherSettings"> }) {
  const { go } = useScene("weatherSettings", PATH);
  const [memberOn, setMemberOn] = useState(true);
  const controls = <MockControls screen="weatherSettings" scene={scene} path={PATH} />;

  if (scene === "more-admin" || scene === "more-member") {
    const admin = scene === "more-admin";
    return (
      <AppShell
        place="more"
        title={strings.more.title}
        me={{ name: me.member.displayName }}
        links={shellLinks({})}
        trends={TRENDS}
      >
        <MoreScreen
          name={me.member.displayName}
          email={me.member.email}
          passkeyCount={me.signIn.passkeys}
          totpOn={me.signIn.totp}
          links={{
            ...MORE_LINKS,
            household: admin ? MORE_LINKS.household : undefined,
            providers: admin ? MORE_LINKS.providers : undefined,
            weather: admin
              ? { target: { to: PATH, search: { scene: "on" } }, on: true }
              : undefined,
          }}
          onSignOut={NOTHING}
        />
        {controls}
      </AppShell>
    );
  }

  if (scene === "member-on" || scene === "member-off") {
    return (
      <AppShell
        place="more"
        title={strings.trainingSettings.title}
        back={{ label: strings.training.place.back, target: { to: "/mock/training" } }}
        me={{ name: me.member.displayName }}
        links={shellLinks({})}
        trends={TRENDS}
      >
        <TrainingSettingsScreen
          settings={defaultTrainingSettings("lb")}
          view="main"
          status={null}
          offline={false}
          cannot={[]}
          offer={null}
          links={{ plates: { to: "/mock/training/settings", search: { scene: "plates" } } }}
          onChange={NOTHING}
          onTakeOffer={NOTHING}
          onDeclineOffer={NOTHING}
          onRetry={NOTHING}
          weather={scene === "member-on" ? { on: memberOn, onChange: setMemberOn } : undefined}
        />
        {controls}
      </AppShell>
    );
  }

  return (
    <AppShell
      place="more"
      title={w.title}
      back={MORE_BACK}
      me={{ name: me.member.displayName }}
      links={shellLinks({})}
      trends={TRENDS}
      offline={scene === "offline"}
    >
      <WeatherSettingsScreen
        on={scene === "on" || scene === "saving"}
        status={scene === "saving" ? "saving" : "ready"}
        offline={scene === "offline"}
        onChange={(on) => go(on ? "saving" : "off")}
      />
      {controls}
    </AppShell>
  );
}
