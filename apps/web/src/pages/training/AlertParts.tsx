import { BellRing } from "lucide-react";
import { strings } from "../../strings";
import { Button } from "../../ui/Button";

// Alerts on a locked phone (plan §8.1, T3.33): the one-time offer drawn
// beside a timer's set-up and on the rest band, and the line a running timer
// or rest shows when its alert could not be set.

const a = strings.alerts;

/** What a screen is given to draw the offer: shown once, until either is pressed. */
export type AlertOffer = { onTurnOn: () => void; onNotNow: () => void };

/** Why a running timer or rest has no alert on a locked phone. */
export type NoAlert = "offline" | "failed";

/** The offer, once: the same switch as Training settings', from where it is needed. */
export function AlertOfferCard({
  offer,
  compact = false,
}: {
  offer: AlertOffer;
  compact?: boolean;
}) {
  return (
    <section
      aria-label={a.offer.title}
      className={compact ? "border-t border-rule pt-2 pb-1" : "rounded-md bg-surface p-4"}
    >
      <div className="flex items-start gap-2">
        <BellRing aria-hidden="true" size={18} className="mt-0.5 flex-none text-accent" />
        <div className="min-w-0 flex-1">
          <p className="text-subhead font-semibold">{a.offer.title}</p>
          {compact ? null : <p className="mt-1 text-footnote text-ink-secondary">{a.offer.body}</p>}
          <div className="mt-1 flex flex-wrap gap-2">
            <Button variant="secondary" onClick={offer.onTurnOn}>
              {a.offer.turnOn}
            </Button>
            <Button variant="plain" onClick={offer.onNotNow}>
              {a.offer.notNow}
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}

/** The line under a running timer or on the rest band when its alert was not set. */
export function NoAlertLine({ why }: { why: NoAlert }) {
  return <p className="text-footnote text-ink-secondary">{a.noAlert[why]}</p>;
}
