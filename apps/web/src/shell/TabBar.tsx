import { strings } from "../strings";
import { AppLink, type Target } from "../ui/AppLink";
import {
  PLACE_ICONS,
  PLACES,
  type Place,
  type TabPlace,
  TRAINING_ICON,
  TRAINING_PLACES,
  TRENDS_ICON,
  TRENDS_PLACES,
} from "./nav";

const t = strings.shell;

/** The round accent Log button, 48 px across, with an on-accent "+". */
const LOG_DOT = "transition-ff grid size-[48px] place-items-center rounded-pill text-on-accent";

/**
 * The five places along the bottom, on the card colour with a hairline above
 * (apps/web/DESIGN.md, Navigation). The current place is in the accent; the
 * others in secondary ink. Log is the round accent button.
 */
export function TabBar({
  place,
  links,
  trends,
  training,
  food = true,
}: {
  place: TabPlace;
  links: Record<Place, Target>;
  /**
   * Phase 2's bar (decision 6): Trends in Goals' place, leading here. The app
   * draws it since T2.20; a Phase 1 mock screen drawn without it keeps the
   * bar it was approved with.
   */
  trends?: Target;
  /**
   * The other placement of Phase 3's decision 4 (feature spec §39): Training
   * in Foods' place, leading here, beside Trends. Mock screens only (T3.9).
   */
  training?: Target;
  /** False for a member who does not track food: the Log button is "Log", not "Log food". */
  food?: boolean;
}) {
  const places: readonly TabPlace[] = training ? TRAINING_PLACES : trends ? TRENDS_PLACES : PLACES;
  const linkOf = (item: TabPlace): Target =>
    item === "trends"
      ? (trends ?? links.goals)
      : item === "training"
        ? (training ?? links.foods)
        : links[item];
  return (
    <nav
      aria-label={t.mainNavigation}
      className="fixed inset-x-0 bottom-0 z-10 h-tab-bar border-t border-rule bg-surface pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="mx-auto grid h-[56px] max-w-[640px] grid-cols-5 px-2">
        {places.map((item) => {
          const Icon =
            item === "trends"
              ? TRENDS_ICON
              : item === "training"
                ? TRAINING_ICON
                : PLACE_ICONS[item];
          // With Goals under More, a Goals screen is inside More; with Training in
          // Foods' place, a Foods screen is too; with Foods in its own place, a
          // Training screen is.
          const current =
            item === place ||
            ((trends !== undefined || training !== undefined) &&
              place === "goals" &&
              item === "more") ||
            (training !== undefined && place === "foods" && item === "more") ||
            (training === undefined && place === "training" && item === "more");
          if (item === "log") {
            return (
              <li key={item} className="grid place-items-center">
                <AppLink
                  link={linkOf(item)}
                  aria-label={food ? t.places.log : t.logNoFood}
                  aria-current={current ? "page" : undefined}
                  className="grid min-h-touch min-w-touch place-items-center"
                >
                  <span className={`${LOG_DOT} ${current ? "bg-accent-press" : "bg-accent"}`}>
                    <Icon aria-hidden="true" size={26} strokeWidth={2.25} />
                  </span>
                </AppLink>
              </li>
            );
          }
          return (
            <li key={item} className="grid">
              <AppLink
                link={linkOf(item)}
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
