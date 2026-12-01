import { useQueryClient } from "@tanstack/react-query";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useState } from "react";
import { type NewAccount, signUp } from "../../api/auth";
import { useInstall, useInvitation } from "../../api/queries";
import { useOnline } from "../../api/useOnline";
import { AcceptInvitationScreen, type InvitationState } from "./AcceptInvitationScreen";
import { finishSignIn } from "./finishSignIn";

/**
 * Accepting an invitation (T0.12): the approved screen, connected. The link is
 * `/invitation#<token>`; the token is after `#`, so it never reaches a server
 * log when the page opens (implementation plan §5.4). The page looks the
 * invitation up, signs up with the token, and goes on to the passkey prompt.
 *
 * With no token, on an empty install, the same screen sets up the owner's
 * account. With no token on an install that has members, there is nothing to
 * accept.
 */
export function AcceptInvitationPage() {
  const hash = useRouterState({ select: (state) => state.location.hash });
  const token = hash === "" ? null : hash;
  const invitation = useInvitation(token);
  const install = useInstall(token === null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const online = useOnline();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<"createFailed">();
  const [refused, setRefused] = useState(false);

  const state: InvitationState = refused
    ? { kind: "invalid" }
    : token !== null
      ? invitation.isPending
        ? { kind: "checking" }
        : invitation.isError
          ? { kind: "failed" }
          : invitation.data === null
            ? { kind: "invalid" }
            : { kind: "open", ...invitation.data }
      : install.isPending
        ? { kind: "checking" }
        : install.isError
          ? { kind: "failed" }
          : install.data.firstRun
            ? { kind: "first-run" }
            : { kind: "invalid" };

  const create = async (account: NewAccount) => {
    setBusy(true);
    setProblem(undefined);
    const result = await signUp(account, token ?? undefined);
    if (!result.ok) {
      setBusy(false);
      // Refused by the sign-up check: the link stopped working since it was opened.
      if (result.failure === "forbidden") {
        setRefused(true);
      } else {
        setProblem("createFailed");
      }
      return;
    }
    const outcome = await finishSignIn(queryClient);
    if (outcome === "ok") {
      await navigate({ to: "/welcome/passkey", replace: true });
      return;
    }
    setBusy(false);
    setProblem("createFailed");
  };

  return (
    <AcceptInvitationScreen
      invitation={state}
      busy={busy}
      problem={problem}
      offline={!online}
      onCreate={(account) => void create(account)}
      onRetry={() => void (token === null ? install.refetch() : invitation.refetch())}
      signIn={{ to: "/sign-in" }}
    />
  );
}
