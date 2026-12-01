import type { MeResponse } from "@fitnessflare/schema";
import { markResetSeen, unseenReset, useResetSeen } from "../../shell/resetSeen";
import { SignedInFrame } from "../../shell/SignedInFrame";
import { strings } from "../../strings";
import { PasswordResetsScreen } from "./PasswordResetsScreen";

function PasswordResets({ me }: { me: MeResponse }) {
  const memberId = me.member.id;
  const seenId = useResetSeen(memberId);
  const newest = me.passwordResets[0];
  return (
    <PasswordResetsScreen
      resets={me.passwordResets}
      timeZone={me.member.timeZone}
      acknowledged={unseenReset(me.passwordResets, seenId) === undefined}
      onSeen={() => {
        if (newest) markResetSeen(memberId, newest.id);
      }}
    />
  );
}

/**
 * Password resets, under More (T0.20): every reset link made for the member
 * in the last 30 days, from `/me`, and "Got it", which hides the band on this
 * phone only.
 */
export function PasswordResetsPage() {
  return (
    <SignedInFrame
      place="more"
      title={strings.passwordResets.title}
      back={{ label: strings.more.title, target: { to: "/more" } }}
    >
      {(me) => <PasswordResets me={me} />}
    </SignedInFrame>
  );
}
