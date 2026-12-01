import { jordanInvitation } from "@fitnessflare/schema/fixtures";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { PasskeysScreen } from "../pages/account/PasskeysScreen";
import {
  AcceptInvitationScreen,
  type InvitationState,
} from "../pages/sign-in/AcceptInvitationScreen";
import { ResetPasswordScreen } from "../pages/sign-in/ResetPasswordScreen";
import { type SignInProblem, SignInScreen, type SignInStep } from "../pages/sign-in/SignInScreen";
import { PlainFrame } from "../shell/PlainFrame";
import { strings } from "../strings";
import { me } from "./data";
import { MockControls } from "./MockControls";
import { type MockScreen, parseScene, type SceneOf, sceneSearch } from "./scenes";

function useScene<S extends MockScreen>(screen: S, path: string) {
  const search = useSearch({ strict: false }) as { scene?: string };
  const scene = parseScene(screen, search.scene);
  const navigate = useNavigate();
  const go = (next: SceneOf<S>) =>
    navigate({ to: path, search: sceneSearch(screen, next), replace: true });
  return { scene, go, navigate };
}

const SIGN_IN_PROBLEMS: Partial<Record<SceneOf<"signIn">, SignInProblem>> = {
  "passkey-cancelled": "passkeyCancelled",
  "wrong-password": "wrongPassword",
  "rate-limited": "rateLimited",
  "not-allowed": "notAllowed",
  unavailable: "unavailable",
  "code-wrong": "wrongCode",
};

/** Signing in, in each of its states. Signing in leads to the shell; a password, to the code. */
export function MockSignIn() {
  const path = "/mock/sign-in";
  const { scene, go, navigate } = useScene("signIn", path);
  const step: SignInStep =
    scene === "code" || scene === "code-wrong"
      ? "code"
      : scene === "backup-code"
        ? "backup-code"
        : "credentials";
  const signedIn = () => navigate({ to: "/mock/shell/$place", params: { place: "today" } });
  return (
    <SignInScreen
      key={scene}
      step={step}
      busy={
        scene === "passkey-waiting" ? "passkey" : scene === "password-waiting" ? "password" : null
      }
      problem={SIGN_IN_PROBLEMS[scene]}
      offline={scene === "offline"}
      initialEmail={scene === "ready" || scene === "offline" ? "" : me.member.email}
      onPasskey={signedIn}
      onPassword={() => go("code")}
      onCode={signedIn}
      onStep={(next) => go(next === "credentials" ? "ready" : next)}
      after={<MockControls screen="signIn" scene={scene} path={path} />}
    />
  );
}

function invitationState(scene: SceneOf<"invitation">): InvitationState {
  switch (scene) {
    case "checking":
      return { kind: "checking" };
    case "invalid":
      return { kind: "invalid" };
    case "check-failed":
      return { kind: "failed" };
    case "first-run":
      return { kind: "first-run" };
    default:
      return { kind: "open", ...jordanInvitation };
  }
}

/** Accepting an invitation, in each of its states. Creating the account leads to the passkey prompt. */
export function MockInvitation() {
  const path = "/mock/invitation";
  const { scene, go, navigate } = useScene("invitation", path);
  return (
    <AcceptInvitationScreen
      key={scene}
      invitation={invitationState(scene)}
      busy={scene === "creating"}
      problem={scene === "create-failed" ? "createFailed" : undefined}
      offline={scene === "offline"}
      initial={
        scene === "problems"
          ? { name: "", password: "short", check: true }
          : scene === "creating" || scene === "create-failed"
            ? { name: "Jordan", password: "a long enough password" }
            : undefined
      }
      onCreate={() => navigate({ to: "/mock/passkey-prompt", search: {} })}
      onRetry={() => go("open")}
      signIn={{ to: "/mock/sign-in" }}
      after={<MockControls screen="invitation" scene={scene} path={path} />}
    />
  );
}

/** The passkey prompt straight after signing up, in each of its states. */
export function MockPasskeyPrompt() {
  const path = "/mock/passkey-prompt";
  const { scene, go, navigate } = useScene("passkeyPrompt", path);
  const done = () => navigate({ to: "/mock/shell/$place", params: { place: "today" } });
  return (
    <PlainFrame
      title={strings.passkeys.promptTitle}
      offline={scene === "offline" ? strings.passkeys.problems.offline : undefined}
      after={<MockControls screen="passkeyPrompt" scene={scene} path={path} />}
    >
      <PasskeysScreen
        context="after-sign-up"
        passkeys={[]}
        adding={scene === "waiting"}
        added={scene === "added"}
        problem={
          scene === "cancelled" ? "cancelled" : scene === "unsupported" ? "unsupported" : undefined
        }
        offline={scene === "offline"}
        onAdd={() => go("added")}
        onNotNow={done}
        onContinue={done}
        onRetry={() => go("ask")}
      />
    </PlainFrame>
  );
}

/** Choosing a new password from a reset link, in each of its states. Not connected yet (T0.12). */
export function MockResetPassword() {
  const path = "/mock/reset-password";
  const { scene, go } = useScene("resetPassword", path);
  return (
    <ResetPasswordScreen
      key={scene}
      step={scene === "saved" ? "saved" : scene === "invalid" ? "invalid" : "ready"}
      busy={scene === "saving"}
      problem={scene === "failed" ? "failed" : undefined}
      offline={scene === "offline"}
      initial={
        scene === "problems"
          ? { password: "short", check: true }
          : scene === "saving" || scene === "failed"
            ? { password: "a long enough password" }
            : undefined
      }
      onSave={() => go("saved")}
      signIn={{ to: "/mock/sign-in" }}
      after={<MockControls screen="resetPassword" scene={scene} path={path} />}
    />
  );
}
