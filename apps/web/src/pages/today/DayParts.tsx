import type { LocalDate } from "@fitnessflare/schema";
import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { type FormEvent, useState } from "react";
import { strings } from "../../strings";
import { AppLink, type Target } from "../../ui/AppLink";
import { Button } from "../../ui/Button";
import { FIELD } from "../../ui/Field";
import { Notice } from "../../ui/Notice";
import { Sheet } from "../../ui/Sheet";
import { energyAmount } from "./format";
import type { EnergyUnit } from "./types";

const t = strings.today;

/**
 * The date beside Today's title (feature spec §3.1): chevrons that step a
 * day, and the date, which opens the iPhone's own date picker. On any day
 * but today, "Today" leads back.
 */
export function DateStepper({
  date,
  isToday,
  links,
  onPick,
}: {
  date: LocalDate;
  isToday: boolean;
  links: { previous: Target; next: Target; today: Target };
  onPick: (date: LocalDate) => void;
}) {
  const shown = t.shortDay(date);
  return (
    <div className="flex items-center">
      {isToday ? null : (
        <AppLink
          link={links.today}
          aria-label={t.backToTodayLabel}
          className="inline-flex min-h-touch items-center px-2 text-subhead font-semibold no-underline"
        >
          {t.backToToday}
        </AppLink>
      )}
      <AppLink
        link={links.previous}
        aria-label={t.previousDay}
        className="grid min-h-touch min-w-touch place-items-center text-ink-secondary"
      >
        <ChevronLeft aria-hidden="true" size={24} />
      </AppLink>
      {/* The date input lies over the words, unseen, so a tap opens the phone's own picker. */}
      <label className="relative inline-flex min-h-touch items-center text-subhead font-semibold whitespace-nowrap text-ink-secondary">
        <span aria-hidden="true">{shown}</span>
        <input
          type="date"
          value={date}
          aria-label={t.chooseDay(t.longDay(date))}
          onChange={(event) => {
            if (event.target.value) onPick(event.target.value);
          }}
          className="absolute inset-0 min-h-touch w-full cursor-pointer opacity-0"
        />
      </label>
      <AppLink
        link={links.next}
        aria-label={t.nextDay}
        className="grid min-h-touch min-w-touch place-items-center text-ink-secondary"
      >
        <ChevronRight aria-hidden="true" size={24} />
      </AppLink>
    </div>
  );
}

/** What was just removed or added, offered back for five seconds, the tab bar's height up. */
export function UndoBand({ message, onUndo }: { message: string; onUndo: () => void }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--ff-tab-bar-height)+12px)] z-20 px-3">
      <div
        role="status"
        className="pointer-events-auto mx-auto flex max-w-[616px] items-center gap-3 rounded-md bg-surface py-1 pr-1 pl-4 shadow-overlay"
      >
        <p className="min-w-0 flex-1 text-subhead">{message}</p>
        <button
          type="button"
          onClick={onUndo}
          className="transition-ff inline-flex min-h-touch items-center rounded-sm px-3 font-semibold text-accent hover:bg-surface-sunk"
        >
          {t.undo.action}
        </button>
      </div>
    </div>
  );
}

/** A meal of the day being copied from: its name, entries and energy. */
export type CopyMeal = { id: string; name: string; entries: number; energy: number };

/**
 * Copy from another day (feature spec §3.8): the day, yesterday first, and
 * which of its meals. Copying adds and never replaces; water stays.
 */
export function CopyDaySheet({
  from,
  meals,
  unit,
  status,
  offline,
  onFrom,
  onCopy,
  onClose,
}: {
  from: LocalDate;
  /** The meals logged on that day, or "loading" while they arrive. */
  meals: CopyMeal[] | "loading";
  unit: EnergyUnit;
  status: "ready" | "copying" | "failed";
  offline: boolean;
  onFrom: (date: LocalDate) => void;
  onCopy: (mealIds: string[]) => void;
  onClose: () => void;
}) {
  const [chosen, setChosen] = useState<string[] | null>(null);
  const list = meals === "loading" ? [] : meals;
  const picked = chosen ?? list.map((meal) => meal.id);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onCopy(picked);
  };
  return (
    <Sheet open onClose={onClose} title={t.copy.title}>
      <form onSubmit={submit} className="flex flex-col gap-4 px-4">
        <p className="text-subhead text-ink-secondary">{t.copy.intro}</p>
        <div>
          <label htmlFor="copy-from" className="mb-1 block text-subhead font-semibold">
            {t.copy.from}
          </label>
          <input
            id="copy-from"
            type="date"
            value={from}
            onChange={(event) => {
              if (event.target.value) onFrom(event.target.value);
            }}
            className={FIELD}
          />
        </div>
        <fieldset>
          <legend className="mb-1 text-subhead font-semibold">{t.copy.meals}</legend>
          {meals === "loading" ? (
            <p className="text-subhead text-ink-secondary">{strings.common.loading}</p>
          ) : list.length === 0 ? (
            <p className="text-subhead text-ink-secondary">{t.copy.empty}</p>
          ) : (
            <ul className="rounded-md bg-surface-sunk [&>li+li]:border-t [&>li+li]:border-rule">
              {list.map((meal) => (
                <li key={meal.id}>
                  <label className="flex min-h-touch items-center gap-3 px-3 py-2">
                    <input
                      type="checkbox"
                      checked={picked.includes(meal.id)}
                      onChange={(event) =>
                        setChosen(
                          event.target.checked
                            ? [...picked, meal.id]
                            : picked.filter((id) => id !== meal.id),
                        )
                      }
                      className="peer sr-only"
                    />
                    <span
                      aria-hidden="true"
                      className="grid size-6 flex-none place-items-center rounded-sm border border-rule-strong bg-surface text-on-accent peer-checked:border-accent peer-checked:bg-accent peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus"
                    >
                      {picked.includes(meal.id) ? <Check size={16} strokeWidth={3} /> : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-body">{meal.name}</span>
                      <span className="block text-footnote text-ink-secondary">
                        {t.copy.mealRow(meal.entries, energyAmount(meal.energy, unit))}
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </fieldset>
        {status === "failed" ? <Notice problem>{t.copy.failed}</Notice> : null}
        {offline ? (
          <p className="text-footnote text-ink-secondary">{t.actions.copyNeedsConnection}</p>
        ) : null}
        <Button
          type="submit"
          full
          busy={status === "copying" ? t.copy.copying : false}
          disabled={offline || picked.length === 0}
        >
          {t.copy.copy}
        </Button>
      </form>
    </Sheet>
  );
}
