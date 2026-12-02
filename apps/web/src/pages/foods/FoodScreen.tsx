import {
  type BuiltInNutrientKey,
  countedName,
  formatAmount,
  NUTRIENTS,
} from "@fitnessflare/schema";
import { Copy, Pencil, Plus, Star, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { strings } from "../../strings";
import { AppLink, type Target } from "../../ui/AppLink";
import { BUTTON_BASE, BUTTON_VARIANTS, Button } from "../../ui/Button";
import { Card, Rows } from "../../ui/Card";
import { ScreenProblem } from "../../ui/ScreenProblem";
import { Sheet } from "../../ui/Sheet";
import { Skeleton } from "../../ui/Skeleton";
import { basisLabel } from "../log/ChoiceRow";
import { formatBarcode } from "../log/logging";
import { nutrientAmount } from "../today/format";
import type { EnergyUnit, FoodSnapshot } from "../today/types";
import type { LibraryMark } from "./types";

const t = strings.foods.item;

/** A food's or a meal's nutrients, in label order, a dash for what it does not state. */
export function NutrientList({
  amounts,
  unit,
}: {
  amounts: FoodSnapshot["nutrients"];
  unit: EnergyUnit;
}) {
  return (
    <dl className="[&>div+div]:border-t [&>div+div]:border-rule">
      {NUTRIENTS.filter(
        (n) =>
          amounts[n.key] !== undefined || ["energy", "protein", "carbs", "fat"].includes(n.key),
      ).map((n) => (
        <div key={n.key} className="flex justify-between gap-3 py-2">
          <dt className="text-subhead">{strings.nutrients[n.key as BuiltInNutrientKey]}</dt>
          <dd className="text-subhead text-ink-secondary">
            {amounts[n.key] === undefined ? (
              <>
                <span aria-hidden="true">{strings.today.unknown}</span>
                <span className="sr-only">{strings.today.unknownLabel}</span>
              </>
            ) : (
              nutrientAmount(amounts[n.key] ?? 0, n.unit, unit)
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Who sees it and who may change it, in one line under the name. */
export function markHint(mark: LibraryMark): string {
  return mark === "private" ? t.privateHint : mark === "yours" ? t.householdHint : t.sharedHint;
}

/** The actions on a food or a meal: Log and the star; Edit and Delete, or a copy of the household's. */
export function ItemActions({
  name,
  mark,
  favourite,
  offline,
  links,
  onLog,
  onStar,
  onDelete,
}: {
  name: string;
  mark: LibraryMark;
  favourite: boolean;
  offline: boolean;
  links: { edit: Target; copy: Target };
  onLog: () => void;
  onStar: () => void;
  onDelete: () => void;
}) {
  const mine = mark !== "household";
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <Button full icon={<Plus aria-hidden="true" size={20} />} onClick={onLog}>
          {t.log}
        </Button>
        <button
          type="button"
          onClick={onStar}
          disabled={offline}
          aria-pressed={favourite}
          aria-label={favourite ? strings.log.sheet.unstar(name) : strings.log.sheet.star(name)}
          className="transition-ff grid min-h-touch min-w-touch flex-none place-items-center rounded-sm border border-rule-strong text-accent hover:bg-surface-sunk disabled:opacity-40"
        >
          <Star aria-hidden="true" size={22} className={favourite ? "fill-accent" : ""} />
        </button>
      </div>
      {mine ? (
        <div className="grid grid-cols-2 gap-2">
          <AppLink link={links.edit} className={`${BUTTON_BASE} ${BUTTON_VARIANTS.secondary}`}>
            <Pencil aria-hidden="true" size={18} />
            {t.edit}
          </AppLink>
          <button
            type="button"
            disabled={offline}
            onClick={onDelete}
            className={`${BUTTON_BASE} border border-rule-strong bg-transparent text-danger hover:bg-surface-sunk`}
          >
            <Trash2 aria-hidden="true" size={18} />
            <span>{t.delete}</span>
          </button>
        </div>
      ) : (
        <>
          <AppLink
            link={links.copy}
            className={`${BUTTON_BASE} ${BUTTON_VARIANTS.secondary} w-full`}
          >
            <Copy aria-hidden="true" size={18} />
            {t.copy}
          </AppLink>
          <p className="text-footnote text-ink-secondary">{t.copyHint}</p>
        </>
      )}
      {offline ? <p className="text-footnote text-ink-secondary">{t.needsConnection}</p> : null}
    </div>
  );
}

/** Asks before deleting, and says what happens (feature spec §7). */
export function DeleteSheet({
  title,
  lines,
  busy,
  onConfirm,
  onClose,
}: {
  title: string;
  lines: string[];
  busy: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet open onClose={onClose} title={title}>
      <div className="flex flex-col gap-3 px-4">
        {lines.map((line) => (
          <p key={line} className="text-subhead">
            {line}
          </p>
        ))}
        <Button variant="danger" full busy={busy ? t.deleting : false} onClick={onConfirm}>
          {strings.foods.remove.confirm}
        </Button>
        <Button variant="secondary" full onClick={onClose} disabled={busy}>
          {strings.foods.remove.cancel}
        </Button>
      </div>
    </Sheet>
  );
}

/** While a food or a meal arrives, or in place of one that did not. */
export function ItemState({
  state,
  onRetry,
}: {
  state: "loading" | "failed" | "gone";
  onRetry: () => void;
}) {
  if (state === "loading") {
    return (
      <Card>
        <p className="sr-only">{strings.common.loading}</p>
        <div aria-hidden="true" className="flex flex-col gap-4">
          <Skeleton className="h-6 w-2/3" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      </Card>
    );
  }
  return state === "gone" ? (
    <ScreenProblem title={t.gone.title} body={t.gone.body} />
  ) : (
    <ScreenProblem title={t.loadFailed.title} body={t.loadFailed.body} onRetry={onRetry} />
  );
}

/**
 * A food, opened from the library (feature spec §7): who sees it, its
 * nutrients, portions and note, and what the member may do with it. Its log
 * sheet and the question before deleting are the page's to draw over it.
 */
export function FoodScreen({
  food,
  unit,
  offline,
  links,
  sheets,
  onLog,
  onStar,
  onDelete,
  onRetry,
}: {
  food:
    | {
        food: FoodSnapshot;
        mark: LibraryMark;
        favourite: boolean;
        note: string | null;
        defaultPortion: string | null;
        barcode: string | null;
      }
    | "loading"
    | "failed"
    | "gone";
  unit: EnergyUnit;
  offline: boolean;
  links: { edit: Target; copy: Target };
  sheets?: ReactNode;
  onLog: () => void;
  onStar: () => void;
  onDelete: () => void;
  onRetry: () => void;
}) {
  if (typeof food === "string") {
    return <ItemState state={food} onRetry={onRetry} />;
  }
  const f = food.food;
  return (
    <>
      <div className="px-1">
        {f.brand ? <p className="text-body text-ink-secondary">{f.brand}</p> : null}
        <p className="text-subhead font-semibold">{strings.log.marks[food.mark]}</p>
        <p className="text-footnote text-ink-secondary">{markHint(food.mark)}</p>
      </div>
      <ItemActions
        name={f.name}
        mark={food.mark}
        favourite={food.favourite}
        offline={offline}
        links={links}
        onLog={onLog}
        onStar={onStar}
        onDelete={onDelete}
      />
      <Card>
        <h2 className="text-body font-bold">{t.nutrients}</h2>
        <p className="text-footnote text-ink-secondary">{t.per(basisLabel(f))}</p>
        <div className="mt-2">
          <NutrientList amounts={f.nutrients} unit={unit} />
        </div>
      </Card>
      <Card flush>
        <h2 className="px-4 pt-4 text-body font-bold">{t.portions}</h2>
        {f.portions.length === 0 ? (
          <p className="px-4 pt-1 pb-4 text-subhead text-ink-secondary">{t.noPortions}</p>
        ) : (
          <Rows>
            {f.portions.map((p) => (
              <li key={p.id} className="flex min-h-touch items-center justify-between gap-3 py-2">
                <span className="text-subhead">
                  {t.portionSize(
                    p.name,
                    strings.today.amount(
                      formatAmount(p.size, f.basis.unit === "count" ? "g" : f.basis.unit),
                      f.basis.unit === "count"
                        ? countedName(p.size, { name: f.basis.label, plural: f.basis.plural })
                        : strings.units[f.basis.unit],
                    ),
                  )}
                </span>
                {p.id === food.defaultPortion ? (
                  <span className="text-footnote font-semibold text-accent">
                    {t.defaultPortion}
                  </span>
                ) : null}
              </li>
            ))}
          </Rows>
        )}
      </Card>
      {food.note || food.barcode ? (
        <Card>
          {food.note ? (
            <>
              <h2 className="text-body font-bold">{t.note}</h2>
              <p className="mt-1 text-subhead whitespace-pre-line">{food.note}</p>
            </>
          ) : null}
          {food.barcode ? (
            <p className={`text-subhead ${food.note ? "mt-3" : ""}`}>
              <span className="font-semibold">{t.barcode}</span>{" "}
              <span className="text-ink-secondary">{formatBarcode(food.barcode)}</span>
            </p>
          ) : null}
        </Card>
      ) : null}
      {sheets}
    </>
  );
}
