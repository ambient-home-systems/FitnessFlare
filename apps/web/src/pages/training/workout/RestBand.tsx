import { BellOff } from "lucide-react";
import { strings } from "../../../strings";
import { type AlertOffer, AlertOfferCard, type NoAlert, NoAlertLine } from "../AlertParts";
import { clockText, secondsBetween } from "./format";
import type { RestView } from "./types";

const t = strings.workout.rest;

/**
 * The rest timer's band (§44), above the foot, the tab bar's height up. It is
 * worked out from the clock each time it is drawn: the time left, or, once
 * the rest is over, the time since, quietly. It stays while the member
 * scrolls, types or opens a sheet.
 */
export function RestBand({
  rest,
  now,
  sound,
  onLess,
  onMore,
  onSkip,
  alertOffer,
  noAlert,
}: {
  rest: RestView;
  now: string;
  /** Timers sound (§54); when they do not, the band says so with its icon. */
  sound: boolean;
  onLess: () => void;
  onMore: () => void;
  onSkip: () => void;
  /** Alerts on a locked phone (T3.33): offered once, on the first rest. */
  alertOffer?: AlertOffer;
  /** Why a locked phone gives this rest no alert, when it does not. */
  noAlert?: NoAlert;
}) {
  const left = secondsBetween(now, rest.endsAt);
  const over = left <= 0;
  const button =
    "transition-ff inline-flex min-h-touch min-w-touch items-center justify-center rounded-sm px-2 text-subhead font-semibold text-accent hover:bg-surface-sunk";
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--ff-tab-bar-height)+12px)] z-20 px-3">
      <section
        aria-label={t.label}
        className="pointer-events-auto mx-auto max-w-[616px] rounded-md bg-surface py-1 pr-1 pl-4 shadow-overlay"
      >
        <div className="flex items-center gap-2">
          <p role="timer" className="min-w-0 flex-1">
            {over ? (
              <>
                <span className="block text-body font-bold">{t.over}</span>
                <span className="block text-footnote text-ink-secondary tabular-nums">
                  {t.since(clockText(-left))}
                </span>
              </>
            ) : (
              <>
                <span className="sr-only">{t.left} </span>
                <span className="text-title1 font-extrabold tabular-nums">{clockText(left)}</span>
              </>
            )}
          </p>
          {sound ? null : (
            <span className="flex-none text-ink-secondary">
              <BellOff aria-hidden="true" size={18} />
              <span className="sr-only">{t.silent}</span>
            </span>
          )}
          {over ? null : (
            <>
              <button type="button" onClick={onLess} aria-label={t.lessSpoken} className={button}>
                {t.less}
              </button>
              <button type="button" onClick={onMore} aria-label={t.moreSpoken} className={button}>
                {t.more}
              </button>
            </>
          )}
          <button type="button" onClick={onSkip} className={button}>
            {over ? t.dismiss : t.skip}
          </button>
        </div>
        {rest.endedUnseen ? (
          <p className="pr-3 pb-2 text-footnote text-ink-secondary">{t.locked}</p>
        ) : null}
        {noAlert && !over ? (
          <div className="pr-3 pb-2">
            <NoAlertLine why={noAlert} />
          </div>
        ) : null}
        {alertOffer ? (
          <div className="pr-3">
            <AlertOfferCard offer={alertOffer} compact />
          </div>
        ) : null}
      </section>
    </div>
  );
}
