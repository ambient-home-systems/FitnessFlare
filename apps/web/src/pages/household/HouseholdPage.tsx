import type { MeResponse } from "@fitnessflare/schema";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { adminKeys, useInvitations, useMembers, withdrawInvitation } from "../../api/admin";
import { useOnline } from "../../api/useOnline";
import { SignedInFrame } from "../../shell/SignedInFrame";
import { strings } from "../../strings";
import { AdminOnly } from "./AdminOnly";
import { type Household, HouseholdScreen } from "./HouseholdScreen";

function HouseholdView({ me }: { me: MeResponse }) {
  const viewer = { id: me.member.id, role: me.member.role };
  const queryClient = useQueryClient();
  const online = useOnline();
  const members = useMembers(viewer.id);
  const invitations = useInvitations(viewer.id);
  const [withdrawing, setWithdrawing] = useState<string | null>(null);
  const [problem, setProblem] = useState<"withdrawFailed">();

  const household: Household | "loading" | "failed" =
    members.data && invitations.data
      ? { members: members.data, invitations: invitations.data }
      : members.isError || invitations.isError
        ? "failed"
        : "loading";

  const withdraw = async (id: string) => {
    setWithdrawing(id);
    setProblem(undefined);
    try {
      await withdrawInvitation(id);
      await queryClient.invalidateQueries({ queryKey: adminKeys.invitations(viewer.id) });
    } catch {
      setProblem("withdrawFailed");
    }
    setWithdrawing(null);
  };

  return (
    <HouseholdScreen
      viewer={viewer}
      household={household}
      now={new Date().toISOString()}
      withdrawing={withdrawing}
      problem={problem}
      offline={!online}
      links={{
        invite: { to: "/more/household/invite" },
        member: (id) => ({ to: `/more/household/${id}` }),
      }}
      onWithdraw={(id) => void withdraw(id)}
      onRetry={() => {
        void members.refetch();
        void invitations.refetch();
      }}
    />
  );
}

/** The household (T0.17): the approved screen, connected. For the owner and admins. */
export function HouseholdPage() {
  return (
    <SignedInFrame
      place="more"
      title={strings.household.title}
      back={{ label: strings.more.title, target: { to: "/more" } }}
    >
      {(me) => (
        <AdminOnly me={me}>
          <HouseholdView me={me} />
        </AdminOnly>
      )}
    </SignedInFrame>
  );
}
