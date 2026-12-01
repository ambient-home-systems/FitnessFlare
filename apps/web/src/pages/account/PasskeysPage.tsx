import type { MeResponse } from "@fitnessflare/schema";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { addPasskey, passkeysSupported } from "../../api/auth";
import { usePasskeys } from "../../api/passkeys";
import { keys } from "../../api/queries";
import { markSignedOut } from "../../api/session";
import { useOnline } from "../../api/useOnline";
import { SignedInFrame } from "../../shell/SignedInFrame";
import { strings } from "../../strings";
import { deviceName } from "./deviceName";
import { type PasskeyProblem, PasskeysScreen } from "./PasskeysScreen";

function Passkeys({ me }: { me: MeResponse }) {
  const queryClient = useQueryClient();
  const online = useOnline();
  const passkeys = usePasskeys(me.member.id);
  const [adding, setAdding] = useState(false);
  const [problem, setProblem] = useState<PasskeyProblem | undefined>(
    passkeysSupported() ? undefined : "unsupported",
  );

  const add = async () => {
    setAdding(true);
    setProblem(undefined);
    const result = await addPasskey(deviceName());
    setAdding(false);
    if (result.ok) {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: keys.passkeys(me.member.id) }),
        queryClient.invalidateQueries({ queryKey: keys.me }),
      ]);
      return;
    }
    if (result.failure === "signedOut") {
      markSignedOut();
    }
    setProblem(result.failure === "cancelled" ? "cancelled" : "failed");
  };

  return (
    <PasskeysScreen
      context="settings"
      passkeys={passkeys.data ?? (passkeys.isError ? "failed" : "loading")}
      adding={adding}
      problem={problem}
      remind={me.signIn.askForSecondFactor}
      offline={!online}
      onAdd={() => void add()}
      onNotNow={() => {}}
      onContinue={() => {}}
      onRetry={() => void passkeys.refetch()}
    />
  );
}

/** Passkeys under More (T0.12): the member's passkeys, and adding another. */
export function PasskeysPage() {
  return (
    <SignedInFrame
      place="more"
      title={strings.passkeys.title}
      back={{ label: strings.more.title, target: { to: "/more" } }}
    >
      {(me) => <Passkeys me={me} />}
    </SignedInFrame>
  );
}
