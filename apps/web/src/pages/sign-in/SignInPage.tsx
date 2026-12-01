import { useQueryClient } from "@tanstack/react-query";
import { Navigate, useNavigate, useSearch } from "@tanstack/react-router";
import { useState } from "react";
import {
  type AuthFailure,
  signInWithPasskey,
  signInWithPassword,
  verifySignInCode,
} from "../../api/auth";
import { useInstall } from "../../api/queries";
import { useOnline } from "../../api/useOnline";
import { finishSignIn } from "./finishSignIn";
import { type SignInBusy, type SignInProblem, SignInScreen, type SignInStep } from "./SignInScreen";

/** The problem each refusal shows, by what was being tried. */
function problemFor(
  failure: AuthFailure,
  tried: "passkey" | "password" | "app" | "backup",
): SignInProblem {
  switch (failure) {
    case "rateLimited":
      return "rateLimited";
    case "forbidden":
      return "notAllowed";
    case "unavailable":
    case "unreachable":
    case "signedOut":
      return "unavailable";
    default:
      return tried === "passkey"
        ? "passkeyCancelled"
        : tried === "password"
          ? "wrongPassword"
          : tried === "app"
            ? "wrongCode"
            : "wrongBackupCode";
  }
}

/**
 * Signing in (T0.12): the approved screen, talking to the sign-in library. On
 * an empty install there is nobody to sign in, so it hands over to the owner's
 * sign-up. Signing in leads to Today.
 */
export function SignInPage() {
  const search = useSearch({ strict: false }) as { problem?: string };
  const install = useInstall();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const online = useOnline();
  const [step, setStep] = useState<SignInStep>("credentials");
  const [busy, setBusy] = useState<SignInBusy>(null);
  const [problem, setProblem] = useState<SignInProblem | undefined>(
    search.problem === "not-allowed" ? "notAllowed" : undefined,
  );

  if (install.data?.firstRun) {
    return <Navigate to="/invitation" replace />;
  }

  const finish = async () => {
    const outcome = await finishSignIn(queryClient);
    if (outcome === "ok") {
      await navigate({ to: "/today" });
      return;
    }
    setBusy(null);
    setStep("credentials");
    setProblem(outcome === "refused" ? "notAllowed" : "unavailable");
  };

  const attempt = async (
    tried: "passkey" | "password" | "app" | "backup",
    run: () => ReturnType<typeof signInWithPasskey>,
    then: () => Promise<void> = finish,
  ) => {
    setBusy(tried === "passkey" ? "passkey" : tried === "password" ? "password" : "code");
    setProblem(undefined);
    const result = await run();
    if (!result.ok) {
      setBusy(null);
      setProblem(problemFor(result.failure, tried));
      return;
    }
    await then();
  };

  return (
    <SignInScreen
      step={step}
      busy={busy}
      problem={problem}
      offline={!online}
      onPasskey={() => void attempt("passkey", signInWithPasskey)}
      onPassword={(email, password) => {
        let needsCode = false;
        void attempt(
          "password",
          async () => {
            const result = await signInWithPassword(email, password);
            needsCode = result.ok && result.value.needsCode;
            return result;
          },
          async () => {
            if (needsCode) {
              setBusy(null);
              setStep("code");
              return;
            }
            await finish();
          },
        );
      }}
      onCode={(code, kind) => void attempt(kind, () => verifySignInCode(code, kind))}
      onStep={(next) => {
        setProblem(undefined);
        setStep(next);
      }}
    />
  );
}
