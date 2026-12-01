import { Email } from "@fitnessflare/schema";
import { type FormEvent, type ReactNode, useState } from "react";
import { PlainFrame } from "../../shell/PlainFrame";
import { MIN_PASSWORD_LENGTH, strings } from "../../strings";
import { AppLink, type Target } from "../../ui/AppLink";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { FixedValue, TextField } from "../../ui/Field";
import { Notice } from "../../ui/Notice";
import { ScreenProblem } from "../../ui/ScreenProblem";
import { Skeleton } from "../../ui/Skeleton";

const t = strings.invitation;

/**
 * The invitation the link names, as `POST /api/v1/invitations/lookup` answered:
 * still being checked, open (for whom, until when), unusable, or not checked
 * because the request failed. `first-run` is the first person on an empty
 * install, who needs no invitation and becomes the owner.
 */
export type InvitationState =
  | { kind: "checking" }
  | { kind: "open"; email: string; expiresAt: string }
  | { kind: "invalid" }
  | { kind: "failed" }
  | { kind: "first-run" };

export type NewAccount = { name: string; email: string; password: string };

type Problems = Partial<Record<"name" | "email" | "password", string>>;

function check(account: NewAccount, firstRun: boolean): Problems {
  const problems: Problems = {};
  if (account.name.trim() === "") {
    problems.name = t.problems.nameMissing;
  }
  if (firstRun && !Email.safeParse(account.email).success) {
    problems.email = t.problems.emailInvalid;
  }
  if (account.password.length < MIN_PASSWORD_LENGTH) {
    problems.password = t.problems.passwordShort;
  }
  return problems;
}

/**
 * Accepting an invitation (T0.11): the address it is for, a name and a
 * password. The same screen sets up the owner's account on an empty install,
 * with the address typed in. The page (T0.12) signs up through the sign-in
 * library with the token, then goes on to the passkey prompt.
 */
export function AcceptInvitationScreen({
  invitation,
  busy = false,
  problem,
  offline = false,
  initial,
  onCreate,
  onRetry,
  signIn,
  after,
}: {
  invitation: InvitationState;
  busy?: boolean;
  /** The sign-up failed for a reason that is not about one field. */
  problem?: "createFailed";
  offline?: boolean;
  /** What the boxes hold at first; with `check`, their problems show at once. For the mock harness. */
  initial?: Partial<NewAccount> & { check?: boolean };
  onCreate: (account: NewAccount) => void;
  onRetry: () => void;
  signIn: Target;
  after?: ReactNode;
}) {
  const firstRun = invitation.kind === "first-run";
  const [name, setName] = useState(initial?.name ?? "");
  const [email, setEmail] = useState(initial?.email ?? "");
  const [password, setPassword] = useState(initial?.password ?? "");
  const [checked, setChecked] = useState(initial?.check ?? false);

  const account: NewAccount = {
    name: name.trim(),
    email: invitation.kind === "open" ? invitation.email : email.trim(),
    password,
  };
  const problems = checked ? check(account, firstRun) : {};
  const offlineBand = offline ? t.problems.offline : undefined;
  const signInLine = (
    <p className="flex flex-wrap items-center justify-center gap-x-1 px-1 pt-2 text-footnote text-ink-secondary">
      <span>{t.haveAccount}</span>
      <AppLink
        link={signIn}
        className="inline-flex min-h-touch min-w-touch items-center justify-center font-semibold"
      >
        {t.signInInstead}
      </AppLink>
    </p>
  );

  if (invitation.kind === "checking") {
    return (
      <PlainFrame title={t.title} offline={offlineBand} after={after}>
        <Card>
          <p role="status" className="text-subhead text-ink-secondary">
            {t.checking}
          </p>
          <Skeleton className="mt-4 h-[20px] w-3/4" />
          <Skeleton className="mt-6 h-[44px]" />
          <Skeleton className="mt-4 h-[44px]" />
        </Card>
      </PlainFrame>
    );
  }

  if (invitation.kind === "invalid" || invitation.kind === "failed") {
    return (
      <PlainFrame title={t.title} offline={offlineBand} after={after}>
        {invitation.kind === "invalid" ? (
          <ScreenProblem title={t.invalid.title} body={t.invalid.body} />
        ) : (
          <ScreenProblem title={t.checkFailed.title} body={t.checkFailed.body} onRetry={onRetry} />
        )}
        {signInLine}
      </PlainFrame>
    );
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setChecked(true);
    if (Object.keys(check(account, firstRun)).length === 0) {
      onCreate(account);
    }
  };

  return (
    <PlainFrame
      title={firstRun ? t.firstRunTitle : t.title}
      intro={
        invitation.kind === "open" ? (
          <>
            <p>{t.intro(invitation.email)}</p>
            <p className="mt-1 text-subhead">
              {t.expires(strings.formatDay(invitation.expiresAt))}
            </p>
          </>
        ) : (
          <p>{t.firstRunIntro}</p>
        )
      }
      offline={offlineBand}
      after={after}
    >
      {problem && !offline ? <Notice problem>{t.problems[problem]}</Notice> : null}
      <Card>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          <TextField
            label={t.name}
            value={name}
            onChange={setName}
            hint={t.nameHint}
            problem={problems.name}
            autoComplete="name"
            autoCapitalize="words"
          />
          {invitation.kind === "open" ? (
            <FixedValue label={t.email} value={invitation.email} />
          ) : (
            <TextField
              label={t.email}
              type="email"
              value={email}
              onChange={setEmail}
              problem={problems.email}
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              inputMode="email"
            />
          )}
          <TextField
            label={t.password}
            type="password"
            value={password}
            onChange={setPassword}
            hint={t.passwordHint}
            problem={problems.password}
            autoComplete="new-password"
            minLength={MIN_PASSWORD_LENGTH}
          />
          {/* The address goes with the password, so iOS saves them together. */}
          {invitation.kind === "open" ? (
            <input type="email" autoComplete="username" value={invitation.email} readOnly hidden />
          ) : null}
          <Button type="submit" full disabled={offline} busy={busy && t.createBusy}>
            {t.create}
          </Button>
        </form>
      </Card>
      {signInLine}
    </PlainFrame>
  );
}
