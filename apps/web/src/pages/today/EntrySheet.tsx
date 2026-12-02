import { type FormEvent, useState } from "react";
import { strings } from "../../strings";
import { AppLink, type Target } from "../../ui/AppLink";
import { Button } from "../../ui/Button";
import { FIELD, FieldProblem } from "../../ui/Field";
import { Notice } from "../../ui/Notice";
import { Select } from "../../ui/Select";
import { Sheet } from "../../ui/Sheet";
import { energyAmount, measureName, nutrientAmount } from "./format";
import { amountsOf, measureFromKey, measureKey, measuresFor } from "./reading";
import { type DiaryEntry, MACROS, type Measure, type TodayUnits } from "./types";

const t = strings.today.entry;

/** The largest amount an entry takes, in the food's basis (feature spec §1.6). */
const MOST = 100_000;

/** What a change to an entry sends. */
export type EntryChange = {
  quantity: number;
  measure: Measure;
  mealId: string;
  note: string | null;
};

/** Where the entry sheet stands: the state of its last save. */
export type EntrySheetStatus = "ready" | "saving" | "failed" | "conflict";

/**
 * An entry already logged (feature spec §3.5): its food and nutrients, and
 * the amount, unit, meal and note to change. The numbers come from the
 * entry's own snapshot as the amount is typed. Delete removes it at once;
 * the screen then offers Undo.
 */
export function EntrySheet({
  entry,
  mealId,
  meals,
  units,
  status,
  confirmDiscard = false,
  offline,
  foodLink,
  onSave,
  onDelete,
  onClose,
  onAskDiscard,
  onKeepEditing,
}: {
  entry: DiaryEntry;
  mealId: string;
  meals: { id: string; name: string }[];
  units: TodayUnits;
  status: EntrySheetStatus;
  /** The sheet was asked to close with changes unsaved: it asks first. */
  confirmDiscard?: boolean;
  offline: boolean;
  /** The food, when it still exists and the member can see it. */
  foodLink: Target | null;
  onSave: (change: EntryChange) => void;
  onDelete: () => void;
  /** Closes the sheet, dropping what was typed. */
  onClose: () => void;
  /** Asked to close with changes unsaved: the page shows the question (`confirmDiscard`). */
  onAskDiscard?: () => void;
  onKeepEditing: () => void;
}) {
  const food = entry.food;
  const [quantity, setQuantity] = useState(String(entry.quantity));
  const [measure, setMeasure] = useState(measureKey(entry.measure));
  const [meal, setMeal] = useState(mealId);
  const [note, setNote] = useState(entry.note ?? "");
  const [tried, setTried] = useState(false);

  const number = Number(quantity.replace(",", "."));
  const problem =
    !(number > 0) || quantity.trim() === "" ? t.tooSmall : number > MOST ? t.tooLarge : null;
  const shownProblem = tried || quantity !== String(entry.quantity) ? problem : null;
  const chosen = measureFromKey(measure, food);
  const amounts = problem ? {} : amountsOf(food, number, chosen);
  const busy = status === "saving";
  const writeOff = offline || busy;
  const changed =
    quantity !== String(entry.quantity) ||
    measure !== measureKey(entry.measure) ||
    meal !== mealId ||
    note !== (entry.note ?? "");
  const close = () => (changed && onAskDiscard && !confirmDiscard ? onAskDiscard() : onClose());

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (problem) return;
    onSave({ quantity: number, measure: chosen, mealId: meal, note: note.trim() || null });
  };

  return (
    <Sheet open onClose={close} title={food.name}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4 px-4">
        {food.brand ? <p className="-mt-2 text-subhead text-ink-secondary">{food.brand}</p> : null}

        {confirmDiscard ? (
          <div
            role="alertdialog"
            aria-labelledby="discard-title"
            className="rounded-md bg-surface-sunk p-4"
          >
            <h3 id="discard-title" className="text-body font-bold">
              {t.discard.title}
            </h3>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="primary" onClick={onKeepEditing}>
                {t.discard.keep}
              </Button>
              <Button variant="secondary" onClick={onClose}>
                {t.discard.discard}
              </Button>
            </div>
          </div>
        ) : null}

        {status === "failed" ? <Notice problem>{t.failed}</Notice> : null}
        {status === "conflict" ? <Notice problem>{t.conflict}</Notice> : null}

        <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3">
          <div>
            <label htmlFor="entry-amount" className="mb-1 block text-subhead font-semibold">
              {t.amount}
            </label>
            <input
              id="entry-amount"
              inputMode="decimal"
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              aria-invalid={shownProblem ? true : undefined}
              aria-describedby={shownProblem ? "entry-amount-problem" : undefined}
              className={FIELD}
            />
          </div>
          <Select
            label={t.unit}
            value={measure}
            onChange={setMeasure}
            options={measuresFor(food).map((m) => ({
              value: measureKey(m),
              label: measureName(food, m),
            }))}
          />
        </div>
        {shownProblem ? (
          <div className="-mt-2">
            <FieldProblem id="entry-amount-problem">{shownProblem}</FieldProblem>
          </div>
        ) : null}

        <section aria-labelledby="entry-comes-to">
          <h3 id="entry-comes-to" className="text-subhead font-semibold">
            {t.comesTo}
          </h3>
          <dl
            className="mt-2 grid grid-cols-4 gap-2 rounded-md bg-surface-sunk p-3"
            aria-live="polite"
          >
            <div>
              <dt className="text-footnote text-ink-secondary">{strings.nutrients.energy}</dt>
              <dd className="text-subhead font-semibold">
                {amounts.energy === undefined
                  ? strings.today.unknown
                  : energyAmount(amounts.energy, units.energy)}
              </dd>
            </div>
            {MACROS.map((key) => (
              <div key={key}>
                <dt className="text-footnote text-ink-secondary">{strings.nutrients[key]}</dt>
                <dd className="text-subhead font-semibold">
                  {amounts[key] === undefined
                    ? strings.today.unknown
                    : nutrientAmount(amounts[key], "g", units.energy)}
                </dd>
              </div>
            ))}
          </dl>
          {foodLink ? (
            <AppLink
              link={foodLink}
              className="mt-1 inline-flex min-h-touch items-center font-semibold"
            >
              {t.openFood}
            </AppLink>
          ) : null}
        </section>

        <Select
          label={t.meal}
          value={meal}
          onChange={setMeal}
          options={meals.map((m) => ({ value: m.id, label: m.name }))}
        />

        <div>
          <label htmlFor="entry-note" className="mb-1 block text-subhead font-semibold">
            {t.note}
          </label>
          <textarea
            id="entry-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            rows={2}
            aria-describedby="entry-note-hint"
            className={`${FIELD} py-2`}
          />
          <p id="entry-note-hint" className="mt-1 text-footnote text-ink-secondary">
            {t.noteHint}
          </p>
        </div>

        {offline ? <p className="text-footnote text-ink-secondary">{t.needsConnection}</p> : null}
        <div className="flex flex-col gap-2">
          <Button type="submit" full busy={busy ? t.saving : false} disabled={offline}>
            {t.save}
          </Button>
          <Button variant="danger" full disabled={writeOff} onClick={onDelete}>
            {t.delete}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
