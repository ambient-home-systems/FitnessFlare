import { strings } from "../strings";
import { AppLink, type Target } from "../ui/AppLink";
import { PLACE_ICONS, PLACES, type Place } from "./nav";

const t = strings.shell;

/** The round accent Log button, 48 px across, with an on-accent "+". */
const LOG_DOT = "transition-ff grid size-[48px] place-items-center rounded-pill text-on-accent";

/**
 * The five places along the bottom, on the card colour with a hairline above
 * (apps/web/DESIGN.md, Navigation). The current place is in the accent; the
 * others in secondary ink. Log is the round accent button, and is shown
 * unavailable on a profile that is read only.
 */
export function TabBar({
  place,
  links,
  logDisabled = false,
}: {
  place: Place;
  links: Record<Place, Target>;
  logDisabled?: boolean;
}) {
  return (
    <nav
      aria-label={t.mainNavigation}
      className="fixed inset-x-0 bottom-0 z-10 h-tab-bar border-t border-rule bg-surface pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="mx-auto grid h-[56px] max-w-[640px] grid-cols-5 px-2">
        {PLACES.map((item) => {
          const Icon = PLACE_ICONS[item];
          const current = item === place;
          if (item === "log") {
            return (
              <li key={item} className="grid place-items-center">
                {logDisabled ? (
                  <button
                    type="button"
                    disabled
                    aria-label={t.logReadOnly}
                    className="grid min-h-touch min-w-touch place-items-center"
                  >
                    <span className="grid size-[48px] place-items-center rounded-pill bg-surface-sunk text-ink-secondary">
                      <Icon aria-hidden="true" size={26} strokeWidth={2.25} />
                    </span>
                  </button>
                ) : (
                  <AppLink
                    link={links[item]}
                    aria-label={t.places.log}
                    aria-current={current ? "page" : undefined}
                    className="grid min-h-touch min-w-touch place-items-center"
                  >
                    <span className={`${LOG_DOT} ${current ? "bg-accent-press" : "bg-accent"}`}>
                      <Icon aria-hidden="true" size={26} strokeWidth={2.25} />
                    </span>
                  </AppLink>
                )}
              </li>
            );
          }
          return (
            <li key={item} className="grid">
              <AppLink
                link={links[item]}
                aria-current={current ? "page" : undefined}
                className={`transition-ff flex min-h-touch flex-col items-center justify-center gap-0.5 text-caption font-semibold no-underline ${
                  current ? "text-accent" : "text-ink-secondary"
                }`}
              >
                <Icon aria-hidden="true" size={24} />
                <span>{t.places[item]}</span>
              </AppLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
