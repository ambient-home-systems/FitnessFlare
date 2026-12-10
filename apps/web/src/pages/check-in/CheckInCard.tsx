import { ChevronRight, ClipboardList, Settings2, TriangleAlert } from "lucide-react";
import { strings } from "../../strings";
import { AppLink, type Target } from "../../ui/AppLink";
import { Button } from "../../ui/Button";
import { Card, Rows } from "../../ui/Card";
import { weightText } from "../today/BreakdownSheet";
import { hasSomething, rowsOf, rowValue } from "./format";
import type { CheckInDay, CheckInThing } from "./types";

const t = strings.checkIn;

const rowClass =
  "transition-ff flex min-h-touch w-full items-center gap-3 py-3 text-left hover:bg-surface-sunk disabled:cursor-not-allowed disabled:opacity-40";

/** One thing's row: its name, and what the day holds or the way to add it. */
function CheckInRow({
  day,
  thing,
  offline,
  onOpen,
}: {
  day: CheckInDay;
  thing: CheckInThing;
  offline: boolean;
  onOpen: (thing: CheckInThing) => void;
}) {
  const name = t.things[thing];
  const value = rowValue(day, thing);
  const future = day.date > day.today;
  const last = thing === "weight" && value === null ? day.weight.last : null;

  if (value === null && future) {
    // A day to come: the row is shown with nothing to add (§20.1).
    return (
      <div className="flex min-h-touch items-center gap-3 py-3">
        <span className="flex-1 text-body">{name}</span>
        <span className="text-subhead text-ink-secondary">{t.dash}</span>
      </div>
    );
  }

  const addWords = thing === "fasting" ? t.card.startFast : t.card.add;
  return (
    <button
      type="button"
      disabled={value === null && offline}
      aria-describedby={value === null && offline ? "check-in-needs-connection" : undefined}
      onClick={() => onOpen(thing)}
      className={rowClass}
    >
      <span className="min-w-0 flex-1">
        <span className="block text-body">{name}</span>
        {last ? (
          <span className="block text-footnote text-ink-secondary">
            {t.card.last(weightText(last.kg, day.units.weight), strings.today.shortDay(last.date))}
          </span>
        ) : null}
      </span>
      {value === null ? (
        <span className="flex-none font-semibold text-accent">
          <span aria-hidden="true">{addWords}</span>
          <span className="sr-only">{thing === "fasting" ? addWords : t.card.addLabel(name)}</span>
        </span>
      ) : (
        <span className="min-w-0 text-right text-subhead text-ink">{value}</span>
      )}
      <ChevronRight aria-hidden="true" size={20} className="flex-none text-ink-secondary" />
    </button>
  );
}

/**
 * Check-in on Today (feature spec §20): a card under Water and above
 * Nutrients, one row per thing the member has turned on, words and a
 * number, no chart. Every value is plain ink: a record, not advice (§18.4).
 *
 * In the other placement (§19), the Check-in screen draws the same card
 * for the day, untitled, since the screen's own title names it.
 */
export function CheckInCard({
  day,
  offline,
  titled = true,
  setUp,
  onOpen,
  onRetry,
}: {
  /** The day's Check-in; it arrives apart from the rest of Today and fails alone. */
  day: CheckInDay | "failed";
  offline: boolean;
  titled?: boolean;
  /** What to show, under More. */
  setUp: Target;
  onOpen: (thing: CheckInThing) => void;
  onRetry: () => void;
}) {
  const heading = titled ? <h2 className="px-4 pt-4 text-body font-bold">{t.title}</h2> : null;

  if (day === "failed") {
    return (
      <Card flush label={titled ? undefined : t.title}>
        {heading}
        <div role="alert" className="flex items-start gap-3 px-4 pt-3">
          <TriangleAlert aria-hidden="true" size={22} className="mt-0.5 flex-none text-warn" />
          <p className="text-subhead">{t.card.failed}</p>
        </div>
        <div className="p-4">
          <Button variant="secondary" full onClick={onRetry}>
            {strings.common.tryAgain}
          </Button>
        </div>
      </Card>
    );
  }

  const rows = rowsOf(day);
  const future = day.date > day.today;
  return (
    <Card flush label={titled ? undefined : t.title}>
      {heading}
      {rows.length === 0 ? (
        <p className="px-4 pt-2 text-subhead text-ink-secondary">{t.card.allOff}</p>
      ) : (
        <Rows>
          {rows.map((thing) => (
            <li key={thing}>
              <CheckInRow day={day} thing={thing} offline={offline} onOpen={onOpen} />
            </li>
          ))}
        </Rows>
      )}
      {future && rows.length > 0 ? (
        <p className="px-4 pt-1 text-footnote text-ink-secondary">{t.card.future}</p>
      ) : null}
      {offline && !future ? (
        <p id="check-in-needs-connection" className="px-4 pt-1 text-footnote text-ink-secondary">
          {t.card.needsConnection}
        </p>
      ) : null}
      <div className="px-4 pb-2">
        <AppLink
          link={setUp}
          className="transition-ff inline-flex min-h-touch items-center gap-2 font-semibold no-underline"
        >
          <Settings2 aria-hidden="true" size={20} />
          <span>{t.card.setUp}</span>
        </AppLink>
      </div>
    </Card>
  );
}

/**
 * The other placement's one row on Today (§19): Check-in, how much of what
 * is turned on has something on the day, and the way to the day's screen.
 */
export function CheckInLinkCard({ day, link }: { day: CheckInDay | "failed"; link: Target }) {
  const rows = day === "failed" ? [] : rowsOf(day);
  const logged = day === "failed" ? 0 : rows.filter((thing) => hasSomething(day, thing)).length;
  return (
    <Card flush label={t.row.label}>
      <AppLink
        link={link}
        className="transition-ff flex min-h-touch items-center gap-3 px-4 py-3 text-ink no-underline hover:bg-surface-sunk"
      >
        <ClipboardList aria-hidden="true" size={22} className="flex-none text-accent" />
        <span className="flex-1 text-body font-bold">{t.row.label}</span>
        <span className="text-subhead text-ink-secondary">
          {day === "failed" ? t.card.failed : t.row.summary(logged, rows.length)}
        </span>
        <ChevronRight aria-hidden="true" size={20} className="flex-none text-ink-secondary" />
      </AppLink>
    </Card>
  );
}
