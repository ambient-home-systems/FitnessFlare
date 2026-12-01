import { CircleCheck, KeyRound, ShieldAlert } from "lucide-react";
import { strings } from "../../strings";
import { Button } from "../../ui/Button";
import { Card, Rows } from "../../ui/Card";
import { Notice } from "../../ui/Notice";
import { ScreenProblem } from "../../ui/ScreenProblem";
import { Skeleton } from "../../ui/Skeleton";

const t = strings.passkeys;

/** A passkey as the sign-in library lists it: its name, if it was given one, and when it was made. */
export type PasskeySummary = { id: string; name: string | null; createdAt: string };

export type PasskeyProblem = Exclude<keyof typeof t.problems, "loadFailed" | "offline">;

/**
 * Adding a passkey (T0.11). Shown in two places: straight after signing up,
 * where it asks once and can be put off (`after-sign-up`), and under More,
 * where it lists the member's passkeys and reminds a member who signs in with
 * only a password (`settings`). A second factor is asked for, never forced:
 * the owner's decision of 30 Nov 2026.
 *
 * Its page puts it in a frame: the plain frame after signing up, the shell
 * under More. It holds no state of its own.
 */
export function PasskeysScreen({
  context,
  passkeys,
  adding = false,
  added = false,
  problem,
  remind = false,
  offline = false,
  onAdd,
  onNotNow,
  onContinue,
  onRetry,
}: {
  context: "after-sign-up" | "settings";
  /** The member's passkeys, for `settings`; on their way, or not loaded. */
  passkeys: PasskeySummary[] | "loading" | "failed";
  adding?: boolean;
  /** True once a passkey has just been added, after signing up. */
  added?: boolean;
  problem?: PasskeyProblem;
  /** The member signs in with only a password: `/me`'s `askForSecondFactor`. */
  remind?: boolean;
  offline?: boolean;
  onAdd: () => void;
  onNotNow: () => void;
  onContinue: () => void;
  onRetry: () => void;
}) {
  const problemNotice = problem && !offline ? <Notice problem>{t.problems[problem]}</Notice> : null;
  const addButton = (label: string) => (
    <Button
      full
      icon={<KeyRound aria-hidden="true" size={20} />}
      disabled={offline || problem === "unsupported"}
      busy={adding && t.addBusy}
      onClick={onAdd}
    >
      {label}
    </Button>
  );

  if (context === "after-sign-up") {
    if (added) {
      return (
        <Card>
          <div role="status" className="flex items-start gap-3">
            <CircleCheck aria-hidden="true" size={28} className="flex-none text-accent" />
            <div>
              <h2 className="text-title3 font-bold">{t.added.title}</h2>
              <p className="mt-1 text-subhead text-ink-secondary">{t.added.body}</p>
            </div>
          </div>
          <Button full className="mt-5" onClick={onContinue}>
            {t.continue}
          </Button>
        </Card>
      );
    }
    return (
      <>
        {problemNotice}
        <Card>
          <p className="text-body">{t.intro}</p>
          <div className="mt-5">{addButton(t.add)}</div>
        </Card>
        <div className="flex flex-col items-center text-center">
          <Button variant="plain" disabled={adding} onClick={onNotNow}>
            {t.notNow}
          </Button>
          <p className="px-4 text-footnote text-ink-secondary">{t.notNowHint}</p>
        </div>
      </>
    );
  }

  if (passkeys === "failed") {
    return <ScreenProblem title={t.title} body={t.problems.loadFailed} onRetry={onRetry} />;
  }

  return (
    <>
      {problemNotice}
      {remind && passkeys !== "loading" && passkeys.length === 0 ? (
        <Card>
          <p className="flex items-start gap-3 text-subhead">
            <ShieldAlert aria-hidden="true" size={22} className="mt-px flex-none text-warn" />
            <span>{t.reminder}</span>
          </p>
        </Card>
      ) : null}
      <Card flush>
        <h2 className="px-4 pt-3 pb-2 text-footnote font-semibold text-ink-secondary">
          {t.listTitle}
        </h2>
        {passkeys === "loading" ? (
          <div role="status" className="flex flex-col gap-3 px-4 pb-4">
            <span className="sr-only">{strings.common.loading}</span>
            <Skeleton className="h-[20px] w-1/2" />
            <Skeleton className="h-[16px] w-1/3" />
          </div>
        ) : passkeys.length === 0 ? (
          <p className="px-4 pb-4 text-body">{t.none}</p>
        ) : (
          <Rows>
            {passkeys.map((passkey) => (
              <li key={passkey.id} className="flex min-h-touch items-center gap-3 py-2">
                <KeyRound aria-hidden="true" size={22} className="flex-none text-ink-secondary" />
                <span className="min-w-0 flex-1">
                  <span className="block text-body">{passkey.name ?? t.unnamed}</span>
                  <span className="block text-footnote text-ink-secondary">
                    {t.addedOn(strings.formatDay(passkey.createdAt))}
                  </span>
                </span>
              </li>
            ))}
          </Rows>
        )}
      </Card>
      <p className="px-1 text-subhead text-ink-secondary">{t.intro}</p>
      {passkeys === "loading" ? null : addButton(passkeys.length === 0 ? t.add : t.addAnother)}
    </>
  );
}
