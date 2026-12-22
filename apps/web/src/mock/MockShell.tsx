import { sam } from "@fitnessflare/schema/fixtures";
import { useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { MoreScreen } from "../pages/account/MoreScreen";
import { PasskeysScreen } from "../pages/account/PasskeysScreen";
import { PasswordResetsScreen } from "../pages/account/PasswordResetsScreen";
import { TotpSetupScreen } from "../pages/account/TotpSetupScreen";
import { AppShell, type ResetNotice, type ShellMember } from "../shell/AppShell";
import { PLACES, type Place } from "../shell/nav";
import { ShellLoading } from "../shell/ShellLoading";
import { strings } from "../strings";
import { mockStrings } from "../strings/mock";
import { Card } from "../ui/Card";
import { ScreenProblem } from "../ui/ScreenProblem";
import { me, mockBackupCodes, mockPasskeys, mockResets, mockTotpUri, shellLinks } from "./data";
import { MockControls } from "./MockControls";
import { parseScene, type SceneOf, sceneSearch } from "./scenes";

type ShellScene = SceneOf<"shell">;

const TITLES: Record<Place, string> = {
  today: strings.shell.places.today,
  foods: strings.shell.places.foods,
  log: strings.shell.places.log,
  goals: strings.shell.places.goals,
  more: strings.more.title,
};

function shellMember(scene: ShellScene): ShellMember {
  if (scene === "loading") {
    return "loading";
  }
  if (scene === "error") {
    return "failed";
  }
  return { name: (scene === "reset" ? sam : me.member).displayName };
}

/** The band for the newest of Sam's reset links (T0.19), leading to the list. */
const samsResetNotice = (search: Record<string, string>): ResetNotice => ({
  madeBy: mockResets[0]?.madeBy ?? null,
  madeAt: mockResets[0]?.madeAt ?? "",
  timeZone: sam.timeZone,
  link: { to: "/mock/password-resets", search },
});

/** The shell around a placeholder page, or around More, in each of its states. */
export function MockShell() {
  const { place: rawPlace } = useParams({ strict: false }) as { place?: string };
  const place: Place = (PLACES as readonly string[]).includes(rawPlace ?? "")
    ? (rawPlace as Place)
    : "today";
  const search = useSearch({ strict: false }) as { scene?: string };
  const scene = parseScene("shell", search.scene);
  const navigate = useNavigate();
  const path = `/mock/shell/${place}`;
  // The tab bar keeps the state.
  const kept = sceneSearch("shell", scene);

  const page =
    scene === "loading" ? (
      <ShellLoading />
    ) : scene === "error" ? (
      <ScreenProblem
        title={strings.shell.loadFailed.title}
        body={strings.shell.loadFailed.body}
        onRetry={() => navigate({ to: path, search: {} })}
      />
    ) : place === "more" && scene === "reset" ? (
      <MoreScreen
        name={sam.displayName}
        email={sam.email}
        passkeyCount={0}
        totpOn={false}
        resetCount={mockResets.length}
        links={{
          passkeys: { to: "/mock/passkeys" },
          twoFactor: { to: "/mock/authenticator" },
          passwordResets: { to: "/mock/password-resets", search: { scene: "several" } },
        }}
        onSignOut={() => navigate({ to: "/mock/sign-in", search: {} })}
      />
    ) : place === "more" ? (
      <MoreScreen
        name={me.member.displayName}
        email={me.member.email}
        passkeyCount={me.signIn.passkeys}
        totpOn={me.signIn.totp}
        links={{
          passkeys: { to: "/mock/passkeys" },
          twoFactor: { to: "/mock/authenticator" },
          passwordResets: { to: "/mock/password-resets", search: { scene: "none" } },
          // Alex is the owner, so More leads to the household (T0.16).
          household: { to: "/mock/household" },
          providers: { to: "/mock/providers" },
          // Food and units (T1.5).
          settings: {
            profile: { to: "/mock/settings/profile" },
            units: { to: "/mock/settings/units" },
            mealTypes: { to: "/mock/settings/meal-types" },
            nutrients: { to: "/mock/settings/nutrients" },
            containers: { to: "/mock/settings/containers" },
          },
        }}
        signOutProblem={
          scene === "sign-out-offline"
            ? "offline"
            : scene === "sign-out-failed"
              ? "failed"
              : undefined
        }
        signOutWaiting={scene === "sign-out-waiting" ? 2 : undefined}
        onSignOut={() => navigate({ to: "/mock/sign-in", search: {} })}
        onSignOutAnyway={() => navigate({ to: "/mock/sign-in", search: {} })}
        onStaySignedIn={() => navigate({ to: path, search: { scene: "own" } })}
      />
    ) : (
      <Card>
        <p className="text-subhead text-ink-secondary">{mockStrings.placeholder[place]}</p>
      </Card>
    );

  return (
    <AppShell
      key={scene}
      place={place}
      title={TITLES[place]}
      me={shellMember(scene)}
      links={shellLinks(kept)}
      signInAgain={scene === "signed-out" ? "/mock/sign-in" : undefined}
      offline={scene === "offline"}
      resetNotice={scene === "reset" ? samsResetNotice({}) : undefined}
    >
      {page}
      <MockControls screen="shell" scene={scene} path={path} />
    </AppShell>
  );
}

/** Passkeys under More, inside the shell. */
export function MockPasskeys() {
  const search = useSearch({ strict: false }) as { scene?: string };
  const scene = parseScene("passkeys", search.scene);
  const navigate = useNavigate();
  const path = "/mock/passkeys";
  const go = (next: SceneOf<"passkeys">) =>
    navigate({ to: path, search: sceneSearch("passkeys", next), replace: true });
  return (
    <AppShell
      place="more"
      title={strings.passkeys.title}
      back={{ label: strings.more.title, target: { to: "/mock/shell/more" } }}
      me={{ name: me.member.displayName }}
      links={shellLinks({})}
      offline={scene === "offline"}
    >
      <PasskeysScreen
        context="settings"
        passkeys={
          scene === "loading"
            ? "loading"
            : scene === "failed"
              ? "failed"
              : scene === "none"
                ? []
                : mockPasskeys
        }
        adding={scene === "waiting"}
        problem={scene === "cancelled" ? "cancelled" : undefined}
        remind={scene === "none"}
        offline={scene === "offline"}
        onAdd={() => go("one")}
        onNotNow={() => {}}
        onContinue={() => {}}
        onRetry={() => go("one")}
      />
      <MockControls screen="passkeys" scene={scene} path={path} />
    </AppShell>
  );
}

/** Setting up the authenticator app under More, inside the shell. */
export function MockAuthenticator() {
  const search = useSearch({ strict: false }) as { scene?: string };
  const scene = parseScene("authenticator", search.scene);
  const navigate = useNavigate();
  const path = "/mock/authenticator";
  const go = (next: SceneOf<"authenticator">) =>
    navigate({ to: path, search: sceneSearch("authenticator", next), replace: true });
  const step =
    scene === "setup" || scene === "code-wrong"
      ? "setup"
      : scene === "backup"
        ? "backup"
        : scene === "on"
          ? "on"
          : "password";
  const purpose = scene === "turn-off" ? "turn-off" : "turn-on";
  return (
    <AppShell
      place="more"
      title={strings.twoFactor.title}
      back={{ label: strings.more.title, target: { to: "/mock/shell/more" } }}
      me={{ name: me.member.displayName }}
      links={shellLinks({})}
      offline={scene === "offline"}
    >
      <TotpSetupScreen
        key={scene}
        step={step}
        purpose={purpose}
        problem={
          scene === "wrong-password"
            ? "wrongPassword"
            : scene === "code-wrong"
              ? "wrongCode"
              : undefined
        }
        offline={scene === "offline"}
        totpUri={mockTotpUri}
        backupCodes={mockBackupCodes}
        onPassword={() => go(purpose === "turn-off" ? "password" : "setup")}
        onCode={() => go("backup")}
        onSaved={() => go("on")}
        onTurnOff={() => go("turn-off")}
        onCancel={() => go("on")}
      />
      <MockControls screen="authenticator" scene={scene} path={path} />
    </AppShell>
  );
}

/**
 * The reset links made for Sam (T0.19), under More, inside the shell. The
 * band stays at the top until "Got it" is pressed on this phone.
 */
export function MockPasswordResets() {
  const search = useSearch({ strict: false }) as { scene?: string };
  const scene = parseScene("passwordResets", search.scene);
  const navigate = useNavigate();
  const path = "/mock/password-resets";
  const go = (next: SceneOf<"passwordResets">) =>
    navigate({ to: path, search: sceneSearch("passwordResets", next), replace: true });
  const resets = scene === "none" ? [] : scene === "one" ? mockResets.slice(0, 1) : mockResets;
  const acknowledged = scene === "seen" || scene === "none";
  return (
    <AppShell
      place="more"
      title={strings.passwordResets.title}
      back={{
        label: strings.more.title,
        target: { to: "/mock/shell/more", search: { scene: "reset" } },
      }}
      me={{ name: sam.displayName }}
      links={shellLinks({})}
      offline={scene === "offline"}
      resetNotice={acknowledged ? undefined : samsResetNotice(sceneSearch("passwordResets", scene))}
    >
      <PasswordResetsScreen
        resets={resets}
        timeZone={sam.timeZone}
        acknowledged={acknowledged}
        onSeen={() => go("seen")}
      />
      <MockControls screen="passwordResets" scene={scene} path={path} />
    </AppShell>
  );
}
