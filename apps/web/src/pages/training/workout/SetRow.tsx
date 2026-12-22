import { SET_FIELDS, type SetRecords } from "@fitnessflare/schema";
import { Check, Play, Square } from "lucide-react";
import { strings } from "../../../strings";
import { FIELD, FieldProblem } from "../../../ui/Field";
import { clockText, distanceField, liftField, secondsBetween, setText } from "./format";
import type { SetView, TrainingUnits, WorkoutMode } from "./types";
import { RecordMark } from "./WorkoutParts";

const t = strings.workout;

/** The columns every set row and its header share. */
const COLUMNS = "grid grid-cols-[44px_minmax(0,1fr)_auto_44px] items-center gap-x-2";

/** A field without the full width a form's field takes: a set's fields sit side by side. */
const SET_FIELD = FIELD.replace("w-full", "");

/** A field's width, by what it holds. */
const WIDE = "w-[4.25rem]";
const NARROW = "w-[3.25rem]";

/** What a set is called, for its mark and for a screen reader: "Set 2", "Warm-up", "Drop set". */
export function setName(set: SetView, number: number): string {
  return set.kind === "work" ? t.set.work(number) : t.set.kindName[set.kind];
}

/** The column heads over an exercise's sets: Set, Last time, its fields' units (§43.2). */
export function SetHeader({ records, units }: { records: SetRecords; units: TrainingUnits }) {
  const heads: { label: string; width: string }[] = (() => {
    switch (records) {
      case "weight_reps":
        return [
          { label: t.units[units.weight], width: WIDE },
          { label: t.set.repsHead, width: NARROW },
        ];
      case "weighted_reps":
        return [
          { label: t.units[units.weight], width: "w-[6.75rem]" },
          { label: t.set.repsHead, width: NARROW },
        ];
      case "reps":
        return [{ label: t.set.repsHead, width: NARROW }];
      case "time":
        return [{ label: t.set.timeHead, width: "w-[8.25rem]" }];
      case "distance_time":
        return [
          { label: t.units[units.distance], width: WIDE },
          { label: t.set.timeHead, width: WIDE },
        ];
    }
  })();
  return (
    <div aria-hidden="true" className={`${COLUMNS} px-4 pt-2 text-footnote text-ink-secondary`}>
      <span className="text-center">{t.set.setHead}</span>
      <span>{t.set.lastHead}</span>
      <span className="flex gap-2">
        {heads.map((head) => (
          <span key={head.label} className={`${head.width} text-center`}>
            {head.label}
          </span>
        ))}
      </span>
      <span />
    </div>
  );
}

/**
 * A set (§43.2): its number or its kind's mark, which opens its menu; what
 * was done last time, quiet; the fields for what it records; and its tick.
 * A planned set shows its planned numbers in quiet ink, and ticking it logs
 * what the row shows. Ticking never needs the keyboard.
 */
export function SetRow({
  set,
  number,
  records,
  units,
  mode,
  effortOn,
  next = false,
  now,
  onTick,
  onMenu,
  onStart,
  onField = () => undefined,
  onSign = () => undefined,
}: {
  set: SetView;
  /** Its number among the exercise's work sets. */
  number: number;
  records: SetRecords;
  units: TrainingUnits;
  mode: WorkoutMode;
  /** "Effort on each set" is on (§54). */
  effortOn: boolean;
  /** The next set to do, in a superset or after the last ticked one. */
  next?: boolean;
  now: string;
  onTick: () => void;
  onMenu: () => void;
  onStart: () => void;
  /** A field typed and left: its text, as typed, for the page to read. */
  onField?: (field: SetField, text: string) => void;
  /** The added or assisted switch pressed. */
  onSign?: () => void;
}) {
  const name = setName(set, number);
  const ink = set.done ? "text-ink" : "text-ink-secondary";
  const fields: readonly string[] = SET_FIELDS[records];
  const field = (key: "weight" | "reps" | "time" | "distance", value: string, width: string) => (
    <input
      // Drawn again when the stored value changes, so a field shows what is kept.
      key={`${key}-${value}`}
      inputMode={key === "reps" ? "numeric" : key === "time" ? "text" : "decimal"}
      defaultValue={value}
      onBlur={(event) => {
        if (event.currentTarget.value.trim() !== value) onField(key, event.currentTarget.value);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
      }}
      aria-label={t.set.field(name, t.set.fieldName[key], fieldUnit(key, units))}
      aria-invalid={set.missing === key ? true : undefined}
      className={`${SET_FIELD} ${width} px-2 text-center tabular-nums ${ink}`}
    />
  );

  const counting = set.counting;
  const inputs = (() => {
    if (mode === "record") {
      return <span className="text-body tabular-nums">{setText(set, records, units)}</span>;
    }
    if (counting && mode === "live") {
      const gone = secondsBetween(counting.startedAt, now);
      const shown = counting.plannedS === null ? gone : counting.plannedS - gone;
      return (
        <span className="flex w-[8.25rem] items-center gap-2">
          <span
            role="timer"
            aria-label={t.set.counting(name)}
            className="flex-1 text-center text-title3 font-bold tabular-nums"
          >
            {clockText(shown)}
          </span>
          <button
            type="button"
            onClick={onStart}
            aria-label={t.set.stop(name)}
            className="transition-ff grid min-h-touch min-w-touch place-items-center rounded-sm border border-rule-strong text-accent"
          >
            <Square aria-hidden="true" size={18} />
          </button>
        </span>
      );
    }
    const parts = [];
    if (records === "weighted_reps") {
      const assisted = set.assisted ?? (set.weightKg ?? 0) < 0;
      parts.push(
        <span key="sign" className="flex w-[6.75rem] gap-1">
          <button
            type="button"
            onClick={onSign}
            aria-label={assisted ? t.set.assistedSwitch(name) : t.set.addedSwitch(name)}
            className="transition-ff grid min-h-touch min-w-touch place-items-center rounded-sm border border-rule-strong text-subhead font-semibold"
          >
            {assisted ? t.set.assistedMark : t.set.addedMark}
          </button>
          {field(
            "weight",
            set.weightKg === null || set.weightKg === 0
              ? ""
              : liftField(Math.abs(set.weightKg), units.weight),
            "w-[3.75rem]",
          )}
        </span>,
      );
    } else if (fields.includes("weightKg")) {
      parts.push(
        field("weight", set.weightKg === null ? "" : liftField(set.weightKg, units.weight), WIDE),
      );
    }
    if (fields.includes("distanceM")) {
      parts.push(
        field(
          "distance",
          set.distanceM === null ? "" : distanceField(set.distanceM, units.distance),
          WIDE,
        ),
      );
    }
    if (fields.includes("reps")) {
      parts.push(field("reps", set.reps === null ? "" : String(set.reps), NARROW));
    }
    if (fields.includes("durationS")) {
      const time = field(
        "time",
        set.durationS === null ? "" : clockText(set.durationS),
        records === "time" ? "w-[5rem]" : WIDE,
      );
      parts.push(
        records === "time" && mode === "live" && !set.done ? (
          <span key="time" className="flex w-[8.25rem] gap-2">
            {time}
            <button
              type="button"
              onClick={onStart}
              aria-label={t.set.start(name)}
              className="transition-ff grid min-h-touch min-w-touch place-items-center rounded-sm border border-rule-strong text-accent"
            >
              <Play aria-hidden="true" size={18} />
            </button>
          </span>
        ) : (
          time
        ),
      );
    }
    return <span className="flex gap-2">{parts}</span>;
  })();

  const missing = set.missing;
  return (
    <li
      className={`py-1 ${next ? "border-l-4 border-accent pl-3" : "pl-4"} pr-4`}
      aria-current={next ? "step" : undefined}
    >
      <div className={COLUMNS}>
        <button
          type="button"
          onClick={onMenu}
          disabled={mode === "record"}
          aria-label={t.set.menu(name)}
          className="transition-ff grid min-h-touch min-w-touch place-items-center rounded-sm text-body font-semibold tabular-nums disabled:cursor-default"
        >
          {set.kind === "work" ? number : t.set.mark[set.kind]}
        </button>
        <span className="min-w-0 truncate text-footnote text-ink-secondary tabular-nums">
          {set.last ? (
            <>
              <span className="sr-only">{t.set.lastHead} </span>
              {setText(set.last, records, units)}
            </>
          ) : (
            <span className="sr-only">{t.set.noLast}</span>
          )}
        </span>
        {inputs}
        {mode === "record" ? (
          <span />
        ) : (
          <button
            type="button"
            onClick={onTick}
            aria-pressed={set.done}
            aria-label={
              set.done ? t.set.untick(name) : t.set.tick(name, setText(set, records, units))
            }
            className={`transition-ff grid min-h-touch min-w-touch place-items-center rounded-sm ${
              set.done ? "bg-accent text-on-accent" : "border border-rule-strong text-ink-secondary"
            }`}
          >
            <Check aria-hidden="true" size={22} strokeWidth={set.done ? 3 : 2} />
          </button>
        )}
      </div>
      {missing ? <FieldProblem>{t.set.missing[missing]}</FieldProblem> : null}
      {set.done && effortOn ? (
        <div className="mt-1 flex items-center justify-end gap-2 text-subhead">
          <label className="text-ink-secondary">
            <span>{t.set.effort}</span>
            <input
              key={`effort-${set.effort}`}
              inputMode="numeric"
              defaultValue={set.effort === null ? "" : String(set.effort)}
              onBlur={(event) => {
                const text = event.currentTarget.value.trim();
                if (text !== (set.effort === null ? "" : String(set.effort)))
                  onField("effort", text);
              }}
              aria-label={t.set.effortOf(name)}
              className={`${SET_FIELD} ml-2 inline-block w-[3.5rem] px-2 text-center tabular-nums`}
            />
          </label>
        </div>
      ) : null}
      {set.records[0] ? (
        <div className="mt-1 pl-[52px]">
          <RecordMark kind={set.records[0]} />
        </div>
      ) : null}
    </li>
  );
}

/** A field of a set row: what it records, or how hard it felt. */
export type SetField = "weight" | "reps" | "time" | "distance" | "effort";

/** The unit a field is spoken with: "pounds", "seconds". */
function fieldUnit(key: "weight" | "reps" | "time" | "distance", units: TrainingUnits): string {
  if (key === "weight") return t.set.unitSpoken[units.weight];
  if (key === "distance") return t.set.unitSpoken[units.distance];
  if (key === "time") return t.set.unitSpoken.time;
  return t.set.unitSpoken.reps;
}
