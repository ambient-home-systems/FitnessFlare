import type { MeResponse } from "@fitnessflare/schema";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { type AuthFailure, confirmTotp, startTotp, stopTotp } from "../../api/auth";
import { keys } from "../../api/queries";
import { markSignedOut } from "../../api/session";
import { useOnline } from "../../api/useOnline";
import { SignedInFrame } from "../../shell/SignedInFrame";
import { strings } from "../../strings";
import { type TotpProblem, TotpSetupScreen, type TotpStep } from "./TotpSetupScreen";

/** Where setting up or turning off has got to, while it is under way. Null: as `/me` says. */
type Flow =
  | { step: "password"; purpose: "turn-on" | "turn-off" }
  | { step: "setup" | "backup"; totpUri: string; backupCodes: string[] };

function Authenticator({ me }: { me: MeResponse }) {
  const queryClient = useQueryClient();
  const online = useOnline();
  const [flow, setFlow] = useState<Flow | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<TotpProblem>();

  const step: TotpStep = flow?.step ?? (me.signIn.totp ? "on" : "password");
  const purpose = flow?.step === "password" ? flow.purpose : "turn-on";

  const refused = (failure: AuthFailure, wrong: TotpProblem) => {
    if (failure === "signedOut") markSignedOut();
    setProblem(failure === "wrong" ? wrong : "failed");
  };
  /** Waits for `/me` to say what changed, so the screen never shows the step before. */
  const reloadMe = () => queryClient.invalidateQueries({ queryKey: keys.me });

  const submitPassword = async (password: string) => {
    setBusy(true);
    setProblem(undefined);
    if (purpose === "turn-off") {
      const result = await stopTotp(password);
      if (result.ok) {
        await reloadMe();
        setFlow(null);
      } else {
        refused(result.failure, "wrongPassword");
      }
    } else {
      const result = await startTotp(password);
      if (result.ok) {
        setFlow({ step: "setup", ...result.value });
      } else {
        refused(result.failure, "wrongPassword");
      }
    }
    setBusy(false);
  };

  const submitCode = async (code: string) => {
    if (flow?.step !== "setup") return;
    setBusy(true);
    setProblem(undefined);
    const result = await confirmTotp(code);
    if (result.ok) {
      await reloadMe();
      setFlow({ ...flow, step: "backup" });
    } else {
      refused(result.failure, "wrongCode");
    }
    setBusy(false);
  };

  return (
    <TotpSetupScreen
      // A new step starts with empty boxes.
      key={`${step}-${purpose}`}
      step={step}
      purpose={purpose}
      busy={busy}
      problem={problem}
      offline={!online}
      totpUri={flow && "totpUri" in flow ? flow.totpUri : undefined}
      backupCodes={flow && "backupCodes" in flow ? flow.backupCodes : []}
      onPassword={(password) => void submitPassword(password)}
      onCode={(code) => void submitCode(code)}
      onSaved={() => setFlow(null)}
      onTurnOff={() => {
        setProblem(undefined);
        setFlow({ step: "password", purpose: "turn-off" });
      }}
      onCancel={() => {
        setProblem(undefined);
        setFlow(null);
      }}
    />
  );
}

/** The authenticator app under More (T0.12): setting it up, its backup codes, and turning it off. */
export function AuthenticatorPage() {
  return (
    <SignedInFrame
      place="more"
      title={strings.twoFactor.title}
      back={{ label: strings.more.title, target: { to: "/more" } }}
    >
      {(me) => <Authenticator me={me} />}
    </SignedInFrame>
  );
}
