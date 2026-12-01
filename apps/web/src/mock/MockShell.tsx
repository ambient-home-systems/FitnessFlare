import { useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { MoreScreen } from "../pages/account/MoreScreen";
import { PasskeysScreen } from "../pages/account/PasskeysScreen";
import { TotpSetupScreen } from "../pages/account/TotpSetupScreen";
import { AppShell, type ShellMember } from "../shell/AppShell";
import { PLACES, type Place } from "../shell/nav";
import { strings } from "../strings";
import { mockStrings } from "../strings/mock";
import { Card } from "../ui/Card";
import { ScreenProblem } from "../ui/ScreenProblem";
import { Skeleton } from "../ui/Skeleton";
import { me, mockBackupCodes, mockPasskeys, mockTotpUri, shellLinks } from "./data";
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
  return { name: me.member.displayName };
}

function LoadingPage() {
  return (
    <>
      <Card>
        <span role="status" className="sr-only">
          {strings.common.loading}
        </span>
        <Skeleton className="h-[132px]" />
      </Card>
      <Card>
        <Skeleton className="h-[20px] w-1/3" />
        <Skeleton className="mt-4 h-[16px]" />
        <Skeleton className="mt-3 h-[16px] w-2/3" />
      </Card>
    </>
  );
}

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
      <LoadingPage />
    ) : scene === "error" ? (
      <ScreenProblem
        title={strings.shell.loadFailed.title}
        body={strings.shell.loadFailed.body}
        onRetry={() => navigate({ to: path, search: {} })}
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
        }}
        onSignOut={() => navigate({ to: "/mock/sign-in", search: {} })}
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
        onPassword={() => go("setup")}
        onCode={() => go("backup")}
        onSaved={() => go("on")}
        onTurnOff={() => go("password")}
      />
      <MockControls screen="authenticator" scene={scene} path={path} />
    </AppShell>
  );
}
