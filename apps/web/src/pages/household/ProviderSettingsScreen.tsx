import { type ProviderSettingsResponse, PutProviderSettingsRequest } from "@fitnessflare/schema";
import { ExternalLink, KeyRound } from "lucide-react";
import { type FormEvent, useState } from "react";
import { strings } from "../../strings";
import { BUTTON_BASE, Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { TextField } from "../../ui/Field";
import { Notice } from "../../ui/Notice";
import { ScreenProblem } from "../../ui/ScreenProblem";
import { Skeleton } from "../../ui/Skeleton";

const t = strings.providerSettings;

/** Where FoodData Central gives out keys. A public page, not the household's. */
export const USDA_SIGN_UP = "https://fdc.nal.usda.gov/api-key-signup";

export type ProviderSettingsStatus = "ready" | "saving" | "saved" | "removing" | "failed";

/** What saving sends: a field left out is unchanged; null removes it. */
export type ProviderSettingsChange = { usdaKey?: string | null; contact?: string | null };

/**
 * The food providers' settings, for the owner and admins under More (after
 * T1.9): the USDA key, which is never shown once saved, only where one comes
 * from and its last four characters; and the contact Open Food Facts asks
 * for. The household's settings, not one member's.
 */
export function ProviderSettingsScreen({
  settings,
  status,
  offline,
  onSave,
  onRetry,
}: {
  settings: ProviderSettingsResponse | "loading" | "failed";
  status: ProviderSettingsStatus;
  offline: boolean;
  onSave: (change: ProviderSettingsChange) => void;
  onRetry: () => void;
}) {
  const [key, setKey] = useState("");
  const [contact, setContact] = useState(
    typeof settings === "object" ? (settings.contact ?? "") : "",
  );
  const [problems, setProblems] = useState<{ key?: string; contact?: string }>({});

  if (settings === "loading") {
    return (
      <Card>
        <p className="sr-only">{strings.common.loading}</p>
        <div aria-hidden="true" className="flex flex-col gap-4">
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-5 w-1/3" />
        </div>
      </Card>
    );
  }
  if (settings === "failed") {
    return <ScreenProblem title={t.title} body={t.problems.loadFailed} onRetry={onRetry} />;
  }

  const usda = settings.usdaKey;
  const stateLine =
    usda.state === "app"
      ? t.usda.states.app(usda.last4 ?? "")
      : usda.state === "unreadable"
        ? t.usda.states.unreadable
        : t.usda.states.none;
  const busy = status === "saving" || status === "removing";

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const change: ProviderSettingsChange = {};
    if (key.trim() !== "") change.usdaKey = key.trim();
    const typedContact = contact.trim() === "" ? null : contact.trim();
    if (typedContact !== settings.contact) change.contact = typedContact;
    const parsed = PutProviderSettingsRequest.safeParse(change);
    if (!parsed.success) {
      const paths = new Set(parsed.error.issues.map((issue) => issue.path[0]));
      setProblems({
        key: paths.has("usdaKey") ? t.problems.badKey : undefined,
        contact: paths.has("contact") ? t.problems.badEmail : undefined,
      });
      return;
    }
    setProblems({});
    onSave(change);
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      <p className="px-1 text-subhead text-ink-secondary">{t.intro}</p>
      {status === "failed" ? <Notice problem>{t.problems.failed}</Notice> : null}

      <Card>
        <h2 className="text-body font-bold">{t.usda.title}</h2>
        <p className="mt-1 flex items-start gap-2 text-subhead" role="status">
          <KeyRound aria-hidden="true" size={18} className="mt-0.5 flex-none text-ink-secondary" />
          <span className={usda.state === "unreadable" ? "font-semibold text-warn" : ""}>
            {stateLine}
          </span>
        </p>
        <TextField
          className="mt-4"
          label={t.usda.field}
          hint={t.usda.fieldHint}
          type="password"
          autoComplete="off"
          spellCheck={false}
          value={key}
          onChange={setKey}
          problem={problems.key}
        />
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <a
            href={USDA_SIGN_UP}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-touch items-center gap-1.5 font-semibold"
          >
            {t.usda.signUp}
            <ExternalLink aria-hidden="true" size={16} />
          </a>
          {usda.state === "app" || usda.state === "unreadable" ? (
            <button
              type="button"
              disabled={offline || busy}
              onClick={() => onSave({ usdaKey: null })}
              className={`${BUTTON_BASE} bg-transparent text-danger hover:bg-surface-sunk`}
            >
              {status === "removing" ? t.usda.removing : t.usda.remove}
            </button>
          ) : null}
        </div>
      </Card>

      <Card>
        <h2 className="mb-3 text-body font-bold">{t.contact.title}</h2>
        <TextField
          label={t.contact.field}
          hint={t.contact.hint}
          type="email"
          autoComplete="email"
          value={contact}
          onChange={setContact}
          problem={problems.contact}
        />
      </Card>

      {offline ? (
        <p className="px-1 text-footnote text-ink-secondary">{t.problems.offline}</p>
      ) : null}
      <Button
        type="submit"
        full
        busy={status === "saving" ? t.saving : false}
        disabled={offline || busy}
      >
        {status === "saved" ? t.saved : t.save}
      </Button>
    </form>
  );
}
