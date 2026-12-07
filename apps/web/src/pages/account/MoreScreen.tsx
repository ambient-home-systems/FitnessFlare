import {
  Apple,
  ChevronRight,
  CupSoda,
  KeyRound,
  LogOut,
  RotateCcwKey,
  Ruler,
  ShieldCheck,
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
  onSignOut,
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
  };
  signingOut?: boolean;
  /** Signing out did not reach the server: the member is still signed in (T1.23). */
  signOutProblem?: "offline" | "failed";
  onSignOut: () => void;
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
            </Rows>
          </Card>
        </>
      ) : null}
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
    </>
  );
}
