import { CircleCheck } from "lucide-react";
import { type FormEvent, type ReactNode, useState } from "react";
import { PlainFrame } from "../../shell/PlainFrame";
import { MIN_PASSWORD_LENGTH, strings } from "../../strings";
import { AppLink, type Target } from "../../ui/AppLink";
import { BUTTON_BASE, BUTTON_VARIANTS, Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { TextField } from "../../ui/Field";
import { Notice } from "../../ui/Notice";
import { ScreenProblem } from "../../ui/ScreenProblem";

const t = strings.resetPassword;

/**
 * Where a reset link has got to: a new password to choose, saved, or a link
 * the library refused (expired, used or replaced).
 */
export type ResetStep = "ready" | "saved" | "invalid";

/**
 * Choosing a new password from a reset link (T0.12, drawn for review and not
 * yet connected). The owner or an admin makes the link
 * (`/reset-password#<token>`, implementation plan §5.4) and hands it over;
 * its page will send the token and the password to the sign-in library's
 * `POST /api/v1/auth/reset-password`, which signs out every other device.
 */
export function ResetPasswordScreen({
  step,
  busy = false,
  problem,
  offline = false,
  initial,
  onSave,
  signIn,
  after,
}: {
  step: ResetStep;
  busy?: boolean;
  /** The library did not save it, for a reason that is not the link. */
  problem?: "failed";
  offline?: boolean;
  /** What the box holds at first; with `check`, its problem shows at once. For the mock harness. */
  initial?: { password?: string; check?: boolean };
  onSave: (password: string) => void;
  signIn: Target;
  after?: ReactNode;
}) {
  const [password, setPassword] = useState(initial?.password ?? "");
  const [checked, setChecked] = useState(initial?.check ?? false);
  const short = password.length < MIN_PASSWORD_LENGTH;
  const offlineBand = offline ? t.problems.offline : undefined;
  const signInLink = (
    <AppLink link={signIn} className={`${BUTTON_BASE} ${BUTTON_VARIANTS.primary} w-full`}>
      {t.saved.signIn}
    </AppLink>
  );

  if (step === "invalid") {
    return (
      <PlainFrame title={t.title} offline={offlineBand} after={after}>
        <ScreenProblem title={t.invalid.title} body={t.invalid.body} />
      </PlainFrame>
    );
  }

  if (step === "saved") {
    return (
      <PlainFrame title={t.title} offline={offlineBand} after={after}>
        <Card>
          <div role="status" className="flex items-start gap-3">
            <CircleCheck aria-hidden="true" size={28} className="flex-none text-accent" />
            <div>
              <h2 className="text-title3 font-bold">{t.saved.title}</h2>
              <p className="mt-1 text-subhead text-ink-secondary">{t.saved.body}</p>
            </div>
          </div>
          <div className="mt-5">{signInLink}</div>
        </Card>
      </PlainFrame>
    );
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setChecked(true);
    if (!short) {
      onSave(password);
    }
  };

  return (
    <PlainFrame title={t.title} intro={<p>{t.intro}</p>} offline={offlineBand} after={after}>
      {problem && !offline ? <Notice problem>{t.problems[problem]}</Notice> : null}
      <Card>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          <TextField
            label={t.password}
            type="password"
            value={password}
            onChange={setPassword}
            hint={t.passwordHint}
            problem={checked && short ? t.problems.passwordShort : undefined}
            autoComplete="new-password"
            minLength={MIN_PASSWORD_LENGTH}
          />
          <Button type="submit" full disabled={offline} busy={busy && t.saveBusy}>
            {t.save}
          </Button>
        </form>
      </Card>
    </PlainFrame>
  );
}
