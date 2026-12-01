import { Check, Copy, ExternalLink } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { strings } from "../../strings";
import { BUTTON_BASE, BUTTON_VARIANTS, Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { TextField } from "../../ui/Field";
import { Notice } from "../../ui/Notice";
import { QrCode } from "../../ui/QrCode";

const t = strings.twoFactor;

/**
 * Where setting up the authenticator app has got to: the password, which the
 * sign-in library asks for first; the app's setup key and a first code; the
 * backup codes; and, when it is already on, a way to turn it off. Turning it
 * off asks for the password again (`purpose: "turn-off"`, T0.12).
 */
export type TotpStep = "password" | "setup" | "backup" | "on";

export type TotpProblem = Exclude<keyof typeof t.problems, "offline">;

/** The setup key in an `otpauth://` address, in groups of four so it can be read and typed. */
export function setupKey(totpUri: string): string {
  let secret = "";
  try {
    secret = new URL(totpUri).searchParams.get("secret") ?? "";
  } catch {
    return "";
  }
  return secret.replace(/(.{4})(?=.)/g, "$1 ");
}

/** A button that copies words to the clipboard and says so for a moment. */
function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) {
      return;
    }
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <Button
      variant="secondary"
      icon={copied ? <Check aria-hidden="true" size={20} /> : <Copy aria-hidden="true" size={20} />}
      onClick={() => {
        navigator.clipboard?.writeText(text).then(
          () => setCopied(true),
          () => {},
        );
      }}
    >
      <span aria-live="polite">{copied ? t.copied : label}</span>
    </Button>
  );
}

/**
 * Setting up an authenticator app (T0.11). A member on an iPhone usually sets
 * it up on the same phone, so the screen leads with a link that opens
 * Passwords (or another authenticator app). Then a QR code, for an app on
 * another device, and the setup key to type. Shown under More, inside the shell.
 */
export function TotpSetupScreen({
  step,
  purpose = "turn-on",
  busy = false,
  problem,
  offline = false,
  totpUri,
  backupCodes = [],
  onPassword,
  onCode,
  onSaved,
  onTurnOff,
  onCancel,
}: {
  step: TotpStep;
  /** What the password step is for: turning the app on, or off. */
  purpose?: "turn-on" | "turn-off";
  busy?: boolean;
  problem?: TotpProblem;
  offline?: boolean;
  /** The `otpauth://` address the library gives once the password is checked. */
  totpUri?: string;
  backupCodes?: string[];
  onPassword: (password: string) => void;
  onCode: (code: string) => void;
  onSaved: () => void;
  onTurnOff: () => void;
  /** Leaves the password step for turning off, with the app still on. */
  onCancel?: () => void;
}) {
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const problemNotice = problem && !offline ? <Notice problem>{t.problems[problem]}</Notice> : null;
  const offlineNotice = offline ? <Notice>{t.problems.offline}</Notice> : null;

  if (step === "on") {
    return (
      <>
        {problemNotice}
        <Card>
          <h2 className="text-title3 font-bold">{t.on.title}</h2>
          <p className="mt-1 text-subhead text-ink-secondary">{t.on.body}</p>
          <Button
            variant="danger"
            full
            className="mt-5"
            disabled={offline}
            busy={busy && t.password.submitBusy}
            onClick={onTurnOff}
          >
            {t.on.turnOff}
          </Button>
        </Card>
      </>
    );
  }

  if (step === "backup") {
    return (
      <Card>
        <h2 className="text-title3 font-bold">{t.backup.title}</h2>
        <p className="mt-1 text-subhead text-ink-secondary">{t.backup.intro}</p>
        <ul
          aria-label={t.backup.listLabel}
          className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 rounded-sm bg-surface-sunk p-4 font-mono text-body"
        >
          {backupCodes.map((backupCode) => (
            <li key={backupCode}>{backupCode}</li>
          ))}
        </ul>
        <div className="mt-4 flex flex-col gap-3">
          <CopyButton text={backupCodes.join("\n")} label={t.backup.copy} />
          <Button full onClick={onSaved}>
            {t.backup.saved}
          </Button>
        </div>
      </Card>
    );
  }

  if (step === "setup") {
    const key = totpUri ? setupKey(totpUri) : "";
    const submit = (event: FormEvent) => {
      event.preventDefault();
      onCode(code.trim());
    };
    return (
      <>
        {offlineNotice}
        {problemNotice}
        <Card>
          <h2 className="text-title3 font-bold">{t.setup.title}</h2>
          {totpUri ? (
            // A plain link: it leaves the app for Passwords or the authenticator app.
            <a href={totpUri} className={`${BUTTON_BASE} ${BUTTON_VARIANTS.primary} mt-4 w-full`}>
              <ExternalLink aria-hidden="true" size={20} />
              <span>{t.setup.open}</span>
            </a>
          ) : null}
          {totpUri ? (
            <>
              <p className="mt-4 text-subhead text-ink-secondary">{t.setup.scan}</p>
              <div className="mt-2 flex justify-center">
                <QrCode value={totpUri} label={t.setup.qrLabel} />
              </div>
            </>
          ) : null}
          <p className="mt-4 text-subhead text-ink-secondary">{t.setup.orKey}</p>
          <p className="mt-2 rounded-sm bg-surface-sunk px-3 py-3 text-center font-mono text-body break-all select-all">
            <span className="sr-only">{t.setup.keyLabel}: </span>
            {key}
          </p>
          <div className="mt-3 flex justify-center">
            <CopyButton text={key.replace(/ /g, "")} label={t.setup.copyKey} />
          </div>
        </Card>
        <Card>
          <form onSubmit={submit} className="flex flex-col gap-4">
            <p className="text-subhead text-ink-secondary">{t.setup.codeIntro}</p>
            <TextField
              label={t.setup.codeLabel}
              value={code}
              onChange={setCode}
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]*"
              maxLength={6}
              required
            />
            <Button type="submit" full disabled={offline} busy={busy && t.setup.submitBusy}>
              {t.setup.submit}
            </Button>
          </form>
        </Card>
      </>
    );
  }

  const submitPassword = (event: FormEvent) => {
    event.preventDefault();
    onPassword(password);
  };
  const turningOff = purpose === "turn-off";
  return (
    <>
      {offlineNotice}
      {problemNotice}
      <Card>
        <p className="text-body">{turningOff ? t.turnOff.intro : t.intro}</p>
        <form onSubmit={submitPassword} className="mt-5 flex flex-col gap-4">
          <TextField
            label={t.password.label}
            type="password"
            value={password}
            onChange={setPassword}
            hint={t.password.hint}
            autoComplete="current-password"
            required
          />
          <Button
            type="submit"
            variant={turningOff ? "danger" : "primary"}
            full
            disabled={offline}
            busy={busy && (turningOff ? t.turnOff.submitBusy : t.password.submitBusy)}
          >
            {turningOff ? t.turnOff.submit : t.password.submit}
          </Button>
        </form>
      </Card>
      {turningOff && onCancel ? (
        <div className="flex justify-center">
          <Button variant="plain" disabled={busy} onClick={onCancel}>
            {t.turnOff.cancel}
          </Button>
        </div>
      ) : null}
    </>
  );
}
