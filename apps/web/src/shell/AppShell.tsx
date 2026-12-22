import { ChevronLeft, Dumbbell, LogIn, ShieldAlert, Timer, WifiOff } from "lucide-react";
import type { ReactNode } from "react";
import { strings } from "../strings";
import { AppLink, type Target } from "../ui/AppLink";
import { Notice } from "../ui/Notice";
import { ProfileInitial } from "../ui/ProfileInitial";
import { Skeleton } from "../ui/Skeleton";
import type { Place, TabPlace } from "./nav";
import { TabBar } from "./TabBar";

const t = strings.shell;

/**
 * Who is signed in, as the shell needs it: their name, from `/me`. Still on
 * its way, or failed. Each member sees only their own data (the owner's
 * decision of 1 Dec 2026), so there is no other profile to show.
 */
export type ShellMember = { name: string } | "loading" | "failed";

/**
 * The newest reset link made for the member that they have not acknowledged
 * on this phone (T0.19): who made it, when, and where "Review" leads.
 */
export type ResetNotice = {
  madeBy: string | null;
  madeAt: string;
  /** The member's time zone, for the day the band names. */
  timeZone: string;
  link: Target;
};

/** The column every screen sits in: 640 px at most, centred, so a tablet shows a phone's layout. */
export const COLUMN = "mx-auto w-full max-w-[640px]";

/** The signed-in member's initial, at the top right: it leads to their account, under More. */
function AccountLink({ name, link }: { name: string; link: Target }) {
  return (
    <AppLink
      link={link}
      aria-label={t.account(name)}
      className="grid min-h-touch min-w-touch place-items-center rounded-pill"
    >
      <ProfileInitial name={name} />
    </AppLink>
  );
}

/**
 * The frame every signed-in screen sits in (T0.11): the bands that say
 * something about the app's state, the large title with the member's initial,
 * the page, and the tab bar fixed along the bottom.
 *
 * It is given everything as props and fetches nothing, so the mock harness
 * draws the real frame from fixtures. Its page (T0.12) hands it `/me`.
 */
export function AppShell({
  place,
  title,
  back,
  headerExtra,
  me,
  links,
  signInAgain,
  offline = false,
  offlineMessage,
  resetNotice,
  workout,
  timer,
  trends,
  training,
  food = true,
  children,
}: {
  place: TabPlace;
  /** The screen's large title. */
  title: string;
  /** For a screen inside a place, such as Passkeys inside More: where back leads. */
  back?: { label: string; target: Target };
  /** Sits before the member's initial, such as Today's date stepper. */
  headerExtra?: ReactNode;
  me: ShellMember;
  /** Where each place along the bottom leads; the initial leads to More. */
  links: Record<Place, Target>;
  /** Set once a request has found the session ended: where signing in again starts. */
  signInAgain?: string;
  offline?: boolean;
  /** What the offline band says, where a place says it its own way (training, feature spec §53.1). */
  offlineMessage?: string;
  /** A reset link made for the member: the band stays until they acknowledge it on this phone. */
  resetNotice?: ResetNotice;
  /**
   * A workout open on this phone (feature spec §39): a band on every screen
   * but the workout itself, with the time gone and Resume. Drawn from the
   * phone's own store, so it shows with no connection too.
   */
  workout?: { minutes: string; resume: Target };
  /**
   * A timer kept on this phone (feature spec §51): a band on every screen
   * but the timer's own, naming it, with Open. Kept on the phone alone.
   */
  timer?: { kind: string; open: Target };
  /** Draws Phase 2's tab bar, with Trends in Goals' place leading here (decision 6; the app since T2.20). */
  trends?: Target;
  /** Training in Foods' place, leading here: the member's tab choice since T3.12 (feature spec §39). */
  training?: Target;
  /** False for a member who does not track food: the Log button is then "Log" (feature spec §39). */
  food?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="min-h-dvh pt-[env(safe-area-inset-top)]">
      <a
        href="#page"
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-30 focus:inline-flex focus:min-h-touch focus:items-center focus:rounded-sm focus:bg-surface focus:px-4 focus:font-semibold"
      >
        {t.skipToPage}
      </a>

      {signInAgain ? (
        <Notice
          band
          icon={<LogIn aria-hidden="true" size={20} />}
          action={
            // A plain link, not the router's: signing in is its own page.
            <a
              href={signInAgain}
              className="inline-flex min-h-touch flex-none items-center font-semibold text-on-notice underline underline-offset-2"
            >
              {t.signInAgain}
            </a>
          }
        >
          {t.signedOut}
        </Notice>
      ) : null}
      {offline ? (
        <Notice band icon={<WifiOff aria-hidden="true" size={20} />}>
          {offlineMessage ?? t.offline}
        </Notice>
      ) : null}
      {resetNotice ? (
        <Notice
          band
          icon={<ShieldAlert aria-hidden="true" size={20} />}
          action={
            <AppLink
              link={resetNotice.link}
              className="inline-flex min-h-touch flex-none items-center font-semibold text-on-notice underline underline-offset-2"
            >
              {strings.passwordResets.review}
            </AppLink>
          }
        >
          {strings.passwordResets.band(
            resetNotice.madeBy,
            strings.formatDayIn(resetNotice.madeAt, resetNotice.timeZone),
          )}
        </Notice>
      ) : null}

      {workout ? (
        <Notice
          band
          icon={<Dumbbell aria-hidden="true" size={20} />}
          action={
            <AppLink
              link={workout.resume}
              className="inline-flex min-h-touch flex-none items-center font-semibold text-on-notice underline underline-offset-2"
            >
              {strings.training.band.resume}
            </AppLink>
          }
        >
          {strings.training.band.inProgress(workout.minutes)}
        </Notice>
      ) : null}

      {timer ? (
        <Notice
          band
          icon={<Timer aria-hidden="true" size={20} />}
          action={
            <AppLink
              link={timer.open}
              className="inline-flex min-h-touch flex-none items-center font-semibold text-on-notice underline underline-offset-2"
            >
              {strings.timers.bandOpen}
            </AppLink>
          }
        >
          {strings.timers.band(timer.kind)}
        </Notice>
      ) : null}

      <header className={`${COLUMN} px-4 pt-3 pb-2`}>
        {back ? (
          <AppLink
            link={back.target}
            aria-label={t.back(back.label)}
            className="-ml-3 inline-flex min-h-touch items-center pr-2 text-body text-accent no-underline"
          >
            <ChevronLeft aria-hidden="true" size={28} />
            <span aria-hidden="true">{back.label}</span>
          </AppLink>
        ) : null}
        {/*
          A long title beside something wide, such as a weekday beside Today's date, sends what sits
          beside it to the next line. Beside the initial alone, a long title wraps within its own
          room and the initial stays at its side (T2.22).
        */}
        <div className={`flex ${headerExtra ? "flex-wrap" : ""} items-end justify-between gap-x-2`}>
          <h1 className="min-w-0 text-large font-extrabold tracking-[-0.02em] break-words">
            {title}
          </h1>
          <div className="-mr-1 ml-auto flex flex-none items-center">
            {headerExtra}
            {typeof me === "object" ? (
              <AccountLink name={me.name} link={links.more} />
            ) : me === "loading" ? (
              <span className="grid min-h-touch min-w-touch place-items-center">
                <Skeleton className="size-[34px] rounded-pill" />
                <span className="sr-only">{t.profileLoading}</span>
              </span>
            ) : null}
          </div>
        </div>
      </header>

      <main
        id="page"
        tabIndex={-1}
        className={`${COLUMN} flex flex-col gap-3 px-3 pt-3 pb-[calc(var(--ff-tab-bar-height)+24px)] outline-none`}
      >
        {children}
      </main>

      <TabBar place={place} links={links} trends={trends} training={training} food={food} />
    </div>
  );
}
