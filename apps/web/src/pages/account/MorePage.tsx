import type { TabChoice as TabChoiceValue } from "@fitnessflare/schema";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { signOut } from "../../api/auth";
import { useWeatherOn } from "../../api/weather";
import { sendBeforeSignOut } from "../../api/workoutSender";
import { SignedInFrame } from "../../shell/SignedInFrame";
import { FOODS_LINK, TRAINING_LINK, TRAINING_TAB_READY, useFood, useTab } from "../../shell/tab";
import { strings } from "../../strings";
import { MoreScreen } from "./MoreScreen";

/** More (T0.12): who is signed in, the way to passkeys and the authenticator app, and signing out. */
export function MorePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [signingOut, setSigningOut] = useState(false);
  const [problem, setProblem] = useState<"offline" | "failed" | null>(null);
  // Workouts still only on this phone once sending them was tried (T3.8, feature spec §53.5).
  const [waiting, setWaiting] = useState(0);

  const leave = async (memberId: string, anyway: boolean) => {
    setSigningOut(true);
    setProblem(null);
    if (!anyway) {
      // Sent first; what could not be sent is asked about, and stays on the phone either way.
      const left = await sendBeforeSignOut(memberId, queryClient);
      if (left > 0) {
        setSigningOut(false);
        setWaiting(left);
        return;
      }
    }
    setWaiting(0);
    const ended = await signOut();
    if (ended !== "ended") {
      // The session is still alive: the member stays signed in, and is told so.
      setSigningOut(false);
      setProblem(ended);
      return;
    }
    // Nothing of this member's stays on the phone for the next person, but
    // their waiting workouts: kept under their ID, shown to them alone.
    queryClient.clear();
    await navigate({ to: "/sign-in", replace: true });
  };

  return (
    <SignedInFrame place="more" title={strings.more.title}>
      {(me) => (
        <TabChoice memberId={me.member.id}>
          {(tab, food, weatherOn) => (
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
                      // A member who does not track food has no Foods row (feature spec §39).
                      ...(tab === "training"
                        ? food
                          ? { foods: FOODS_LINK }
                          : {}
                        : { training: TRAINING_LINK }),
                      foodAndTraining: {
                        target: { to: "/more/food-and-training" },
                        tab,
                        food,
                      },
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
                      // Bringing in the exercise catalog (T3.13, feature spec §55.1).
                      exerciseLibrary: { to: "/more/exercise-library" },
                      // The install's map file (T3.24, feature spec §66.2).
                      map: { to: "/more/map" },
                      // The install's weather switch (T3.27, feature spec §75.2).
                      weather: { target: { to: "/more/weather" }, on: weatherOn },
                    }),
                // Every member (§55.2).
                credits: { to: "/more/credits" },
              }}
              signingOut={signingOut}
              signOutProblem={problem ?? undefined}
              signOutWaiting={waiting > 0 ? waiting : undefined}
              onSignOut={() => void leave(me.member.id, false)}
              onSignOutAnyway={() => void leave(me.member.id, true)}
              onStaySignedIn={() => setWaiting(0)}
            />
          )}
        </TabChoice>
      )}
    </SignedInFrame>
  );
}

/**
 * The tab bar's second place, as the member chose (T3.12): the other one is a
 * row under More; whether they track food; and whether the install has
 * weather on, for the Weather row's line (T3.27).
 */
function TabChoice({
  memberId,
  children,
}: {
  memberId: string;
  children: (tab: TabChoiceValue, food: boolean, weatherOn: boolean) => ReactNode;
}) {
  const weather = useWeatherOn(memberId);
  return <>{children(useTab(memberId), useFood(memberId), weather.data?.on === true)}</>;
}
