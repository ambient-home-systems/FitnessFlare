import type { ProfileSummary } from "@fitnessflare/schema";
import { Check } from "lucide-react";
import { useId } from "react";
import { strings } from "../strings";
import { ProfileInitial } from "../ui/ProfileInitial";
import { Sheet } from "../ui/Sheet";
import { profileAccess } from "./profileAccess";

const t = strings.shell.switcher;

const ACCESS_LINE = {
  own: t.yours,
  "can-log": t.canLog,
  "read-only": t.readOnly,
} as const;

/**
 * The profiles the member may open, in a sheet: their own first, then each
 * one shared with them, with what they may do there. Choosing one changes
 * whose day is shown, never who is signed in.
 */
export function ProfileSwitcher({
  open,
  onClose,
  profiles,
  currentId,
  onChoose,
}: {
  open: boolean;
  onClose: () => void;
  profiles: ProfileSummary[];
  currentId: string;
  onChoose: (profileId: string) => void;
}) {
  const introId = useId();
  const ordered = [...profiles].sort((a, b) => Number(b.own) - Number(a.own));
  return (
    <Sheet open={open} onClose={onClose} title={t.title} describedBy={introId}>
      <p id={introId} className="px-4 pb-3 text-subhead text-ink-secondary">
        {t.intro}
      </p>
      <ul className="mx-3 rounded-md bg-surface-sunk [&>li+li]:border-t [&>li+li]:border-rule">
        {ordered.map((profile) => {
          const current = profile.id === currentId;
          return (
            <li key={profile.id}>
              <button
                type="button"
                aria-current={current ? "true" : undefined}
                onClick={() => {
                  onChoose(profile.id);
                  onClose();
                }}
                className="transition-ff flex min-h-touch w-full items-center gap-3 px-4 py-2 text-left hover:bg-surface"
              >
                <ProfileInitial name={profile.displayName} />
                <span className="min-w-0 flex-1">
                  <span className="block text-body font-semibold">{profile.displayName}</span>
                  <span className="block text-footnote text-ink-secondary">
                    {ACCESS_LINE[profileAccess(profile)]}
                  </span>
                </span>
                {current ? (
                  <span className="flex-none text-accent">
                    <Check aria-hidden="true" size={24} />
                    <span className="sr-only">{t.showing}</span>
                  </span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}
