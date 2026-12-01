import { KeyRound } from "lucide-react";
import { type FormEvent, type ReactNode, useState } from "react";
import { PlainFrame } from "../../shell/PlainFrame";
import { strings } from "../../strings";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { TextField } from "../../ui/Field";
import { Notice } from "../../ui/Notice";

const t = strings.signIn;

/** Where signing in has got to: the passkey or a password, then a code if the account has an authenticator app. */
export type SignInStep = "credentials" | "code" | "backup-code";

/** What is being worked on: the button pressed shows it, and every button waits. */
export type SignInBusy = "passkey" | "password" | "code" | null;

export type SignInProblem = keyof typeof t.problems;

/**
 * Signing in (T0.11). The passkey comes first (implementation plan §5.4), then
 * an email and password. An account with an authenticator app is asked for a
 * code after its password, or one of its backup codes. There is no "forgotten
 * password" button: until email exists, a reset link comes from whoever runs
 * the install, and the screen says so.
 *
 * Given its step, what is busy and what went wrong; it keeps only what is
 * typed. Its page (T0.12) talks to the sign-in library.
 */
export function SignInScreen({
  step,
  busy = null,
  problem,
  offline = false,
  initialEmail = "",
  onPasskey,
  onPassword,
  onCode,
  onStep,
  after,
}: {
  step: SignInStep;
  busy?: SignInBusy;
  problem?: SignInProblem;
  offline?: boolean;
  initialEmail?: string;
  onPasskey: () => void;
  onPassword: (email: string, password: string) => void;
  /** A code from the app, or a backup code on the backup step. */
  onCode: (code: string, kind: "app" | "backup") => void;
  /** Moves between the app's code, a backup code, and starting again. */
  onStep: (step: SignInStep) => void;
  after?: ReactNode;
}) {
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const waiting = busy !== null || offline;
  const shown = offline ? "offline" : problem;
  const problemNotice = shown ? <Notice problem>{t.problems[shown]}</Notice> : null;

  if (step !== "credentials") {
    const backup = step === "backup-code";
    const submit = (event: FormEvent) => {
      event.preventDefault();
      onCode(code.trim(), backup ? "backup" : "app");
    };
    return (
      <PlainFrame
        title={t.code.title}
        intro={backup ? t.code.backupIntro : t.code.intro}
        offline={offline ? t.problems.offline : undefined}
        after={after}
      >
        {problem ? <Notice problem>{t.problems[problem]}</Notice> : null}
        <Card>
          <form onSubmit={submit} className="flex flex-col gap-4">
            {backup ? (
              <TextField
                key="backup"
                label={t.code.backupLabel}
                value={code}
                onChange={setCode}
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                required
              />
            ) : (
              <TextField
                key="app"
                label={t.code.label}
                value={code}
                onChange={setCode}
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]*"
                maxLength={6}
                required
              />
            )}
            <Button
              type="submit"
              full
              disabled={waiting}
              busy={busy === "code" && t.code.submitBusy}
            >
              {t.code.submit}
            </Button>
          </form>
        </Card>
        <div className="flex flex-col items-center">
          <Button
            variant="plain"
            disabled={busy !== null}
            onClick={() => {
              setCode("");
              onStep(backup ? "code" : "backup-code");
            }}
          >
            {backup ? t.code.useApp : t.code.useBackup}
          </Button>
          <Button variant="plain" disabled={busy !== null} onClick={() => onStep("credentials")}>
            {t.code.startAgain}
          </Button>
        </div>
      </PlainFrame>
    );
  }

  const submitPassword = (event: FormEvent) => {
    event.preventDefault();
    onPassword(email.trim(), password);
  };

  return (
    <PlainFrame title={t.title} offline={offline ? t.problems.offline : undefined} after={after}>
      {offline ? null : problemNotice}
      <Card>
        <Button
          full
          icon={<KeyRound aria-hidden="true" size={20} />}
          disabled={waiting}
          busy={busy === "passkey" && t.passkeyBusy}
          onClick={onPasskey}
        >
          {t.passkey}
        </Button>
      </Card>
      <p
        aria-hidden="true"
        className="flex items-center gap-3 px-4 text-footnote text-ink-secondary before:h-px before:flex-1 before:bg-rule after:h-px after:flex-1 after:bg-rule"
      >
        {t.or}
      </p>
      <Card>
        <form onSubmit={submitPassword} className="flex flex-col gap-4">
          <TextField
            label={t.email}
            type="email"
            value={email}
            onChange={setEmail}
            // "webauthn" lets Safari offer the passkey in the box as well.
            autoComplete="username webauthn"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            inputMode="email"
            required
          />
          <TextField
            label={t.password}
            type="password"
            value={password}
            onChange={setPassword}
            autoComplete="current-password"
            required
          />
          <Button
            type="submit"
            variant="secondary"
            full
            disabled={waiting}
            busy={busy === "password" && t.submitBusy}
          >
            {t.submit}
          </Button>
        </form>
      </Card>
      <div className="flex flex-col gap-2 px-1 pt-2 text-footnote text-ink-secondary">
        <p>{t.forgotten}</p>
        <p>{t.newHere}</p>
      </div>
    </PlainFrame>
  );
}
