import { convert, formatAmount, KCAL_PER_GRAM, type NutrientKey } from "@fitnessflare/schema";
import { Plus, Trash2 } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { strings } from "../../strings";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { FieldProblem, TextField } from "../../ui/Field";
import { Notice } from "../../ui/Notice";
import { Segmented } from "../../ui/Segmented";
import { Select } from "../../ui/Select";
import { DiscardSheet, type EditorStatus } from "../foods/FoodEditorScreen";
import { energyAmount, nutrientAmount, nutrientName, percent } from "../today/format";
import { MACROS, type NutrientSetting, type TodayUnits } from "../today/types";
import { missingWords } from "./GoalsScreen";
import { RANGES, within } from "./goals";
import type { GoalValues, MacroMode, Missing } from "./types";

const t = strings.goals.editor;

const num = (text: string) => Number(text.trim().replace(",", "."));
const plain = (value: number, unit: Parameters<typeof formatAmount>[1]) =>
  formatAmount(value, unit).replace(/,/g, "");

/** What the editor saves: the goal, and from when. */
export type GoalChange = { goal: GoalValues; from: "today" | "day"; name?: string };

/**
 * Editing a goal (feature spec §10.2): energy Calculated or typed; macros
 * in grams or as percentages that add to 100, with the grams beside them;
 * goals for other nutrients; water; and from when. Used for the usual goal,
 * a day's goal and a preset.
 */
export function GoalEditorScreen({
  initial,
  kind,
  presetName = "",
  target,
  missing,
  floor,
  units,
  nutrients,
  status,
  showProblems = false,
  confirmDiscard = false,
  offline,
  onChange,
  onSave,
  onKeepEditing,
  onDiscard,
}: {
  initial: GoalValues;
  /** The usual goal, a goal for one day (opened from Today), or a preset. */
  kind: "usual" | "day" | "preset";
  presetName?: string;
  /** The Calculated target today, in kilocalories; null when the profile is not complete. */
  target: number | null;
  missing: Missing[];
  /** The safety floor today, and whether the member is under 18; null under 10, where none applies. */
  floor: { kcal: number; under18: boolean } | null;
  units: TodayUnits;
  nutrients: NutrientSetting[];
  status: EditorStatus;
  showProblems?: boolean;
  confirmDiscard?: boolean;
  offline: boolean;
  /** Every change to what is typed, so the page knows whether leaving would lose something. */
  onChange?: (typed: unknown) => void;
  onSave: (change: GoalChange) => void;
  onKeepEditing: () => void;
  onDiscard: () => void;
}) {
  const [name, setName] = useState(presetName);
  const [energyKind, setEnergyKind] = useState<"calculated" | "typed">(initial.energy.kind);
  const [typed, setTyped] = useState(
    initial.energy.kind === "typed"
      ? plain(convert(initial.energy.kcal, "kcal", units.energy), units.energy)
      : "",
  );
  const [mode, setMode] = useState<MacroMode>(initial.macroMode);
  const [macros, setMacros] = useState({
    protein: String(initial.macros.protein),
    carbs: String(initial.macros.carbs),
    fat: String(initial.macros.fat),
  });
  const [others, setOthers] = useState(
    initial.others.map((o) => ({ key: o.key, amount: String(o.amount) })),
  );
  const [adding, setAdding] = useState<string>("");
  const [water, setWater] = useState(
    initial.waterMl === null ? "" : plain(convert(initial.waterMl, "ml", units.water), units.water),
  );
  const [from, setFrom] = useState<"today" | "day">(kind === "day" ? "day" : "today");
  const [tried, setTried] = useState(showProblems);
  useEffect(
    () => onChange?.({ name, energyKind, typed, mode, macros, others, water, from }),
    [name, energyKind, typed, mode, macros, others, water, from, onChange],
  );

  const typedKcal =
    energyKind === "typed" && typed.trim() !== ""
      ? convert(num(typed), units.energy, "kcal")
      : null;
  const energyBad =
    energyKind === "typed" && (typedKcal === null || !within(typedKcal, RANGES.energyKcal));
  const dayEnergy = energyKind === "typed" ? typedKcal : target;
  const percents = MACROS.map((k) => num(macros[k]));
  const total = percents.reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0);
  const macroBad = MACROS.some((k) => macros[k].trim() === "" || !(num(macros[k]) >= 0));
  const not100 = mode === "percent" && !macroBad && Math.abs(total - 100) > 1e-9;
  const nameBad = kind === "preset" && name.trim() === "";
  const waterBad = water.trim() !== "" && !(num(water) > 0);
  const problems = energyBad || macroBad || not100 || nameBad || waterBad;
  const energyRange = [0, 20_000].map((k) => energyAmount(k, units.energy)) as [string, string];

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (problems) return;
    onSave({
      goal: {
        energy:
          energyKind === "typed" && typedKcal !== null
            ? { kind: "typed", kcal: typedKcal }
            : { kind: "calculated" },
        macroMode: mode,
        macros: { protein: num(macros.protein), carbs: num(macros.carbs), fat: num(macros.fat) },
        others: others
          .filter((o) => o.amount.trim() !== "")
          .map((o) => ({ key: o.key as NutrientKey, amount: num(o.amount) })),
        waterMl: water.trim() === "" ? null : convert(num(water), units.water, "ml"),
      },
      from,
      name: kind === "preset" ? name.trim() : undefined,
    });
  };

  const offered = nutrients.filter(
    (n) => !["energy", ...MACROS].includes(n.key) && !others.some((o) => o.key === n.key),
  );

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      {status === "failed" ? <Notice problem>{t.failed}</Notice> : null}
      {status === "conflict" ? <Notice problem>{strings.foods.editor.conflict}</Notice> : null}

      {kind === "preset" ? (
        <Card>
          <TextField
            label={t.presetName}
            value={name}
            onChange={setName}
            problem={tried && nameBad ? t.required : undefined}
          />
        </Card>
      ) : null}

      <Card>
        <h2 className="mb-3 text-body font-bold">{t.energy}</h2>
        <Segmented
          label={t.energy}
          value={energyKind}
          options={[
            { value: "calculated", label: t.calculated },
            { value: "typed", label: t.typed },
          ]}
          onChange={setEnergyKind}
        />
        <div className="mt-3">
          {energyKind === "calculated" ? (
            <p className="text-subhead">
              {target === null
                ? t.calculatedNone(missingWords(missing))
                : t.calculatedIs(energyAmount(target, units.energy))}
            </p>
          ) : (
            <>
              <TextField
                label={t.typedField(strings.units[units.energy])}
                inputMode="decimal"
                value={typed}
                onChange={setTyped}
                problem={tried && energyBad ? t.outOfRange(...energyRange) : undefined}
              />
              {floor !== null && typedKcal !== null && typedKcal < floor.kcal ? (
                <div className="mt-3">
                  <Notice>
                    {floor.under18
                      ? t.raised(energyAmount(floor.kcal, units.energy))
                      : t.underFloor(energyAmount(floor.kcal, units.energy))}
                  </Notice>
                </div>
              ) : null}
            </>
          )}
        </div>
      </Card>

      <Card>
        <h2 className="mb-3 text-body font-bold">{t.macros}</h2>
        <Segmented
          label={t.macros}
          value={mode}
          options={[
            { value: "percent", label: t.percent },
            { value: "grams", label: t.grams },
          ]}
          onChange={setMode}
        />
        <div className="mt-3 grid grid-cols-3 gap-3">
          {MACROS.map((key) => {
            const value = num(macros[key]);
            const grams =
              mode === "percent" && dayEnergy !== null && Number.isFinite(value)
                ? (dayEnergy * value) / 100 / KCAL_PER_GRAM[key]
                : null;
            return (
              <div key={key}>
                <TextField
                  label={t.macroField(
                    strings.nutrients[key],
                    mode === "percent" ? t.percentSymbol : strings.units.g,
                  )}
                  inputMode="decimal"
                  value={macros[key]}
                  onChange={(text) => setMacros((m) => ({ ...m, [key]: text }))}
                  problem={
                    tried && (macros[key].trim() === "" || !(value >= 0)) ? t.notANumber : undefined
                  }
                />
                {grams !== null ? (
                  <p className="mt-1 text-footnote text-ink-secondary">
                    {t.percentOf(nutrientAmount(grams, "g", units.energy))}
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>
        {mode === "percent" ? (
          not100 ? (
            <div className="mt-3">
              <FieldProblem>{t.percentNot100(percent(total))}</FieldProblem>
            </div>
          ) : (
            <p className="mt-2 text-footnote text-ink-secondary">
              {t.percentTotal(percent(total))}
            </p>
          )
        ) : null}
      </Card>

      <Card>
        <h2 className="text-body font-bold">{t.others}</h2>
        <p className="mb-3 text-footnote text-ink-secondary">{t.othersHint}</p>
        <ul className="flex flex-col gap-3">
          {others.map((other) => {
            const setting = nutrients.find((n) => n.key === other.key);
            const label = setting ? nutrientName(setting) : other.key;
            return (
              <li key={other.key} className="flex items-end gap-2">
                <TextField
                  className="min-w-0 flex-1"
                  label={t.otherField(
                    label,
                    t.directions[setting?.direction ?? "target"],
                    strings.units[setting?.unit === "kcal" ? units.energy : (setting?.unit ?? "g")],
                  )}
                  inputMode="decimal"
                  value={other.amount}
                  onChange={(text) =>
                    setOthers((list) =>
                      list.map((o) => (o.key === other.key ? { ...o, amount: text } : o)),
                    )
                  }
                />
                <button
                  type="button"
                  onClick={() => setOthers((list) => list.filter((o) => o.key !== other.key))}
                  aria-label={t.removeGoal(label)}
                  className="transition-ff grid min-h-touch min-w-touch flex-none place-items-center rounded-sm text-danger hover:bg-surface-sunk"
                >
                  <Trash2 aria-hidden="true" size={20} />
                </button>
              </li>
            );
          })}
        </ul>
        <div className="mt-3 flex items-end gap-2">
          <Select
            className="min-w-0 flex-1"
            label={t.addGoal}
            value={adding}
            onChange={setAdding}
            options={[
              { value: "", label: t.noChoice },
              ...offered.map((n) => ({ value: n.key, label: nutrientName(n) })),
            ]}
          />
          <Button
            variant="secondary"
            disabled={adding === ""}
            icon={<Plus aria-hidden="true" size={20} />}
            onClick={() => {
              setOthers((list) => [...list, { key: adding as NutrientKey, amount: "" }]);
              setAdding("");
            }}
          >
            {t.addGoal}
          </Button>
        </div>
      </Card>

      <Card>
        <h2 className="mb-3 text-body font-bold">{t.water}</h2>
        <TextField
          label={t.waterField(strings.units[units.water])}
          hint={t.waterHint}
          inputMode="decimal"
          value={water}
          onChange={setWater}
          problem={tried && waterBad ? t.notANumber : undefined}
        />
      </Card>

      {kind !== "preset" ? (
        <Card>
          <h2 className="mb-3 text-body font-bold">{t.from}</h2>
          {kind === "day" ? (
            <Segmented
              label={t.from}
              value={from}
              options={[
                { value: "today", label: t.fromToday },
                { value: "day", label: t.justThisDay },
              ]}
              onChange={setFrom}
            />
          ) : (
            <p className="text-body">{t.fromToday}</p>
          )}
          <p className="mt-2 text-footnote text-ink-secondary">{t.fromHint}</p>
        </Card>
      ) : null}

      {offline ? (
        <p className="px-1 text-footnote text-ink-secondary">{t.needsConnection}</p>
      ) : null}
      <Button type="submit" full busy={status === "saving" ? t.saving : false} disabled={offline}>
        {t.save}
      </Button>
      {confirmDiscard ? <DiscardSheet onKeep={onKeepEditing} onDiscard={onDiscard} /> : null}
    </form>
  );
}
