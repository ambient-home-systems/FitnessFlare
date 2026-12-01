import type { MeResponse } from "@fitnessflare/schema";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { adminKeys, createInvitation } from "../../api/admin";
import { useOnline } from "../../api/useOnline";
import { SignedInFrame } from "../../shell/SignedInFrame";
import { strings } from "../../strings";
import { AdminOnly } from "./AdminOnly";
import {
  type InviteProblem,
  InviteScreen,
  type MadeInvitation,
  type NewInvitation,
} from "./InviteScreen";

function Invite({ me }: { me: MeResponse }) {
  const queryClient = useQueryClient();
  const online = useOnline();
  const [made, setMade] = useState<MadeInvitation>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<InviteProblem>();
  // A new form, with empty boxes, for each invitation.
  const [form, setForm] = useState(0);

  const create = async (invitation: NewInvitation) => {
    setBusy(true);
    setProblem(undefined);
    try {
      const answer = await createInvitation(invitation);
      if (answer === "alreadyMember") {
        setProblem("alreadyMember");
      } else {
        setMade({
          email: answer.invitation.email,
          link: answer.link,
          expiresAt: answer.invitation.expiresAt,
        });
        void queryClient.invalidateQueries({ queryKey: adminKeys.invitations(me.member.id) });
      }
    } catch {
      setProblem("failed");
    }
    setBusy(false);
  };

  return (
    <InviteScreen
      key={form}
      viewerRole={me.member.role}
      made={made}
      busy={busy}
      problem={problem}
      offline={!online}
      onCreate={(invitation) => void create(invitation)}
      onAnother={() => {
        setMade(undefined);
        setForm((n) => n + 1);
      }}
      done={{ to: "/more/household" }}
    />
  );
}

/** Inviting someone (T0.17): the approved screen, connected. For the owner and admins. */
export function InvitePage() {
  return (
    <SignedInFrame
      place="more"
      title={strings.invite.title}
      back={{ label: strings.household.title, target: { to: "/more/household" } }}
    >
      {(me) => (
        <AdminOnly me={me}>
          <Invite me={me} />
        </AdminOnly>
      )}
    </SignedInFrame>
  );
}
