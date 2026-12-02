import { convert, formatAmount } from "@fitnessflare/schema";
import { Droplet, Trash2 } from "lucide-react";
import { type FormEvent, useState } from "react";
import { strings } from "../../strings";
import { Button } from "../../ui/Button";
import { Rows } from "../../ui/Card";
import { TextField } from "../../ui/Field";
import { Sheet } from "../../ui/Sheet";
import { waterAmount } from "./format";
import type { WaterContainer, WaterLog, WaterUnit } from "./types";

const t = strings.today.waterSheet;

/**
 * Another amount of water (feature spec §3.6): the containers past the
 * first three, then one field in the member's water unit. Opened again on an
 * entry, it changes that entry's amount.
 */
export function WaterAmountSheet({
  unit,
  more,
  editing,
  busy,
  offline,
  onAdd,
  onAddContainer,
  onClose,
}: {
  unit: WaterUnit;
  /** The containers past the first three. */
  more: WaterContainer[];
  /** An entry being changed, in millilitres; the sheet then saves in place of adding. */
  editing?: number;
  busy: boolean;
  offline: boolean;
  /** The amount typed, in millilitres. */
  onAdd: (ml: number) => void;
  onAddContainer: (container: WaterContainer) => void;
  onClose: () => void;
}) {
  const [value, setValue] = useState(
    editing === undefined ? "" : formatAmount(convert(editing, "ml", unit), unit),
  );
  const [tried, setTried] = useState(false);
  const number = Number(value.replace(",", "."));
  const problem = tried && !(number > 0) ? t.tooSmall : undefined;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (number > 0) onAdd(convert(number, unit, "ml"));
  };
  return (
    <Sheet open onClose={onClose} title={editing === undefined ? t.title : t.editTitle}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4 px-4">
        {more.length > 0 && editing === undefined ? (
          <section aria-labelledby="water-more">
            <h3 id="water-more" className="text-subhead font-semibold">
              {t.containers}
            </h3>
            <div className="mt-2 flex flex-wrap gap-2">
              {more.map((container) => {
                const size = waterAmount(container.sizeMl, unit);
                return (
                  <button
                    key={container.id}
                    type="button"
                    disabled={offline}
                    onClick={() => onAddContainer(container)}
                    className="transition-ff inline-flex min-h-touch items-center gap-1.5 rounded-pill border border-rule-strong px-3 text-subhead font-semibold text-accent hover:bg-surface-sunk disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Droplet aria-hidden="true" size={18} />
                    <span className="sr-only">{strings.today.water.addPrefix}</span>
                    <span>{strings.today.water.add(container.name, size)}</span>
                  </button>
                );
              })}
            </div>
          </section>
        ) : null}
        <TextField
          label={t.amount(strings.units[unit])}
          inputMode="decimal"
          value={value}
          onChange={setValue}
          problem={problem}
        />
        {offline ? (
          <p className="text-footnote text-ink-secondary">{strings.today.water.needsConnection}</p>
        ) : null}
        <Button type="submit" full busy={busy ? t.adding : false} disabled={offline}>
          {editing === undefined ? t.add : t.save}
        </Button>
      </form>
    </Sheet>
  );
}

/** The day's water (feature spec §3.6): each entry with its time, amount and container, to change or delete. */
export function WaterEntriesSheet({
  entries,
  unit,
  timeZone,
  offline,
  onChange,
  onDelete,
  onClose,
}: {
  entries: WaterLog[];
  unit: WaterUnit;
  timeZone: string;
  offline: boolean;
  onChange: (id: string) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}) {
  return (
    <Sheet open onClose={onClose} title={strings.today.water.entries}>
      {entries.length === 0 ? (
        <p className="px-4 text-subhead text-ink-secondary">{t.none}</p>
      ) : (
        <Rows>
          {entries.map((entry) => {
            const time = strings.today.time(entry.loggedAt, timeZone);
            const amount = waterAmount(entry.amountMl, unit);
            return (
              <li key={entry.id} className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={offline}
                  onClick={() => onChange(entry.id)}
                  className="transition-ff flex min-h-touch min-w-0 flex-1 items-center gap-3 py-3 text-left hover:bg-surface-sunk disabled:cursor-not-allowed"
                >
                  <span className="w-12 flex-none text-subhead text-ink-secondary">{time}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-body">{amount}</span>
                    <span className="block text-footnote text-ink-secondary">
                      {entry.container ?? t.plain}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  disabled={offline}
                  onClick={() => onDelete(entry.id)}
                  aria-label={t.deleteLabel(time, amount)}
                  className="transition-ff grid min-h-touch min-w-touch flex-none place-items-center rounded-sm text-danger hover:bg-surface-sunk disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Trash2 aria-hidden="true" size={20} />
                </button>
              </li>
            );
          })}
        </Rows>
      )}
      {offline ? (
        <p className="px-4 pt-2 text-footnote text-ink-secondary">
          {strings.today.water.needsConnection}
        </p>
      ) : null}
    </Sheet>
  );
}
