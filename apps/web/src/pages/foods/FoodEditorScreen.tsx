import { type BuiltInNutrientKey, convert, type NutrientKey, pluralOf } from "@fitnessflare/schema";
import { Plus, Trash2 } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { strings } from "../../strings";
import { BUTTON_BASE, Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { TextField } from "../../ui/Field";
import { Notice } from "../../ui/Notice";
import { Select } from "../../ui/Select";
import { Sheet } from "../../ui/Sheet";
import { Switch } from "../../ui/Switch";
import { energyAmount, nutrientName } from "../today/format";
import type { EnergyUnit, NutrientSetting } from "../today/types";
import {
  type DraftField,
  type DraftProblem,
  energyCheck,
  PORTIONS_PER_FOOD,
  readDraft,
} from "./meals";
import type { FoodDraft } from "./types";

const t = strings.foods.editor;

export type EditorStatus = "ready" | "saving" | "failed" | "conflict";

const MAIN: NutrientKey[] = ["energy", "protein", "carbs", "fat"];

/** The group order "More nutrients" lists by, after the nutrients shown on Today. */
const GROUPS: NutrientSetting["group"][] = ["fat", "carb", "mineral", "vitamin", "other", "custom"];

/** "Discard changes?" before leaving with something unsaved (feature spec §1.1). */
export function DiscardSheet({ onKeep, onDiscard }: { onKeep: () => void; onDiscard: () => void }) {
  return (
    <Sheet open onClose={onKeep} title={t.discard.title}>
      <div className="flex flex-col gap-3 px-4">
        <p className="text-subhead text-ink-secondary">{t.discard.body}</p>
        <Button full onClick={onKeep}>
          {t.discard.keep}
        </Button>
        <Button variant="danger" full onClick={onDiscard}>
          {t.discard.discard}
        </Button>
      </div>
    </Sheet>
  );
}

/**
 * The food editor (feature spec §8): what it is, the basis its nutrients are
 * for, energy and the macros, more nutrients, portions, a note, and whether
 * it is private. Blank is unknown. Saving shows each problem on its own field
 * and moves to the first; the energy check warns and never blocks.
 */
export function FoodEditorScreen({
  initial,
  saved,
  status,
  showProblems = false,
  confirmDiscard = false,
  offline,
  energy,
  nutrients,
  shown,
  onChange,
  onSave,
  onDelete,
  onKeepEditing,
  onDiscard,
}: {
  initial: FoodDraft;
  /** Whether the food exists yet: only a saved food can be deleted. */
  saved: boolean;
  status: EditorStatus;
  /** Draw it as if Save had been pressed, problems showing. */
  showProblems?: boolean;
  confirmDiscard?: boolean;
  offline: boolean;
  energy: EnergyUnit;
  /** The member's nutrients, their own included, in their settings order. */
  nutrients: NutrientSetting[];
  /** The nutrients they show on Today, listed first under More nutrients. */
  shown: NutrientKey[];
  /** Every change to the draft, so the page knows whether leaving would lose something. */
  onChange?: (draft: FoodDraft) => void;
  onSave: (draft: FoodDraft) => void;
  onDelete: () => void;
  onKeepEditing: () => void;
  onDiscard: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [tried, setTried] = useState(showProblems);
  useEffect(() => onChange?.(draft), [draft, onChange]);
  const form = useRef<HTMLFormElement>(null);
  const { problems, nutrients: amounts } = readDraft(draft, energy);
  const problemOf = (field: DraftField): string | undefined => {
    if (!tried) return undefined;
    const found = problems.find(([f]) => f === field);
    return found ? t.problems[found[1] as DraftProblem] : undefined;
  };
  const check = energyCheck(amounts);
  const set = <K extends keyof FoodDraft>(key: K, value: FoodDraft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));
  const setNutrient = (key: string, value: string) =>
    setDraft((d) => ({ ...d, nutrients: { ...d.nutrients, [key]: value } }));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (problems.length > 0) {
      // Each problem is on its own field; move to the first.
      requestAnimationFrame(() => {
        const first = form.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
        first?.focus();
        first?.scrollIntoView({ block: "center" });
      });
      return;
    }
    onSave(draft);
  };

  const symbol = (key: NutrientKey) => {
    const setting = nutrients.find((n) => n.key === key);
    return setting?.unit === "kcal" ? strings.units[energy] : strings.units[setting?.unit ?? "g"];
  };
  const field = (key: NutrientKey) => {
    const setting = nutrients.find((n) => n.key === key);
    const name = setting ? nutrientName(setting) : strings.nutrients[key as BuiltInNutrientKey];
    return (
      <TextField
        key={key}
        label={key === "energy" ? t.energy(strings.units[energy]) : t.nutrient(name, symbol(key))}
        inputMode="decimal"
        value={draft.nutrients[key] ?? ""}
        onChange={(value) => setNutrient(key, value)}
        problem={problemOf(`nutrient:${key}`)}
      />
    );
  };
  const rest = nutrients.filter((n) => !MAIN.includes(n.key));
  const first = rest.filter((n) => shown.includes(n.key));
  const more = [
    ...first,
    ...GROUPS.flatMap((g) => rest.filter((n) => n.group === g && !shown.includes(n.key))),
  ];
  const moreTyped = more.some((n) => (draft.nutrients[n.key] ?? "").trim() !== "");
  const basisUnitName =
    draft.basisUnit === "count"
      ? draft.basisPlural.trim() || pluralOf(draft.basisLabel) || t.basisUnits.count
      : strings.units[draft.basisUnit];

  return (
    <form ref={form} onSubmit={submit} noValidate className="flex flex-col gap-3">
      {status === "conflict" ? <Notice problem>{t.conflict}</Notice> : null}
      {status === "failed" ? <Notice problem>{t.failed}</Notice> : null}
      {tried && problems.length > 0 ? <Notice problem>{t.problems.summary}</Notice> : null}

      <Card>
        <h2 className="mb-3 text-body font-bold">{t.sections.what}</h2>
        <div className="flex flex-col gap-4">
          <TextField
            label={t.name}
            value={draft.name}
            onChange={(v) => set("name", v)}
            problem={problemOf("name")}
          />
          <TextField
            label={t.brand}
            hint={t.optional}
            value={draft.brand}
            onChange={(v) => set("brand", v)}
          />
          <TextField
            label={t.barcode}
            hint={t.barcodeHint}
            inputMode="numeric"
            value={draft.barcode}
            onChange={(v) => set("barcode", v)}
            problem={problemOf("barcode")}
          />
        </div>
      </Card>

      <Card>
        <h2 className="text-body font-bold">{t.sections.basis}</h2>
        <p className="mb-3 text-footnote text-ink-secondary">{t.basisHint}</p>
        <div className="grid grid-cols-2 gap-3">
          <TextField
            label={t.basisAmount}
            inputMode="decimal"
            value={draft.basisAmount}
            onChange={(v) => set("basisAmount", v)}
            problem={problemOf("basisAmount")}
          />
          <Select
            label={t.basisUnit}
            value={draft.basisUnit}
            onChange={(v) => set("basisUnit", v as FoodDraft["basisUnit"])}
            options={(["g", "ml", "count"] as const).map((u) => ({
              value: u,
              label: t.basisUnits[u],
            }))}
          />
        </div>
        {draft.basisUnit === "count" ? (
          <TextField
            className="mt-4"
            label={t.basisLabel}
            hint={t.basisLabelHint}
            value={draft.basisLabel}
            onChange={(v) => set("basisLabel", v)}
            problem={problemOf("basisLabel")}
          />
        ) : null}
        {draft.basisUnit === "count" ? (
          <TextField
            className="mt-4"
            label={t.plural}
            hint={t.pluralHint}
            value={draft.basisPlural || pluralOf(draft.basisLabel)}
            onChange={(v) => set("basisPlural", v)}
          />
        ) : null}
      </Card>

      <Card>
        <h2 className="text-body font-bold">{t.sections.nutrients}</h2>
        <p className="mb-3 text-footnote text-ink-secondary">{t.blankIsUnknown}</p>
        <div className="flex flex-col gap-4">
          {field("energy")}
          <div className="grid grid-cols-3 gap-3">{MAIN.slice(1).map(field)}</div>
        </div>
        {check !== null ? (
          <div className="mt-4">
            <Notice>{t.energyCheck(energyAmount(check, energy))}</Notice>
          </div>
        ) : null}
        <details className="group mt-4" open={moreTyped || undefined}>
          <summary className="transition-ff flex min-h-touch cursor-pointer list-none items-center font-semibold text-accent [&::-webkit-details-marker]:hidden">
            {t.sections.more}
          </summary>
          <div className="mt-2 grid grid-cols-2 gap-3">{more.map((n) => field(n.key))}</div>
        </details>
      </Card>

      <Card>
        <h2 className="text-body font-bold">{t.sections.portions}</h2>
        <p className="mb-3 text-footnote text-ink-secondary">{t.portionsHint(basisUnitName)}</p>
        <ul className="flex flex-col gap-4">
          {draft.portions.map((portion, index) => (
            <li key={portion.id} className="rounded-md border border-rule p-3">
              <div className="grid grid-cols-2 gap-3">
                <TextField
                  label={t.portionName}
                  value={portion.name}
                  onChange={(v) =>
                    set(
                      "portions",
                      draft.portions.map((p, i) => (i === index ? { ...p, name: v } : p)),
                    )
                  }
                  problem={problemOf(`portion:${portion.id}`)}
                />
                {/* Follows the name with the guess until the member types their own (T1.6). */}
                <TextField
                  label={t.plural}
                  value={portion.plural || pluralOf(portion.name)}
                  onChange={(v) =>
                    set(
                      "portions",
                      draft.portions.map((p, i) => (i === index ? { ...p, plural: v } : p)),
                    )
                  }
                />
                <TextField
                  label={t.portionSize(basisUnitName)}
                  inputMode="decimal"
                  value={portion.size}
                  problem={problemOf(`portionSize:${portion.id}`)}
                  onChange={(v) =>
                    set(
                      "portions",
                      draft.portions.map((p, i) => (i === index ? { ...p, size: v } : p)),
                    )
                  }
                />
              </div>
              <div className="mt-2 flex items-center justify-between gap-3">
                <label className="flex min-h-touch cursor-pointer items-center gap-2 text-subhead">
                  <input
                    type="radio"
                    name="default-portion"
                    checked={draft.defaultPortion === portion.id}
                    onChange={() => set("defaultPortion", portion.id)}
                    className="peer sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className="grid size-6 place-items-center rounded-pill border border-rule-strong peer-checked:border-accent peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus after:size-3 after:rounded-pill after:bg-transparent peer-checked:after:bg-accent"
                  />
                  {t.portionDefault}
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      portions: d.portions.filter((p) => p.id !== portion.id),
                      defaultPortion: d.defaultPortion === portion.id ? null : d.defaultPortion,
                    }))
                  }
                  aria-label={t.portionRemove(portion.name || t.portionUnnamed)}
                  className="transition-ff grid min-h-touch min-w-touch place-items-center rounded-sm text-danger hover:bg-surface-sunk"
                >
                  <Trash2 aria-hidden="true" size={20} />
                </button>
              </div>
            </li>
          ))}
        </ul>
        <button
          type="button"
          disabled={draft.portions.length >= PORTIONS_PER_FOOD}
          onClick={() =>
            set("portions", [
              ...draft.portions,
              {
                id: `new-${draft.portions.length}-${Date.now()}`,
                name: "",
                plural: "",
                size: "",
              },
            ])
          }
          className="transition-ff mt-2 inline-flex min-h-touch items-center gap-2 font-semibold text-accent disabled:opacity-40"
        >
          <Plus aria-hidden="true" size={20} />
          {t.addPortion}
        </button>
      </Card>

      <Card>
        <label htmlFor="food-note" className="block text-body font-bold">
          {t.sections.note}
        </label>
        <p id="food-note-hint" className="mb-2 text-footnote text-ink-secondary">
          {t.noteHint}
        </p>
        <textarea
          id="food-note"
          rows={3}
          value={draft.note}
          aria-describedby="food-note-hint"
          onChange={(event) => set("note", event.target.value)}
          className="transition-ff block min-h-touch w-full rounded-sm border border-rule-strong bg-surface-sunk px-3 py-2 text-body text-ink"
        />
      </Card>

      <Card>
        <h2 className="text-body font-bold">{t.sections.sharing}</h2>
        <Switch
          label={t.private}
          checked={draft.private}
          onChange={(v) => set("private", v)}
          hint={draft.private ? t.privateOn : t.privateOff}
        />
      </Card>

      {offline ? (
        <p className="px-1 text-footnote text-ink-secondary">{t.needsConnection}</p>
      ) : null}
      <Button type="submit" full busy={status === "saving" ? t.saving : false} disabled={offline}>
        {t.save}
      </Button>
      {saved ? (
        <button
          type="button"
          disabled={offline}
          onClick={onDelete}
          className={`${BUTTON_BASE} w-full bg-transparent text-danger hover:bg-surface-sunk`}
        >
          {t.delete}
        </button>
      ) : null}

      {confirmDiscard ? <DiscardSheet onKeep={onKeepEditing} onDiscard={onDiscard} /> : null}
    </form>
  );
}

/** A food's fields as the editor starts them, from a saved food or a blank one. */
export function draftOf(
  food: {
    name: string;
    brand: string | null;
    basis: { amount: number; unit: "g" | "ml" | "count"; label?: string; plural?: string };
    nutrients: Partial<Record<NutrientKey, number>>;
    portions: { id: string; name: string; plural: string; size: number }[];
  } | null,
  extra: {
    barcode?: string | null;
    note?: string | null;
    private?: boolean;
    defaultPortion?: string | null;
  },
  energy: EnergyUnit,
): FoodDraft {
  const nutrients: Record<string, string> = { energy: "" };
  for (const [key, value] of Object.entries(food?.nutrients ?? {})) {
    if (value === undefined) continue;
    nutrients[key] =
      key === "energy"
        ? // Shown unrounded, so saving it back changes nothing stored.
          String(convert(value, "kcal", energy))
        : String(value);
  }
  return {
    name: food?.name ?? "",
    brand: food?.brand ?? "",
    barcode: extra.barcode ?? "",
    basisAmount: food ? String(food.basis.amount) : "100",
    basisUnit: food?.basis.unit ?? "g",
    basisLabel: food?.basis.label ?? "",
    basisPlural: food?.basis.plural ?? "",
    nutrients,
    portions: (food?.portions ?? []).map((p) => ({
      id: p.id,
      name: p.name,
      plural: p.plural,
      size: String(p.size),
    })),
    defaultPortion: extra.defaultPortion ?? null,
    note: extra.note ?? "",
    private: extra.private ?? false,
  };
}
