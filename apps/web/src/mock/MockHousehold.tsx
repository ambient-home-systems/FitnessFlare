import { alex, FIXTURE_TIME, robin, sam } from "@fitnessflare/schema/fixtures";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { HouseholdScreen } from "../pages/household/HouseholdScreen";
import { InviteScreen } from "../pages/household/InviteScreen";
import { MemberScreen } from "../pages/household/MemberScreen";
import { ProviderSettingsScreen } from "../pages/household/ProviderSettingsScreen";
import { AppShell } from "../shell/AppShell";
import { strings } from "../strings";
import { mockCasey, mockHousehold, mockInvitationLink, mockResetLink, shellLinks } from "./data";
import { MockControls } from "./MockControls";
import { type MockScreen, parseScene, type SceneOf, sceneSearch } from "./scenes";

function useScene<S extends MockScreen>(screen: S, path: string) {
  const search = useSearch({ strict: false }) as { scene?: string };
  const scene = parseScene(screen, search.scene);
  const navigate = useNavigate();
  const go = (next: SceneOf<S>) =>
    navigate({ to: path, search: sceneSearch(screen, next), replace: true });
  return { scene, go };
}

const toMore = { label: strings.more.title, target: { to: "/mock/shell/more" } };
const toHousehold = { label: strings.household.title, target: { to: "/mock/household" } };
const asViewer = (member: typeof alex) => ({ id: member.id, role: member.role });

/** Where a member's row leads in the harness: the state of the member page that shows them. */
function memberScene(id: string): Record<string, string> {
  if (id === alex.id) return { scene: "self" };
  if (id === robin.id) return { scene: "admin" };
  if (id === mockCasey.id) return { scene: "turned-off" };
  return {};
}

/** The household, as the owner or an admin sees it, in each of its states. */
export function MockHousehold() {
  const path = "/mock/household";
  const { scene, go } = useScene("household", path);
  const viewer = scene === "admin" ? robin : alex;
  return (
    <AppShell
      place="more"
      title={strings.household.title}
      back={toMore}
      me={{ name: viewer.displayName }}
      links={shellLinks({})}
      offline={scene === "offline"}
    >
      <HouseholdScreen
        viewer={asViewer(viewer)}
        household={
          scene === "loading"
            ? "loading"
            : scene === "failed"
              ? "failed"
              : scene === "no-invitations"
                ? { ...mockHousehold, invitations: [] }
                : mockHousehold
        }
        now={FIXTURE_TIME}
        withdrawing={scene === "withdrawing" ? (mockHousehold.invitations[0]?.id ?? null) : null}
        problem={scene === "withdraw-failed" ? "withdrawFailed" : undefined}
        offline={scene === "offline"}
        links={{
          invite: { to: "/mock/invite", search: scene === "admin" ? { scene: "admin" } : {} },
          member: (id) => ({ to: "/mock/member", search: memberScene(id) }),
        }}
        onWithdraw={() => go("no-invitations")}
        onRetry={() => go("owner")}
      />
      <MockControls screen="household" scene={scene} path={path} />
    </AppShell>
  );
}

/** Inviting someone, in each of its states. */
export function MockInvite() {
  const path = "/mock/invite";
  const { scene, go } = useScene("invite", path);
  return (
    <AppShell
      place="more"
      title={strings.invite.title}
      back={toHousehold}
      me={{ name: (scene === "admin" ? robin : alex).displayName }}
      links={shellLinks({})}
      offline={scene === "offline"}
    >
      <InviteScreen
        key={scene}
        viewerRole={scene === "admin" ? "admin" : "owner"}
        made={
          scene === "made"
            ? {
                email: "jordan@example.com",
                link: mockInvitationLink,
                expiresAt: "2026-11-09T12:00:00.000Z",
              }
            : undefined
        }
        busy={scene === "creating"}
        problem={
          scene === "already-member" ? "alreadyMember" : scene === "failed" ? "failed" : undefined
        }
        offline={scene === "offline"}
        initial={
          scene === "problems"
            ? { email: "jordan at example", check: true }
            : scene === "creating" || scene === "failed"
              ? { email: "jordan@example.com" }
              : scene === "already-member"
                ? { email: sam.email }
                : undefined
        }
        onCreate={() => go("made")}
        onAnother={() => go("owner")}
        done={toHousehold.target}
      />
      <MockControls screen="invite" scene={scene} path={path} />
    </AppShell>
  );
}

/** One member's sign-in, in each of its states. */
export function MockMember() {
  const path = "/mock/member";
  const { scene, go } = useScene("member", path);
  const viewer = scene === "by-admin" || scene === "peer" ? robin : alex;
  const member =
    scene === "admin" || scene === "peer"
      ? robin
      : scene === "self"
        ? alex
        : scene === "turned-off"
          ? mockCasey
          : sam;
  return (
    <AppShell
      place="more"
      title={member.displayName}
      back={toHousehold}
      me={{ name: viewer.displayName }}
      links={shellLinks({})}
      offline={scene === "offline"}
    >
      <MemberScreen
        viewer={asViewer(viewer)}
        member={
          scene === "loading"
            ? "loading"
            : scene === "failed"
              ? "failed"
              : scene === "gone"
                ? "gone"
                : member
        }
        resetLink={
          scene === "link-made"
            ? { link: mockResetLink, expiresAt: "2026-11-03T12:00:00.000Z" }
            : undefined
        }
        busy={scene === "making-link" ? "reset" : scene === "turning-off" ? "status" : null}
        confirmingOff={scene === "confirm-off" || scene === "turning-off"}
        problem={
          scene === "conflict" ? "conflict" : scene === "no-password" ? "noPassword" : undefined
        }
        offline={scene === "offline"}
        onResetLink={() => go("link-made")}
        onRole={() => go("ready")}
        onTurnOff={() => go("confirm-off")}
        onConfirmOff={() => go("turned-off")}
        onCancelOff={() => go("ready")}
        onTurnOn={() => go("ready")}
        onRetry={() => go("ready")}
      />
      <MockControls screen="member" scene={scene} path={path} />
    </AppShell>
  );
}

/** The food providers' settings, for the owner and admins (after T1.9). The key below is invented. */
export function MockProviderSettings() {
  const { scene, go } = useScene("providers", "/mock/providers");
  const saved = {
    usdaKey: { state: "app" as const, last4: "Q7mX" },
    contact: "household@example.com",
    updatedAt: FIXTURE_TIME,
  };
  const settings =
    scene === "loading"
      ? ("loading" as const)
      : scene === "error"
        ? ("failed" as const)
        : scene === "none"
          ? { usdaKey: { state: "none" as const, last4: null }, contact: null, updatedAt: null }
          : scene === "unreadable"
            ? { ...saved, usdaKey: { state: "unreadable" as const, last4: null } }
            : saved;
  return (
    <AppShell
      key={scene}
      place="more"
      title={strings.providerSettings.title}
      back={toMore}
      me={{ name: alex.displayName }}
      links={shellLinks({})}
      offline={scene === "offline"}
    >
      <ProviderSettingsScreen
        settings={settings}
        status={
          scene === "saving"
            ? "saving"
            : scene === "saved"
              ? "saved"
              : scene === "failed"
                ? "failed"
                : "ready"
        }
        offline={scene === "offline"}
        onSave={() => go("saving")}
        onRetry={() => go("set")}
      />
      <MockControls screen="providers" scene={scene} path="/mock/providers" />
    </AppShell>
  );
}
