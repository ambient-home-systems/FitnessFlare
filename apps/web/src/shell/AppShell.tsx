import type { ProfileSummary } from "@fitnessflare/schema";
import { ChevronLeft, LogIn, WifiOff } from "lucide-react";
import { type ReactNode, useState } from "react";
import { strings } from "../strings";
import { AppLink, type Target } from "../ui/AppLink";
import { Notice } from "../ui/Notice";
import { ProfileInitial } from "../ui/ProfileInitial";
import { Skeleton } from "../ui/Skeleton";
import type { Place } from "./nav";
import { ProfileSwitcher } from "./ProfileSwitcher";
import { type ProfileAccess, profileAccess } from "./profileAccess";
import { TabBar } from "./TabBar";

const t = strings.shell;

/**
 * Who is signed in and whose profile is open, as the shell needs it: the
 * profiles `/me` lists and the one on screen. Still on its way, or failed.
 */
export type ShellProfiles =
  | { profiles: ProfileSummary[]; currentId: string }
  | "loading"
  | "failed";

/** The column every screen sits in: 640 px at most, centred, so a tablet shows a phone's layout. */
export const COLUMN = "mx-auto w-full max-w-[640px]";

function ProfileButton({ profile, onClick }: { profile: ProfileSummary; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={t.switchProfile(profile.displayName)}
      aria-haspopup="dialog"
      className="grid min-h-touch min-w-touch place-items-center rounded-pill"
    >
      <ProfileInitial name={profile.displayName} />
    </button>
  );
}

/** The band under the header when someone else's profile is open. */
function ViewingBand({
  profile,
  access,
  onBack,
}: {
  profile: ProfileSummary;
  access: Exclude<ProfileAccess, "own">;
  onBack: () => void;
}) {
  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-x-3 bg-accent-tint px-4 text-subhead text-ink"
    >
      <p className="min-w-0 flex-1 basis-56 py-2 font-semibold">
        {access === "read-only"
          ? t.viewing.readOnly(profile.displayName)
          : t.viewing.canLog(profile.displayName)}
      </p>
      <button
        type="button"
        onClick={onBack}
        className="min-h-touch flex-none font-semibold text-ink underline underline-offset-2"
      >
        {t.viewing.backToMine}
      </button>
    </div>
  );
}

/**
 * The frame every signed-in screen sits in (T0.11): the bands that say
 * something about the app's state, the large title with the profile initial,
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
  onSwitchProfile,
  links,
  signInAgain,
  offline = false,
  initialSwitcherOpen = false,
  children,
}: {
  place: Place;
  /** The screen's large title. */
  title: string;
  /** For a screen inside a place, such as Passkeys inside More: where back leads. */
  back?: { label: string; target: Target };
  /** Sits before the profile initial, such as Today's date stepper. */
  headerExtra?: ReactNode;
  me: ShellProfiles;
  onSwitchProfile: (profileId: string) => void;
  /** Where each place along the bottom leads. */
  links: Record<Place, Target>;
  /** Set once a request has found the session ended: where signing in again starts. */
  signInAgain?: string;
  offline?: boolean;
  /** Opens the profile switcher from the start. For the mock harness. */
  initialSwitcherOpen?: boolean;
  children: ReactNode;
}) {
  const [switcherOpen, setSwitcherOpen] = useState(initialSwitcherOpen);
  const ready = typeof me === "object" ? me : null;
  const current = ready?.profiles.find((profile) => profile.id === ready.currentId);
  const own = ready?.profiles.find((profile) => profile.own);
  const access = current ? profileAccess(current) : "own";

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
          {t.offline}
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
        <div className="flex items-end justify-between gap-2">
          <h1 className="min-w-0 text-large font-extrabold tracking-[-0.02em] break-words">
            {title}
          </h1>
          <div className="-mr-1 flex flex-none items-center">
            {headerExtra}
            {current ? (
              <ProfileButton profile={current} onClick={() => setSwitcherOpen(true)} />
            ) : me === "loading" ? (
              <span className="grid min-h-touch min-w-touch place-items-center">
                <Skeleton className="size-[34px] rounded-pill" />
                <span className="sr-only">{t.profileLoading}</span>
              </span>
            ) : null}
          </div>
        </div>
      </header>

      {current && own && access !== "own" ? (
        <ViewingBand profile={current} access={access} onBack={() => onSwitchProfile(own.id)} />
      ) : null}

      <main
        id="page"
        tabIndex={-1}
        className={`${COLUMN} flex flex-col gap-3 px-3 pt-3 pb-[calc(var(--ff-tab-bar-height)+24px)] outline-none`}
      >
        {children}
      </main>

      <TabBar place={place} links={links} logDisabled={access === "read-only"} />

      {ready ? (
        <ProfileSwitcher
          open={switcherOpen}
          onClose={() => setSwitcherOpen(false)}
          profiles={ready.profiles}
          currentId={ready.currentId}
          onChoose={onSwitchProfile}
        />
      ) : null}
    </div>
  );
}
