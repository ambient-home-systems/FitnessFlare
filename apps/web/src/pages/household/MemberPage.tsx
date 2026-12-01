import type { GrantableRole, Member, MemberStatus, MeResponse } from "@fitnessflare/schema";
import { useQueryClient } from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";
import { useState } from "react";
import { adminKeys, makeResetLink, updateMember, useMembers } from "../../api/admin";
import { useMe } from "../../api/queries";
import { useOnline } from "../../api/useOnline";
import { SignedInFrame } from "../../shell/SignedInFrame";
import { strings } from "../../strings";
import { AdminOnly } from "./AdminOnly";
import { type MemberBusy, type MemberProblem, MemberScreen } from "./MemberScreen";

function MemberView({ me, memberId }: { me: MeResponse; memberId: string }) {
  const viewer = { id: me.member.id, role: me.member.role };
  const queryClient = useQueryClient();
  const online = useOnline();
  const members = useMembers(viewer.id);
  const [busy, setBusy] = useState<MemberBusy>(null);
  const [confirmingOff, setConfirmingOff] = useState(false);
  const [resetLink, setResetLink] = useState<{ link: string; expiresAt: string }>();
  const [problem, setProblem] = useState<MemberProblem>();

  const member: Member | "loading" | "failed" | "gone" = members.data
    ? (members.data.find((row) => row.id === memberId) ?? "gone")
    : members.isError
      ? "failed"
      : "loading";

  /** Puts the member as the server now has them into the household list. */
  const keep = (changed: Member) =>
    queryClient.setQueryData<Member[]>(adminKeys.members(viewer.id), (rows) =>
      rows?.map((row) => (row.id === changed.id ? changed : row)),
    );

  const change = async (
    what: "role" | "status",
    body: { role: GrantableRole } | { status: MemberStatus },
  ) => {
    if (typeof member !== "object") return;
    setBusy(what);
    setProblem(undefined);
    try {
      const answer = await updateMember(member.id, { version: member.version, ...body });
      keep(answer.member);
      if (answer.conflict) setProblem("conflict");
      if (answer.member.status === "disabled") setResetLink(undefined);
    } catch {
      setProblem("failed");
    }
    setConfirmingOff(false);
    setBusy(null);
  };

  const reset = async () => {
    if (typeof member !== "object") return;
    setBusy("reset");
    setProblem(undefined);
    try {
      const answer = await makeResetLink(member.id);
      if (answer === "noPassword") setProblem("noPassword");
      else setResetLink(answer);
    } catch {
      setProblem("failed");
    }
    setBusy(null);
  };

  return (
    <MemberScreen
      viewer={viewer}
      member={member}
      resetLink={resetLink}
      busy={busy}
      confirmingOff={confirmingOff}
      problem={problem}
      offline={!online}
      onResetLink={() => void reset()}
      onRole={(role) => void change("role", { role })}
      onTurnOff={() => {
        setProblem(undefined);
        setConfirmingOff(true);
      }}
      onConfirmOff={() => void change("status", { status: "disabled" })}
      onCancelOff={() => setConfirmingOff(false)}
      onTurnOn={() => void change("status", { status: "active" })}
      onRetry={() => void members.refetch()}
    />
  );
}

/** One member's sign-in (T0.17): the approved screen, connected. For the owner and admins. */
export function MemberPage() {
  const { memberId } = useParams({ strict: false }) as { memberId: string };
  const me = useMe();
  // Only the owner and admins list the household; anyone else is sent back to More.
  const members = useMembers(me.data && me.data.member.role !== "member" ? me.data.member.id : "");
  return (
    <SignedInFrame
      place="more"
      // The member's name once the household is listed; until then, where they are.
      title={
        members.data?.find((row) => row.id === memberId)?.displayName ?? strings.household.title
      }
      back={{ label: strings.household.title, target: { to: "/more/household" } }}
    >
      {(me) => (
        <AdminOnly me={me}>
          <MemberView me={me} memberId={memberId} />
        </AdminOnly>
      )}
    </SignedInFrame>
  );
}
