import type { Invitation, Member, MemberRole } from "@fitnessflare/schema";
import { ChevronRight, UserPlus } from "lucide-react";
import { strings } from "../../strings";
import { AppLink, type Target } from "../../ui/AppLink";
import { BUTTON_BASE, BUTTON_VARIANTS, Button } from "../../ui/Button";
import { Card, Rows, SectionTitle } from "../../ui/Card";
import { Notice } from "../../ui/Notice";
import { ScreenProblem } from "../../ui/ScreenProblem";
import { Skeleton } from "../../ui/Skeleton";

const t = strings.household;

export type Household = { members: Member[]; invitations: Invitation[] };

function MemberRow({ member, you, link }: { member: Member; you: boolean; link: Target }) {
  const role = t.roles[member.role];
  return (
    <li>
      <AppLink
        link={link}
        className="transition-ff flex min-h-touch items-center gap-3 py-2 text-ink no-underline"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-body">
            {member.displayName}
            {you ? (
              <>
                {" "}
                <span className="ml-1 text-footnote text-ink-secondary">{t.you}</span>
              </>
            ) : null}
          </span>
          <span className="block text-footnote break-all text-ink-secondary">{member.email}</span>
          {member.status === "disabled" ? (
            <span className="block text-footnote font-semibold text-warn">{t.turnedOff}</span>
          ) : null}
        </span>
        <span className="flex-none text-body text-ink-secondary">{role}</span>
        <ChevronRight aria-hidden="true" size={20} className="flex-none text-ink-secondary" />
      </AppLink>
    </li>
  );
}

function InvitationRow({
  invitation,
  expired,
  withdrawing,
  disabled,
  onWithdraw,
}: {
  invitation: Invitation;
  expired: boolean;
  withdrawing: boolean;
  disabled: boolean;
  onWithdraw: () => void;
}) {
  const day = strings.formatDay(invitation.expiresAt);
  return (
    <li className="flex min-h-touch items-center gap-3 py-2">
      <span className="min-w-0 flex-1">
        <span className="block text-body break-all">{invitation.email}</span>
        <span className="block text-footnote text-ink-secondary">
          {t.roles[invitation.role]} · {expired ? t.expired(day) : t.worksUntil(day)}
        </span>
      </span>
      <Button
        variant="plain"
        aria-label={withdrawing ? undefined : t.withdrawFor(invitation.email)}
        disabled={disabled}
        busy={withdrawing && t.withdrawBusy}
        onClick={onWithdraw}
      >
        {t.withdraw}
      </Button>
    </li>
  );
}

/**
 * The household (T0.16), for the owner and admins, under More: who can sign
 * in, the invitations waiting, and the way to invite someone. A member's row
 * leads to their sign-in. Managing the household shows nobody's data, and the
 * screen says so. Drawn for the owner's review; not yet connected.
 */
export function HouseholdScreen({
  viewer,
  household,
  now,
  withdrawing = null,
  problem,
  offline = false,
  links,
  onWithdraw,
  onRetry,
}: {
  viewer: { id: string; role: MemberRole };
  household: Household | "loading" | "failed";
  /** The time, to tell an expired invitation from a waiting one. */
  now: string;
  /** The invitation being withdrawn. */
  withdrawing?: string | null;
  problem?: "withdrawFailed";
  offline?: boolean;
  links: { invite: Target; member: (id: string) => Target };
  onWithdraw: (id: string) => void;
  onRetry: () => void;
}) {
  if (household === "failed") {
    return <ScreenProblem title={t.title} body={t.problems.loadFailed} onRetry={onRetry} />;
  }
  return (
    <>
      {problem && !offline ? <Notice problem>{t.problems[problem]}</Notice> : null}
      <p className="px-1 text-subhead text-ink-secondary">{t.intro}</p>
      {offline ? (
        <Button full disabled icon={<UserPlus aria-hidden="true" size={20} />}>
          {t.invite}
        </Button>
      ) : (
        <AppLink
          link={links.invite}
          className={`${BUTTON_BASE} ${BUTTON_VARIANTS.primary} w-full no-underline`}
        >
          <UserPlus aria-hidden="true" size={20} />
          <span>{t.invite}</span>
        </AppLink>
      )}

      <SectionTitle>{t.membersTitle}</SectionTitle>
      {household === "loading" ? (
        <Card>
          <div role="status" className="flex flex-col gap-3">
            <span className="sr-only">{strings.common.loading}</span>
            <Skeleton className="h-[20px] w-1/2" />
            <Skeleton className="h-[16px] w-2/3" />
            <Skeleton className="h-[20px] w-1/2" />
          </div>
        </Card>
      ) : (
        <Card flush>
          <Rows label={t.membersTitle}>
            {household.members.map((member) => (
              <MemberRow
                key={member.id}
                member={member}
                you={member.id === viewer.id}
                link={links.member(member.id)}
              />
            ))}
          </Rows>
        </Card>
      )}

      {household === "loading" ? null : (
        <>
          <SectionTitle>{t.invitationsTitle}</SectionTitle>
          {household.invitations.length === 0 ? (
            <Card>
              <p className="text-body">{t.noInvitations}</p>
            </Card>
          ) : (
            <Card flush>
              <Rows label={t.invitationsTitle}>
                {household.invitations.map((invitation) => (
                  <InvitationRow
                    key={invitation.id}
                    invitation={invitation}
                    expired={invitation.expiresAt <= now}
                    withdrawing={withdrawing === invitation.id}
                    disabled={offline || withdrawing !== null}
                    onWithdraw={() => onWithdraw(invitation.id)}
                  />
                ))}
              </Rows>
            </Card>
          )}
        </>
      )}
    </>
  );
}
