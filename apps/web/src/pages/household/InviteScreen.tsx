import { Email, type GrantableRole, type MemberRole } from "@fitnessflare/schema";
import { Circle, CircleCheck } from "lucide-react";
import { type FormEvent, useState } from "react";
import { strings } from "../../strings";
import { AppLink, type Target } from "../../ui/AppLink";
import { BUTTON_BASE, BUTTON_VARIANTS, Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { TextField } from "../../ui/Field";
import { Notice } from "../../ui/Notice";
import { ShareLink } from "../../ui/ShareLink";
import { grantableRoles } from "./roles";

const t = strings.invite;

export type NewInvitation = { email: string; role: GrantableRole };
export type MadeInvitation = { email: string; link: string; expiresAt: string };
export type InviteProblem = "alreadyMember" | "failed";

/** A choice among roles, drawn as large rows with a line of help each. */
function RoleChoice({
  roles,
  value,
  onChange,
}: {
  roles: GrantableRole[];
  value: GrantableRole;
  onChange: (role: GrantableRole) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-1 text-subhead font-semibold">{t.role}</legend>
      <div className="flex flex-col gap-2">
        {roles.map((role) => (
          <label
            key={role}
            className={`transition-ff flex min-h-touch cursor-pointer items-start gap-3 rounded-sm border px-3 py-2 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-focus ${
              value === role ? "border-2 border-accent" : "border-rule-strong"
            }`}
          >
            <input
              type="radio"
              name="role"
              value={role}
              checked={value === role}
              onChange={() => onChange(role)}
              className="sr-only"
            />
            {value === role ? (
              <CircleCheck aria-hidden="true" size={22} className="mt-0.5 flex-none text-accent" />
            ) : (
              <Circle
                aria-hidden="true"
                size={22}
                className="mt-0.5 flex-none text-ink-secondary"
              />
            )}
            <span>
              <span className="block text-body font-semibold">{strings.household.roles[role]}</span>
              <span className="block text-footnote text-ink-secondary">{t.roleHints[role]}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * Inviting someone (T0.16): an address and, for the owner, a role; then the
 * link to send them, with the iPhone's share sheet. There is no email, so the
 * person inviting hands the link over themself (the plan's Decisions). Drawn
 * for the owner's review; not yet connected.
 */
export function InviteScreen({
  viewerRole,
  made,
  busy = false,
  problem,
  offline = false,
  initial,
  onCreate,
  onAnother,
  done,
}: {
  viewerRole: MemberRole;
  /** The invitation just made: the screen then shows its link. */
  made?: MadeInvitation;
  busy?: boolean;
  problem?: InviteProblem;
  offline?: boolean;
  /** What the form holds at first; with `check`, its problems show at once. For the mock harness. */
  initial?: { email?: string; role?: GrantableRole; check?: boolean };
  onCreate: (invitation: NewInvitation) => void;
  onAnother: () => void;
  done: Target;
}) {
  const roles = grantableRoles(viewerRole);
  const [email, setEmail] = useState(initial?.email ?? "");
  const [role, setRole] = useState<GrantableRole>(initial?.role ?? "member");
  const [checked, setChecked] = useState(initial?.check ?? false);
  const valid = Email.safeParse(email).success;

  if (made) {
    return (
      <Card>
        <div role="status" className="flex items-start gap-3">
          <CircleCheck aria-hidden="true" size={28} className="flex-none text-accent" />
          <div className="min-w-0">
            <h2 className="text-title3 font-bold">{t.made.title}</h2>
            <p className="mt-1 text-subhead break-words text-ink-secondary">
              {t.made.body(made.email, strings.formatDay(made.expiresAt))}
            </p>
          </div>
        </div>
        <div className="mt-4">
          <ShareLink link={made.link} label={t.made.linkLabel} />
        </div>
        <div className="mt-3 flex flex-col gap-1">
          <Button variant="plain" full onClick={onAnother}>
            {t.made.another}
          </Button>
          <AppLink link={done} className={`${BUTTON_BASE} ${BUTTON_VARIANTS.plain} w-full`}>
            {t.made.done}
          </AppLink>
        </div>
      </Card>
    );
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setChecked(true);
    if (valid) {
      onCreate({ email: Email.parse(email), role: roles.includes(role) ? role : "member" });
    }
  };

  return (
    <>
      {offline ? <Notice>{t.problems.offline}</Notice> : null}
      {problem && !offline ? <Notice problem>{t.problems[problem]}</Notice> : null}
      <p className="px-1 text-subhead text-ink-secondary">{t.intro}</p>
      <Card>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          <TextField
            label={t.email}
            type="email"
            value={email}
            onChange={setEmail}
            problem={checked && !valid ? t.problems.emailInvalid : undefined}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            inputMode="email"
          />
          {roles.length > 1 ? (
            <RoleChoice roles={roles} value={role} onChange={setRole} />
          ) : (
            <p className="text-footnote text-ink-secondary">{t.memberOnly}</p>
          )}
          <Button type="submit" full disabled={offline} busy={busy && t.createBusy}>
            {t.create}
          </Button>
        </form>
      </Card>
    </>
  );
}
