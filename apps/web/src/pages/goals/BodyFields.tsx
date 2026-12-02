import {
  convert,
  formatAmount,
  fromFeetAndInches,
  fromStonesAndPounds,
  toFeetAndInches,
  toStonesAndPounds,
} from "@fitnessflare/schema";
import { useState } from "react";
import { strings } from "../../strings";
import { FieldProblem, TextField } from "../../ui/Field";
import type { HeightUnit, WeightUnit } from "../today/types";

const g = strings.goals;

const num = (text: string): number | null => {
  const trimmed = text.trim().replace(",", ".");
  if (trimmed === "") return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : Number.NaN;
};

/**
 * A body weight typed in the member's unit, pounds, kilograms, or stones and
 * pounds, reported in kilograms, unrounded. Null when left blank; NaN when
 * what is typed is not a number.
 */
export function WeightInput({
  label,
  unit,
  kg,
  problem,
  hint,
  onChange,
}: {
  label: (symbol: string) => string;
  unit: WeightUnit;
  kg: number | null;
  problem?: string;
  hint?: string;
  onChange: (kg: number | null) => void;
}) {
  const split = kg === null ? null : toStonesAndPounds(kg, 1);
  const [whole, setWhole] = useState(
    kg === null
      ? ""
      : unit === "st"
        ? String(split?.stones)
        : formatAmount(convert(kg, "kg", unit), unit).replace(/,/g, ""),
  );
  const [part, setPart] = useState(split ? String(split.pounds) : "");
  if (unit !== "st") {
    return (
      <TextField
        label={label(strings.units[unit])}
        inputMode="decimal"
        value={whole}
        hint={hint}
        problem={problem}
        onChange={(text) => {
          setWhole(text);
          const value = num(text);
          onChange(value === null ? null : convert(value, unit, "kg"));
        }}
      />
    );
  }
  const report = (stones: string, pounds: string) => {
    const s = num(stones);
    const p = num(pounds);
    onChange(s === null && p === null ? null : fromStonesAndPounds(s ?? 0, p ?? 0));
  };
  return (
    <fieldset>
      <legend className="mb-1 text-subhead font-semibold">{label(strings.units.st)}</legend>
      <div className="grid grid-cols-2 gap-3">
        <TextField
          label={g.body.stones}
          inputMode="numeric"
          value={whole}
          onChange={(t) => {
            setWhole(t);
            report(t, part);
          }}
        />
        <TextField
          label={g.body.pounds}
          inputMode="decimal"
          value={part}
          onChange={(t) => {
            setPart(t);
            report(whole, t);
          }}
        />
      </div>
      {hint && !problem ? <p className="mt-1 text-footnote text-ink-secondary">{hint}</p> : null}
      {problem ? <FieldProblem>{problem}</FieldProblem> : null}
    </fieldset>
  );
}

/** A height typed in feet and inches or centimetres, reported in centimetres, unrounded. */
export function HeightInput({
  label,
  unit,
  cm,
  problem,
  onChange,
}: {
  label: (symbol: string) => string;
  unit: HeightUnit;
  cm: number | null;
  problem?: string;
  onChange: (cm: number | null) => void;
}) {
  const split = cm === null ? null : toFeetAndInches(cm);
  const [feet, setFeet] = useState(split ? String(split.feet) : "");
  const [inches, setInches] = useState(split ? String(split.inches) : "");
  const [centimetres, setCentimetres] = useState(
    cm === null ? "" : formatAmount(cm, "cm").replace(/,/g, ""),
  );
  if (unit === "cm") {
    return (
      <TextField
        label={label(strings.units.cm)}
        inputMode="decimal"
        value={centimetres}
        problem={problem}
        onChange={(text) => {
          setCentimetres(text);
          onChange(num(text));
        }}
      />
    );
  }
  const report = (f: string, i: string) => {
    const a = num(f);
    const b = num(i);
    onChange(a === null && b === null ? null : fromFeetAndInches(a ?? 0, b ?? 0));
  };
  return (
    <fieldset>
      <legend className="mb-1 text-subhead font-semibold">
        {label(strings.goals.firstRun.feetInches)}
      </legend>
      <div className="grid grid-cols-2 gap-3">
        <TextField
          label={strings.goals.firstRun.feet}
          inputMode="numeric"
          value={feet}
          onChange={(t) => {
            setFeet(t);
            report(t, inches);
          }}
        />
        <TextField
          label={strings.goals.firstRun.inches}
          inputMode="decimal"
          value={inches}
          onChange={(t) => {
            setInches(t);
            report(feet, t);
          }}
        />
      </div>
      {problem ? <FieldProblem>{problem}</FieldProblem> : null}
    </fieldset>
  );
}

/** A range's ends in the member's unit, for a problem's words: "44 lb", "500 kg". */
export function weightRange(
  unit: WeightUnit,
  [low, high]: readonly [number, number],
): [string, string] {
  const shown = unit === "st" ? "lb" : unit;
  const at = (kg: number) =>
    strings.today.amount(formatAmount(convert(kg, "kg", shown), shown), strings.units[shown]);
  return [at(low), at(high)];
}

export function heightRange(
  unit: HeightUnit,
  [low, high]: readonly [number, number],
): [string, string] {
  const shown = unit === "ftin" ? "in" : "cm";
  const at = (cm: number) =>
    strings.today.amount(formatAmount(convert(cm, "cm", shown), shown), strings.units[shown]);
  return [at(low), at(high)];
}
