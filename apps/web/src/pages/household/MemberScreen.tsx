import type { GrantableRole, Member, MemberRole } from "@fitnessflare/schema";
import { CircleCheck, KeyRound, UserCog } from "lucide-react";
import { strings } from "../../strings";
import { Button } from "../../ui/Button";
import { Card, SectionTitle } from "../../ui/Card";
import { Notice } from "../../ui/Notice";
import { ProfileInitial } from "../../ui/ProfileInitial";
import { ScreenProblem } from "../../ui/ScreenProblem";
import { ShareLink } from "../../ui/ShareLink";
import { Skeleton } from "../../ui/Skeleton";
import { whyNot } from "./roles";

const t = strings.member;

export type MemberBusy = "reset" | "role" | "status" | null;
export type MemberProblem = "conflict" | "noPassword" | "failed";

/**
 * One member's sign-in (T0.16), for the owner and admins: a reset link for a
 * forgotten password, their role (the owner only), and turning their sign-in
 * off, which asks first. Their data is never shown here. What the viewer may
 * not do is not offered, and the screen says why. Drawn for the owner's
 * review; not yet connected.
 */
export function MemberScreen({
  viewer,
  member,
  resetLink,
  busy = null,
  confirmingOff = false,
  problem,
  offline = false,
  onResetLink,
  onRole,
  onTurnOff,
  onConfirmOff,
  onCancelOff,
  onTurnOn,
  onRetry,
}: {
  viewer: { id: string; role: MemberRole };
  member: Member | "loading" | "failed" | "gone";
  /** A reset link just made for them. */
  resetLink?: { link: string; expiresAt: string };
  busy?: MemberBusy;
  /** "Turn off sign-in" was pressed: the screen asks first. */
  confirmingOff?: boolean;
  problem?: MemberProblem;
  offline?: boolean;
  onResetLink: () => void;
  onRole: (role: GrantableRole) => void;
  onTurnOff: () => void;
  onConfirmOff: () => void;
  onCancelOff: () => void;
  onTurnOn: () => void;
  onRetry: () => void;
}) {
  if (member === "failed") {
    return (
      <ScreenProblem
        title={strings.household.title}
        body={strings.household.problems.loadFailed}
        onRetry={onRetry}
      />
    );
  }
  if (member === "gone") {
    return <ScreenProblem title={strings.household.title} body={t.problems.notFound} />;
  }
  if (member === "loading") {
    return (
      <Card>
        <div role="status" className="flex flex-col gap-3">
          <span className="sr-only">{strings.common.loading}</span>
          <Skeleton className="h-[20px] w-1/2" />
          <Skeleton className="h-[16px] w-2/3" />
        </div>
      </Card>
    );
  }

  const reason = whyNot(viewer, member);
  const waiting = busy !== null || offline;
  const off = member.status === "disabled";

  return (
    <>
      {offline ? <Notice>{t.problems.offline}</Notice> : null}
      {problem && !offline ? <Notice problem>{t.problems[problem]}</Notice> : null}
      <Card>
        <div className="flex items-center gap-3">
          <ProfileInitial name={member.displayName} />
          <div className="min-w-0">
            <p className="text-body font-semibold">
              {member.displayName} · {strings.household.roles[member.role]}
            </p>
            <p className="text-footnote break-all text-ink-secondary">{member.email}</p>
            <p className="text-footnote text-ink-secondary">
              {t.joined(strings.formatDay(member.createdAt))}
            </p>
          </div>
        </div>
      </Card>

      {off ? (
        <Card>
          <p className="text-subhead font-semibold text-warn">{t.off(member.displayName)}</p>
        </Card>
      ) : null}

      {reason !== null ? (
        <Card>
          <p className="text-subhead text-ink-secondary">{t.cannotManage[reason]}</p>
        </Card>
      ) : confirmingOff ? (
        <Card>
          <h2 className="text-title3 font-bold">{t.confirmOff.title(member.displayName)}</h2>
          <p className="mt-1 text-subhead text-ink-secondary">{t.confirmOff.body}</p>
          <div className="mt-5 flex flex-col gap-2">
            <Button
              variant="danger"
              full
              disabled={offline}
              busy={busy === "status" && t.turnOffBusy}
              onClick={onConfirmOff}
            >
              {t.confirmOff.confirm}
            </Button>
            <Button variant="plain" full disabled={busy !== null} onClick={onCancelOff}>
              {t.confirmOff.cancel}
            </Button>
          </div>
        </Card>
      ) : (
        <>
          <SectionTitle>{t.signInTitle}</SectionTitle>
          {resetLink ? (
            <Card>
              <div role="status" className="flex items-start gap-3">
                <CircleCheck aria-hidden="true" size={28} className="flex-none text-accent" />
                <div className="min-w-0">
                  <h2 className="text-title3 font-bold">{t.reset.title}</h2>
                  <p className="mt-1 text-subhead break-words text-ink-secondary">
                    {t.reset.body(member.displayName, strings.formatDay(resetLink.expiresAt))}
                  </p>
                </div>
              </div>
              <div className="mt-4">
                <ShareLink link={resetLink.link} label={t.reset.linkLabel} />
              </div>
            </Card>
          ) : off ? null : (
            <Card>
              <p className="text-subhead text-ink-secondary">{t.resetHint}</p>
              <Button
                variant="secondary"
                full
                className="mt-3"
                icon={<KeyRound aria-hidden="true" size={20} />}
                disabled={waiting}
                busy={busy === "reset" && t.resetLinkBusy}
                onClick={onResetLink}
              >
                {t.resetLink}
              </Button>
            </Card>
          )}
          <Card>
            <div className="flex flex-col gap-3">
              {viewer.role === "owner" && !off ? (
                <Button
                  variant="secondary"
                  full
                  icon={<UserCog aria-hidden="true" size={20} />}
                  disabled={waiting}
                  busy={busy === "role" && t.roleBusy}
                  onClick={() => onRole(member.role === "admin" ? "member" : "admin")}
                >
                  {member.role === "admin" ? t.makeMember : t.makeAdmin}
                </Button>
              ) : null}
              {off ? (
                <Button
                  full
                  disabled={waiting}
                  busy={busy === "status" && t.turnOnBusy}
                  onClick={onTurnOn}
                >
                  {t.turnOn}
                </Button>
              ) : (
                <Button variant="danger" full disabled={waiting} onClick={onTurnOff}>
                  {t.turnOff}
                </Button>
              )}
            </div>
          </Card>
        </>
      )}
    </>
  );
}
