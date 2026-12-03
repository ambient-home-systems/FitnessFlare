import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { addPasskey, passkeysSupported } from "../../api/auth";
import { keys } from "../../api/queries";
import { useOnline } from "../../api/useOnline";
import { PlainFrame } from "../../shell/PlainFrame";
import { strings } from "../../strings";
import { deviceName } from "../account/deviceName";
import { type PasskeyProblem, PasskeysScreen } from "../account/PasskeysScreen";

/**
 * The passkey prompt straight after signing up (T0.12): asked once, and it can
 * be put off. A second factor is asked for, never forced (the owner's decision
 * of 30 Nov 2026). Either way it leads to the first-run profile, then Today.
 */
export function PasskeyPromptPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const online = useOnline();
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState(false);
  const [problem, setProblem] = useState<PasskeyProblem | undefined>(
    passkeysSupported() ? undefined : "unsupported",
  );
  // Then the first-run profile, offered this once.
  const done = () => void navigate({ to: "/welcome/profile" });

  const add = async () => {
    setAdding(true);
    setProblem(undefined);
    const result = await addPasskey(deviceName());
    setAdding(false);
    if (result.ok) {
      setAdded(true);
      void queryClient.invalidateQueries({ queryKey: keys.me });
      return;
    }
    if (result.failure === "signedOut") {
      await navigate({ to: "/sign-in" });
      return;
    }
    setProblem(result.failure === "cancelled" ? "cancelled" : "failed");
  };

  return (
    <PlainFrame
      title={strings.passkeys.promptTitle}
      offline={online ? undefined : strings.passkeys.problems.offline}
    >
      <PasskeysScreen
        context="after-sign-up"
        passkeys={[]}
        adding={adding}
        added={added}
        problem={problem}
        offline={!online}
        onAdd={() => void add()}
        onNotNow={done}
        onContinue={done}
        onRetry={() => setProblem(undefined)}
      />
    </PlainFrame>
  );
}
