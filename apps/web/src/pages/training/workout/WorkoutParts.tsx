import { CloudOff, LoaderCircle, LogIn, Trophy } from "lucide-react";
import type { ReactNode } from "react";
import { strings } from "../../../strings";
import { Notice } from "../../../ui/Notice";
import { Sheet } from "../../../ui/Sheet";
import type { RecordKindShown, SyncState } from "./types";

const t = strings.workout;

/**
 * The one quiet line of a workout the server does not have yet (§53.2), in
 * the same words wherever the workout appears. Never red, never a warning
 * sign: a workout on the phone is safe. A refused one takes the notice style
 * of "Could not save", with what the member can do.
 */
export function SyncLine({
  sync,
  compact = false,
  action,
}: {
  sync: SyncState;
  /** On a row in a list: the words alone, without the refused notice's box. */
  compact?: boolean;
  /** For a refused workout on its own screen: "Discard". */
  action?: ReactNode;
}) {
  switch (sync.kind) {
    case "sent":
      return null;
    case "refused":
      return compact ? (
        <p className="text-footnote font-semibold text-ink">{t.sync.refused[sync.reason]}</p>
      ) : (
        <Notice problem action={action}>
          {t.sync.refused[sync.reason]} {t.sync.refusedHelp}
        </Notice>
      );
    default: {
      const icon =
        sync.kind === "sending" ? (
          <LoaderCircle aria-hidden="true" size={16} className="animate-spin" />
        ) : sync.kind === "signIn" ? (
          <LogIn aria-hidden="true" size={16} />
        ) : (
          <CloudOff aria-hidden="true" size={16} />
        );
      return (
        <p role="status" className="flex items-start gap-1.5 text-footnote text-ink-secondary">
          <span className="mt-0.5 flex-none">{icon}</span>
          <span>{t.sync[sync.kind]}</span>
        </p>
      );
    }
  }
}

/** "Record", said once and quietly, with what it is a record of under it (§47, §38.4). */
export function RecordMark({ kind }: { kind: RecordKindShown }) {
  return (
    <p className="flex items-start gap-1.5 text-footnote">
      <Trophy aria-hidden="true" size={16} className="mt-0.5 flex-none text-accent" />
      <span>
        <span className="font-semibold">{t.record.word}</span>
        <span className="text-ink-secondary"> · {t.record.of[kind]}</span>
      </span>
    </p>
  );
}

/** An action in a menu sheet. */
export type MenuAction = {
  label: string;
  onPress: () => void;
  danger?: boolean;
  /** Why it cannot be done here, shown under it, which turns it off. */
  unavailable?: string;
};

/** A sheet of actions, one a row, as the card's and the set's menus are (§43.1, §43.2). */
export function MenuSheet({
  title,
  actions,
  onClose,
}: {
  title: string;
  actions: MenuAction[];
  onClose: () => void;
}) {
  return (
    <Sheet open title={title} onClose={onClose}>
      <ul className="[&>li+li]:border-t [&>li+li]:border-rule [&>li]:ml-4">
        {actions.map((action) => (
          <li key={action.label}>
            <button
              type="button"
              disabled={action.unavailable !== undefined}
              onClick={action.onPress}
              className={`transition-ff flex min-h-touch w-full flex-col items-start justify-center py-2 pr-4 text-left text-body disabled:cursor-not-allowed ${
                action.danger ? "text-danger" : "text-ink"
              }`}
            >
              <span className={action.unavailable ? "opacity-40" : ""}>{action.label}</span>
              {action.unavailable ? (
                <span className="text-footnote text-ink-secondary">{action.unavailable}</span>
              ) : null}
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

/** A label and its value, in a card of facts. */
export function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-h-touch items-center justify-between gap-3 py-2">
      <dt>{label}</dt>
      <dd className="text-ink-secondary tabular-nums">{value}</dd>
    </div>
  );
}
