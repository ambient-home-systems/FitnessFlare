import type { MeResponse } from "@fitnessflare/schema";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { signOut } from "../../api/auth";
import { SignedInFrame } from "../../shell/SignedInFrame";
import { FOODS_LINK, TRAINING_LINK, TRAINING_TAB_READY, useTab } from "../../shell/tab";
import { strings } from "../../strings";
import { MoreScreen } from "./MoreScreen";

/** More (T0.12): who is signed in, the way to passkeys and the authenticator app, and signing out. */
export function MorePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [signingOut, setSigningOut] = useState(false);
  const [problem, setProblem] = useState<"offline" | "failed" | null>(null);

  const leave = async () => {
    setSigningOut(true);
    setProblem(null);
    const ended = await signOut();
    if (ended !== "ended") {
      // The session is still alive: the member stays signed in, and is told so.
      setSigningOut(false);
      setProblem(ended);
      return;
    }
    // Nothing of this member's stays on the phone for the next person.
    queryClient.clear();
    await navigate({ to: "/sign-in", replace: true });
  };

  return (
    <SignedInFrame place="more" title={strings.more.title}>
      {(me) => <MoreContent me={me} signingOut={signingOut} problem={problem} onSignOut={leave} />}
    </SignedInFrame>
  );
}

function MoreContent({
  me,
  signingOut,
  problem,
  onSignOut,
}: {
  me: MeResponse;
  signingOut: boolean;
  problem: "offline" | "failed" | null;
  onSignOut: () => Promise<void>;
}) {
  // The tab bar's second place, as the member chose (T3.12): the other one is a row here.
  const tab = useTab(me.member.id);
  return (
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
        // Goals is under More since Trends took its place in the tab bar (T2.20).
        goals: { to: "/goals" },
        // Training or Foods, whichever is not in the tab bar, and the choice (T3.12).
        ...(TRAINING_TAB_READY
          ? {
              ...(tab === "training" ? { foods: FOODS_LINK } : { training: TRAINING_LINK }),
              // Track food is drawn on the mock screens only until the owner has seen them.
              foodAndTraining: { target: { to: "/more/food-and-training" }, tab, food: true },
            }
          : {}),
        // The Food and units settings (T1.20), the member's own.
        settings: {
          profile: { to: "/more/profile" },
          units: { to: "/more/units" },
          mealTypes: { to: "/more/meal-types" },
          nutrients: { to: "/more/nutrients" },
          containers: { to: "/more/containers" },
        },
        // Check-in's settings (T2.18, T2.19).
        checkIn: {
          whatToShow: { to: "/more/check-in" },
          categories: { to: "/more/check-in/categories" },
          moodTags: { to: "/more/check-in/mood-tags" },
        },
        // Your data (T2.21): importing, and the export (T2.17).
        yourData: { import: { to: "/more/import" }, export: { to: "/more/export" } },
        // The household is for the owner and admins (T0.17).
        ...(me.member.role === "member"
          ? {}
          : {
              household: { to: "/more/household" },
              providers: { to: "/more/providers" },
            }),
      }}
      signingOut={signingOut}
      signOutProblem={problem ?? undefined}
      onSignOut={() => void onSignOut()}
    />
  );
}
