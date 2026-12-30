import type { MeResponse } from "@fitnessflare/schema";
import { useQueryClient } from "@tanstack/react-query";
import { Navigate, useNavigate, useRouter } from "@tanstack/react-router";
import { type ReactNode, useEffect } from "react";
import { ApiError, SignedOutError } from "../api/client";
import { forgetOtherMembers, useMe } from "../api/queries";
import { useSignedOut } from "../api/session";
import { useOnline } from "../api/useOnline";
import { useWorkoutSender } from "../api/workoutSender";
import { isOpen, useWaitingWorkouts } from "../api/workoutStore";
import { useAlertKeeper } from "../pages/training/alertKeeper";
import { trainingLinks } from "../pages/training/links";
import { useRunningTimerFor, useRunningTimerKind } from "../pages/training/timerKeep";
import { minutesGone } from "../pages/training/workout/format";
import { strings } from "../strings";
import type { Target } from "../ui/AppLink";
import { ScreenProblem } from "../ui/ScreenProblem";
import { AppShell } from "./AppShell";
import type { Place, TabPlace } from "./nav";
import { unseenReset, useResetSeen } from "./resetSeen";
import { ShellLoading } from "./ShellLoading";
import { TRAINING_LINK, useFood, useTab } from "./tab";

/** Where each place along the bottom leads in the app. The mock harness has its own. */
export const PLACE_LINKS: Record<Place, Target> = {
  today: { to: "/today" },
  foods: { to: "/foods" },
  log: { to: "/log" },
  goals: { to: "/goals" },
  more: { to: "/more" },
};

/**
 * Trends, in Goals' place along the bottom since T2.20 (decision 6, feature
 * spec §19). Goals is under More and one tap from Today's energy card.
 */
export const TRENDS_LINK: Target = { to: "/trends" };

/** Signs out a sign-in that has no member behind it, then shows the sign-in screen saying why. */
function Refused() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  useEffect(() => {
    // The sign-in library's client loads only when it is needed.
    void import("../api/auth")
      .then(({ signOut }) => signOut())
      .then(() => {
        queryClient.clear();
        void navigate({ to: "/sign-in", search: { problem: "not-allowed" }, replace: true });
      });
  }, [navigate, queryClient]);
  return null;
}

/** When this page was opened: an answer older than this was read back from the phone (T1.21). */
const OPENED_AT = Date.now();

/**
 * Clears what was read back from the phone for a session that has since
 * ended, then shows the sign-in screen, so the last person's saved data is
 * never drawn for whoever holds the phone now.
 */
function EndedSession() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  useEffect(() => {
    queryClient.clear();
    void navigate({ to: "/sign-in", replace: true });
  }, [navigate, queryClient]);
  return null;
}

/**
 * A signed-in page: the shell around it, fed from `/me` (T0.12). The page is
 * drawn once `/me` has answered and is handed it. Until then the shell shows
 * its loading state; if `/me` fails, a problem with "Try again". Someone not
 * signed in is sent to the sign-in screen. A request that later finds the
 * session ended keeps what is on screen and shows the band that offers to
 * sign in again. While a reset link made for the member is one they have
 * not said "Got it" to on this phone, every screen carries the band that
 * names it (T0.20). With no connection, the copy saved on the phone is
 * drawn (T1.21); if that copy's session turns out to have ended, it is
 * cleared and the sign-in screen shown.
 */
export function SignedInFrame({
  place,
  title,
  titleNoFood,
  back,
  headerExtra,
  children,
}: {
  place: TabPlace;
  title: string;
  /** The title for a member who does not track food, where it differs (Log). */
  titleNoFood?: string;
  back?: { label: string; target: Target };
  /** Beside the large title, such as Today's date stepper. */
  headerExtra?: ReactNode;
  children: (me: MeResponse) => ReactNode;
}) {
  const me = useMe();
  const queryClient = useQueryClient();
  const memberId = me.data?.member.id;
  // Another member signed in from another tab: their predecessor's answers go.
  useEffect(() => {
    if (memberId) forgetOtherMembers(queryClient, memberId);
  }, [memberId, queryClient]);
  // The member's waiting workouts go to the server while any signed-in page is open (T3.8).
  useWorkoutSender(memberId);
  // A locked phone's alerts follow its rests and timers while any signed-in page is open (T3.34).
  useAlertKeeper(memberId);
  // Training or Foods in the tab bar, as the member chose (T3.12, feature spec §39).
  const tab = useTab(memberId);
  // A member who does not track food sees no food in the frame either.
  const food = useFood(memberId);
  const signedOut = useSignedOut();
  const online = useOnline();
  const seenId = useResetSeen(me.data?.member.id ?? "");
  // A workout open, or a timer kept, on this phone: a band on every screen but its own (§39, §51).
  // Read, not followed: the page around the frame changes with the address anyway.
  const path = useRouter().state.location.pathname;
  const open = useWaitingWorkouts(memberId).find(isOpen);
  const timerKind = useRunningTimerKind(memberId);
  const workoutBand =
    open && !path.startsWith(`/training/workout/${open.id}`)
      ? {
          minutes: strings.training.minutes(
            minutesGone(open.workout.startedAt, new Date().toISOString()),
          ),
          resume: { to: `/training/workout/${encodeURIComponent(open.id)}` },
        }
      : undefined;
  // A program session's timer opens on the session's own screen (§70.2).
  const timerFor = useRunningTimerFor(memberId);
  const timerHome = timerFor
    ? trainingLinks.session(timerFor.program, timerFor.session)
    : trainingLinks.timers;
  const timerBand =
    timerKind && timerKind !== "rest" && path !== timerHome.to
      ? { kind: strings.timers.kinds[timerKind], open: timerHome }
      : undefined;
  const reset = me.data ? unseenReset(me.data.passwordResets, seenId) : undefined;

  if (!me.data && me.error instanceof SignedOutError) {
    return <Navigate to="/sign-in" replace />;
  }
  if (me.data && me.error instanceof SignedOutError && me.dataUpdatedAt < OPENED_AT) {
    return <EndedSession />;
  }
  // A sign-in the library knows with no member behind it, or one turned off.
  if (!me.data && me.error instanceof ApiError && me.error.status === 403) {
    return <Refused />;
  }

  return (
    <AppShell
      place={place}
      title={food ? title : (titleNoFood ?? title)}
      back={back}
      headerExtra={headerExtra}
      me={me.data ? { name: me.data.member.displayName } : me.isError ? "failed" : "loading"}
      links={PLACE_LINKS}
      trends={TRENDS_LINK}
      training={tab === "training" ? TRAINING_LINK : undefined}
      food={food}
      signInAgain={me.data && signedOut ? "/sign-in" : undefined}
      offline={!online}
      workout={workoutBand}
      timer={timerBand}
      resetNotice={
        reset && me.data
          ? {
              madeBy: reset.madeBy,
              madeAt: reset.madeAt,
              timeZone: me.data.member.timeZone,
              link: { to: "/more/password-resets" },
            }
          : undefined
      }
    >
      {me.data ? (
        children(me.data)
      ) : me.isError ? (
        <ScreenProblem
          title={strings.shell.loadFailed.title}
          body={strings.shell.loadFailed.body}
          onRetry={() => void me.refetch()}
        />
      ) : (
        <ShellLoading />
      )}
    </AppShell>
  );
}
