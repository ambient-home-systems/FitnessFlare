import {
  Apple,
  ChartLine,
  ChevronRight,
  ClipboardList,
  CloudSun,
  CupSoda,
  Download,
  Dumbbell,
  Info,
  KeyRound,
  LogOut,
  Map as MapIcon,
  PanelBottom,
  RotateCcwKey,
  Ruler,
  ShieldCheck,
  SlidersHorizontal,
  SquareLibrary,
  Tags,
  Target as TargetIcon,
  Upload,
  UserRound,
  Users,
  UtensilsCrossed,
} from "lucide-react";
import type { ReactNode } from "react";
import { strings } from "../../strings";
import { AppLink, type Target } from "../../ui/AppLink";
import { Button } from "../../ui/Button";
import { Card, Rows, SectionTitle } from "../../ui/Card";
import { Notice } from "../../ui/Notice";
import { ProfileInitial } from "../../ui/ProfileInitial";

const t = strings.more;
const c = strings.checkIn.more;

function LinkRow({
  target,
  icon,
  label,
  value,
}: {
  target: Target;
  icon: ReactNode;
  label: string;
  value?: string;
}) {
  return (
    <li>
      <AppLink
        link={target}
        className="transition-ff flex min-h-touch items-center gap-3 py-2 text-ink no-underline"
      >
        <span className="flex-none text-accent">{icon}</span>
        <span className="min-w-0 flex-1 text-body">{label}</span>
        {value ? <span className="text-body text-ink-secondary">{value}</span> : null}
        <ChevronRight aria-hidden="true" size={20} className="flex-none text-ink-secondary" />
      </AppLink>
    </li>
  );
}

/**
 * More (T0.11), as far as Phase 0 needs it: who is signed in, the way to
 * passkeys and the authenticator app, and signing out. Phase 1 adds settings
 * for units, meal types and nutrients. What it shows is always the signed-in
 * member's own, whichever profile is open. The owner and admins also see the
 * way to the household's members and invitations (T0.16), when `links`
 * names it. Every member sees how many reset links were made for them, and
 * the way to the list (T0.19, connected in T0.20).
 */
export function MoreScreen({
  name,
  email,
  passkeyCount,
  totpOn,
  resetCount = 0,
  links,
  signingOut = false,
  signOutProblem,
  signOutWaiting,
  onSignOut,
  onSignOutAnyway,
  onStaySignedIn,
}: {
  name: string;
  email: string;
  passkeyCount: number;
  totpOn: boolean;
  /** Reset links made for the member in the last 30 days, from `/me`. */
  resetCount?: number;
  links: {
    passkeys: Target;
    twoFactor: Target;
    passwordResets?: Target;
    household?: Target;
    /** The food providers' settings, for the owner and admins (after T1.9). */
    providers?: Target;
    /** "Food and units" (T1.5, feature spec §13), once those screens are connected or drawn. */
    settings?: Record<"profile" | "units" | "mealTypes" | "nutrients" | "containers", Target>;
    /** Goals, once Trends takes its place in the tab bar (Phase 2, feature spec §19). */
    goals?: Target;
    /** Trends as a screen under More: the other placement of decision 6, drawn for the design gate. */
    trends?: Target;
    /** Check-in's settings (feature spec §29). */
    checkIn?: Record<"whatToShow" | "categories", Target> & { moodTags?: Target };
    /** Importing and the export (feature spec §31, §32). The export is drawn only when given. */
    yourData?: { import: Target; export?: Target };
    /** The Training place (Phase 3, feature spec §39), in placement (a). */
    training?: Target;
    /** Foods as a row, in placement (b) of Phase 3's decision 4, where Training takes its tab. */
    foods?: Target;
    /**
     * Food and training (T3.12, feature spec §39): whether the member tracks
     * food, and Training or Foods in the tab bar, as they chose.
     */
    foodAndTraining?: { target: Target; tab: "training" | "foods"; food: boolean };
    /** The catalog's sources, for the owner and admins (feature spec §55.1). */
    exerciseLibrary?: Target;
    /** The install's map file, for the owner and admins (3B, feature spec §66.2). */
    map?: Target;
    /** Credits, for every member (feature spec §55.2). */
    credits?: Target;
    /** Weather, for the owner and admins (feature spec §75.2, T3.22), with the install's setting. */
    weather?: { target: Target; on: boolean };
  };
  signingOut?: boolean;
  /** Signing out did not reach the server: the member is still signed in (T1.23). */
  signOutProblem?: "offline" | "failed";
  /**
   * Workouts still only on this phone after trying to send them (T3.8,
   * feature spec §53.5): Sign out asks first, in its own place.
   */
  signOutWaiting?: number;
  onSignOut: () => void;
  onSignOutAnyway?: () => void;
  onStaySignedIn?: () => void;
}) {
  return (
    <>
      <Card>
        <div className="flex items-center gap-3">
          <ProfileInitial name={name} />
          <div className="min-w-0">
            <p className="text-body font-semibold">{t.signedInAs(name)}</p>
            <p className="text-footnote break-all text-ink-secondary">{email}</p>
          </div>
        </div>
      </Card>
      <SectionTitle>{t.security}</SectionTitle>
      <Card flush>
        <Rows>
          <LinkRow
            target={links.passkeys}
            icon={<KeyRound aria-hidden="true" size={22} />}
            label={t.passkeys}
            value={t.passkeyCount(passkeyCount)}
          />
          <LinkRow
            target={links.twoFactor}
            icon={<ShieldCheck aria-hidden="true" size={22} />}
            label={t.authenticator}
            value={totpOn ? t.on : t.off}
          />
          {links.passwordResets ? (
            <LinkRow
              target={links.passwordResets}
              icon={<RotateCcwKey aria-hidden="true" size={22} />}
              label={t.passwordResets}
              value={t.resetCount(resetCount)}
            />
          ) : null}
        </Rows>
      </Card>
      {links.goals || links.trends ? (
        <>
          <SectionTitle>{links.goals ? c.goals : c.trends}</SectionTitle>
          <Card flush>
            <Rows>
              {links.goals ? (
                <LinkRow
                  target={links.goals}
                  icon={<TargetIcon aria-hidden="true" size={22} />}
                  label={c.goalsRow}
                />
              ) : null}
              {links.trends ? (
                <LinkRow
                  target={links.trends}
                  icon={<ChartLine aria-hidden="true" size={22} />}
                  label={c.trends}
                />
              ) : null}
            </Rows>
          </Card>
        </>
      ) : null}
      {links.training || links.foods || links.foodAndTraining ? (
        <>
          <SectionTitle>
            {links.foods ? strings.training.more.foods : strings.training.more.training}
          </SectionTitle>
          <Card flush>
            <Rows>
              {links.training ? (
                <LinkRow
                  target={links.training}
                  icon={<Dumbbell aria-hidden="true" size={22} />}
                  label={strings.training.more.training}
                />
              ) : null}
              {links.foods ? (
                <LinkRow
                  target={links.foods}
                  icon={<Apple aria-hidden="true" size={22} />}
                  label={strings.training.more.foods}
                />
              ) : null}
              {links.foodAndTraining ? (
                <LinkRow
                  target={links.foodAndTraining.target}
                  icon={<PanelBottom aria-hidden="true" size={22} />}
                  label={strings.settings.foodAndTraining.title}
                  value={
                    strings.settings.foodAndTraining.rowValue[
                      links.foodAndTraining.food ? links.foodAndTraining.tab : "noFood"
                    ]
                  }
                />
              ) : null}
            </Rows>
          </Card>
        </>
      ) : null}
      {links.checkIn ? (
        <>
          <SectionTitle>{strings.checkIn.settings.section}</SectionTitle>
          <Card flush>
            <Rows>
              <LinkRow
                target={links.checkIn.whatToShow}
                icon={<ClipboardList aria-hidden="true" size={22} />}
                label={strings.checkIn.settings.whatToShow}
              />
              <LinkRow
                target={links.checkIn.categories}
                icon={<SlidersHorizontal aria-hidden="true" size={22} />}
                label={strings.checkIn.settings.categories}
              />
              {links.checkIn.moodTags ? (
                <LinkRow
                  target={links.checkIn.moodTags}
                  icon={<Tags aria-hidden="true" size={22} />}
                  label={strings.checkIn.settings.moodTags}
                />
              ) : null}
            </Rows>
          </Card>
        </>
      ) : null}
      {links.settings ? (
        <>
          <SectionTitle>{strings.settings.section}</SectionTitle>
          <Card flush>
            <Rows>
              {(
                [
                  ["profile", <UserRound key="i" aria-hidden="true" size={22} />],
                  ["units", <Ruler key="i" aria-hidden="true" size={22} />],
                  ["mealTypes", <UtensilsCrossed key="i" aria-hidden="true" size={22} />],
                  ["nutrients", <Apple key="i" aria-hidden="true" size={22} />],
                  ["containers", <CupSoda key="i" aria-hidden="true" size={22} />],
                ] as const
              ).map(([key, icon]) => (
                <LinkRow
                  key={key}
                  target={links.settings?.[key] ?? { to: "/" }}
                  icon={icon}
                  label={strings.settings.rows[key]}
                />
              ))}
            </Rows>
          </Card>
        </>
      ) : null}
      {links.yourData ? (
        <>
          <SectionTitle>{c.yourData}</SectionTitle>
          <Card flush>
            <Rows>
              <LinkRow
                target={links.yourData.import}
                icon={<Upload aria-hidden="true" size={22} />}
                label={c.import}
              />
              {links.yourData.export ? (
                <LinkRow
                  target={links.yourData.export}
                  icon={<Download aria-hidden="true" size={22} />}
                  label={c.export}
                />
              ) : null}
            </Rows>
          </Card>
        </>
      ) : null}
      {links.household ? (
        <>
          <SectionTitle>{t.household}</SectionTitle>
          <Card flush>
            <Rows>
              <LinkRow
                target={links.household}
                icon={<Users aria-hidden="true" size={22} />}
                label={strings.household.moreRow}
              />
              {links.providers ? (
                <LinkRow
                  target={links.providers}
                  icon={<Apple aria-hidden="true" size={22} />}
                  label={strings.providerSettings.moreRow}
                />
              ) : null}
              {links.exerciseLibrary ? (
                <LinkRow
                  target={links.exerciseLibrary}
                  icon={<SquareLibrary aria-hidden="true" size={22} />}
                  label={strings.training.more.exerciseLibrary}
                />
              ) : null}
              {links.weather ? (
                <LinkRow
                  target={links.weather.target}
                  icon={<CloudSun aria-hidden="true" size={22} />}
                  label={strings.weather.row}
                  value={links.weather.on ? strings.weather.rowOn : strings.weather.rowOff}
                />
              ) : null}
              {links.map ? (
                <LinkRow
                  target={links.map}
                  icon={<MapIcon aria-hidden="true" size={22} />}
                  label={strings.activities.map.row}
                />
              ) : null}
            </Rows>
          </Card>
        </>
      ) : null}
      {links.credits ? (
        <>
          <SectionTitle>{strings.training.more.about}</SectionTitle>
          <Card flush>
            <Rows>
              <LinkRow
                target={links.credits}
                icon={<Info aria-hidden="true" size={22} />}
                label={strings.training.more.credits}
              />
            </Rows>
          </Card>
        </>
      ) : null}
      {signOutWaiting && signOutWaiting > 0 ? (
        <section aria-labelledby="sign-out-ask" className="flex flex-col gap-3 pt-3">
          <h2 id="sign-out-ask" className="text-body font-bold">
            {t.signOutWaiting.title}
          </h2>
          <p className="text-subhead">{t.signOutWaiting.body(signOutWaiting)}</p>
          <div className="grid grid-cols-2 gap-3">
            <Button variant="secondary" onClick={onStaySignedIn}>
              {t.signOutWaiting.no}
            </Button>
            <Button
              variant="primary"
              busy={signingOut && strings.common.loading}
              onClick={onSignOutAnyway}
            >
              {t.signOutWaiting.yes}
            </Button>
          </div>
        </section>
      ) : (
        <div className="flex flex-col gap-3 pt-3">
          {signOutProblem ? (
            <Notice problem>
              {signOutProblem === "offline" ? t.signOutOffline : t.signOutFailed}
            </Notice>
          ) : null}
          <Button
            variant="secondary"
            full
            icon={<LogOut aria-hidden="true" size={20} />}
            busy={signingOut && strings.common.loading}
            onClick={onSignOut}
          >
            {t.signOut}
          </Button>
        </div>
      )}
    </>
  );
}
