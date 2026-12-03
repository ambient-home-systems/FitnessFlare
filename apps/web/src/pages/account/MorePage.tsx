import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { signOut } from "../../api/auth";
import { SignedInFrame } from "../../shell/SignedInFrame";
import { strings } from "../../strings";
import { MoreScreen } from "./MoreScreen";

/** More (T0.12): who is signed in, the way to passkeys and the authenticator app, and signing out. */
export function MorePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [signingOut, setSigningOut] = useState(false);

  const leave = async () => {
    setSigningOut(true);
    await signOut();
    // Nothing of this member's stays on the phone for the next person.
    queryClient.clear();
    await navigate({ to: "/sign-in", replace: true });
  };

  return (
    <SignedInFrame place="more" title={strings.more.title}>
      {(me) => (
        <MoreScreen
          name={me.member.displayName}
          email={me.member.email}
          passkeyCount={me.signIn.passkeys}
          totpOn={me.signIn.totp}
          resetCount={me.passwordResets.length}
          links={{
            passkeys: { to: "/more/passkeys" },
            twoFactor: { to: "/more/authenticator" },
            passwordResets: { to: "/more/password-resets" },
            // The Food and units settings (T1.20), the member's own.
            settings: {
              profile: { to: "/more/profile" },
              units: { to: "/more/units" },
              mealTypes: { to: "/more/meal-types" },
              nutrients: { to: "/more/nutrients" },
              containers: { to: "/more/containers" },
            },
            // The household is for the owner and admins (T0.17).
            ...(me.member.role === "member"
              ? {}
              : {
                  household: { to: "/more/household" },
                  providers: { to: "/more/providers" },
                }),
          }}
          signingOut={signingOut}
          onSignOut={() => void leave()}
        />
      )}
    </SignedInFrame>
  );
}
