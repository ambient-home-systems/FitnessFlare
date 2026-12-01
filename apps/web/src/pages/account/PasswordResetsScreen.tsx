import type { PasswordResetNotice } from "@fitnessflare/schema";
import { CircleCheck, ShieldAlert } from "lucide-react";
import { strings } from "../../strings";
import { Button } from "../../ui/Button";
import { Card, Rows } from "../../ui/Card";

const t = strings.passwordResets;

/**
 * The reset links someone made for the member (T0.19), under More. Whoever
 * holds a link can set the member's password and sign in as them, so every
 * link made in the last 30 days is listed, from `/me`, and nobody can take one
 * off the list (the owner's decision of 1 Dec 2026, after the T0.13 review).
 *
 * The band at the top of every screen names the newest link until the member
 * presses "Got it" here. That hides the band on this phone only, so someone
 * who used a link to sign in as the member cannot hide it from the member's
 * own phone. The list comes with `/me`, so loading and a failed load are the
 * frame's; "Got it" needs no connection.
 */
export function PasswordResetsScreen({
  resets,
  timeZone,
  acknowledged,
  onSeen,
}: {
  /** From `/me`: the links made in the last 30 days, newest first. */
  resets: PasswordResetNotice[];
  /** The member's time zone, for when each link was made. */
  timeZone: string;
  /** Whether "Got it" was pressed on this phone for the newest link, so the band is hidden. */
  acknowledged: boolean;
  onSeen: () => void;
}) {
  return (
    <>
      <Card>
        <p className="text-body">{t.intro}</p>
      </Card>
      <Card flush>
        <h2 className="px-4 pt-3 pb-2 text-footnote font-semibold text-ink-secondary">
          {t.listTitle}
        </h2>
        {resets.length === 0 ? (
          <p className="px-4 pb-4 text-body">{t.none}</p>
        ) : (
          <Rows label={t.listTitle}>
            {resets.map((reset) => (
              <li key={reset.id} className="py-3">
                <p className="text-body">{t.madeBy(reset.madeBy)}</p>
                <p className="text-footnote text-ink-secondary">
                  <time dateTime={reset.madeAt}>
                    {strings.formatDayTime(reset.madeAt, timeZone)}
                  </time>
                </p>
              </li>
            ))}
          </Rows>
        )}
      </Card>
      {resets.length > 0 ? (
        <>
          <Card>
            <div className="flex items-start gap-3">
              <ShieldAlert aria-hidden="true" size={22} className="mt-px flex-none text-warn" />
              <div>
                <h2 className="text-title3 font-bold">{t.notYou.title}</h2>
                <p className="mt-1 text-subhead">{t.notYou.body}</p>
              </div>
            </div>
          </Card>
          {acknowledged ? (
            <p
              role="status"
              className="flex items-start gap-2 px-1 text-subhead text-ink-secondary"
            >
              <CircleCheck aria-hidden="true" size={20} className="mt-px flex-none text-accent" />
              <span>{t.seenDone}</span>
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              <Button full onClick={onSeen}>
                {t.seen}
              </Button>
              <p className="px-1 text-footnote text-ink-secondary">{t.seenHint}</p>
            </div>
          )}
        </>
      ) : null}
    </>
  );
}
