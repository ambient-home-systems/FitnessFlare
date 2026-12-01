import { useRouterState } from "@tanstack/react-router";
import { useState } from "react";
import { resetPassword } from "../../api/auth";
import { useOnline } from "../../api/useOnline";
import { ResetPasswordScreen, type ResetStep } from "./ResetPasswordScreen";

/**
 * Choosing a new password from a reset link (T0.17): the approved screen,
 * connected. The link is `/reset-password#<token>`; the token is after `#`,
 * so it never reaches a server log. The library has no way to check a token
 * without spending it, so a link that no longer works is found when saving.
 */
export function ResetPasswordPage() {
  const token = useRouterState({ select: (state) => state.location.hash });
  const online = useOnline();
  const [step, setStep] = useState<ResetStep>(token === "" ? "invalid" : "ready");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<"failed">();

  const save = async (password: string) => {
    setBusy(true);
    setProblem(undefined);
    const result = await resetPassword(token, password);
    setBusy(false);
    if (result.ok) {
      setStep("saved");
    } else if (result.failure === "wrong") {
      setStep("invalid");
    } else {
      setProblem("failed");
    }
  };

  return (
    <ResetPasswordScreen
      step={step}
      busy={busy}
      problem={problem}
      offline={!online}
      onSave={(password) => void save(password)}
      signIn={{ to: "/sign-in" }}
    />
  );
}
