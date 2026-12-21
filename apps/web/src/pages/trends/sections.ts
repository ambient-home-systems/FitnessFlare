import { convert, formatAmount, type LocalDate } from "@fitnessflare/schema";
import { strings } from "../../strings";
import type { Tone } from "../../ui/charts/BarChart";
import type { LinePoint } from "../../ui/charts/LineChart";
import type { Layer, Stack } from "../../ui/charts/StackedBarChart";
import {
  celsiusTo,
  duration,
  glucoseTo,
  measurementName,
  measurementSymbol,
  vitalSymbol,
} from "../check-in/format";
import type { CheckInUnits, SleepStage } from "../check-in/types";
import { nutrientName } from "../today/format";
import { readGoal } from "../today/reading";
import type { NutrientSetting } from "../today/types";
import {
  dayCount,
  extremes,
  footSlots,
  type Grain,
  grainFor,
  loggedDays,
  mean,
  rowsIn,
  type Slot,
  slotMeans,
  slotsOf,
  smoothed,
} from "./trends";
import type {
  EnergyDay,
  FastRow,
  MeasureChoice,
  MeasureRows,
  MindfulDay,
  MoodDay,
  NutrientDay,
  Rows,
  SectionKey,
  SleepDay,
  TrendRange,
  WaterDay,
  WeightDay,
} from "./types";

const t = strings.trends;

/*
 * Each Trends section as its card draws it (feature spec §30.2): the
 * charts, each with its headline, the value of each slot under a finger,
 * its spoken summary and the dates along its foot. Values are converted to
 * the member's units here, and rounded only for the words.
 */

/** What a chart draws: one of the four shapes. */
export type Series =
  | {
      kind: "bars";
      values: (number | null)[];
      goals?: (number | null)[];
      targets?: (number | null)[];
      tone: Tone;
    }
  | {
      kind: "line";
      points: (LinePoint | null)[];
      smooth?: (number | null)[];
      goal?: number | null;
      fixed?: [number, number];
      gutter?: number;
    }
  | { kind: "pair"; pairs: ({ high: number; low: number } | null)[] }
  | { kind: "stack"; stacks: Stack[]; layers: Layer[] };

/** The line above a chart: a number, its unit, and words; with Compare on, a second line. */
export type Readout = { number: string; unit?: string; words: string; more?: string | null };

export type ChartModel = {
  key: string;
  /** A smaller chart's own name, under the section's main one. */
  name?: string;
  small?: boolean;
  series: Series;
  tick: (value: number) => string;
  headline: Readout;
  readout: (slot: number) => Readout;
  summary: string;
  dates: readonly [string, string, string];
  slots: Slot[];
  height: number;
};

export type SectionModel = {
  key: SectionKey;
  title: string;
  charts: ChartModel[];
  /** A key under the charts, for sleep's stages. */
  layers?: Layer[];
  /** A line in place of a chart, for a text category. */
  note?: string;
};

/** What every section is worked out from. */
export type Context = {
  range: TrendRange;
  from: LocalDate;
  to: LocalDate;
  units: CheckInUnits;
  weekStart: "sunday" | "monday";
  compare: boolean;
};

const WHOLE = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const ONE = new Intl.NumberFormat("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
/**
 * A value up a chart's axis: as many decimals as the round number needs, so
 * two lines a half-unit apart never read the same (T2.22).
 */
const AXIS = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const UP_TO_TWO = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const NOTHING = "–";

const named = (range: TrendRange) => range !== "custom" && range !== "all";

function rangeWords(ctx: Context): string {
  return t.rangeWords(dayCount(ctx.from, ctx.to), named(ctx.range));
}

function beforeWords(ctx: Context): string {
  return t.beforeWords(dayCount(ctx.from, ctx.to));
}

/** A slot as the line above the chart names it. */
export function slotWhen(slot: Slot, grain: Grain | "fast"): string {
  if (grain === "day" || grain === "fast") return t.dayOf(slot.start);
  return grain === "week" ? t.weekOf(slot.start) : t.monthOf(slot.start);
}

export function footDates(slots: Slot[], grain: Grain | "fast"): readonly [string, string, string] {
  const foot = footSlots(slots);
  if (!foot) return ["", "", ""];
  const label = (slot: Slot) =>
    grain === "month" ? t.footMonth(slot.start) : t.footDay(slot.start);
  const [first, middle, last] = [label(foot[0]), label(foot[1]), label(foot[2])];
  // One slot is one mark, in the middle: its date once, under it. A date the
  // foot already shows is not said again in the middle (two slots, or two
  // fasts on one day).
  if (slots.length === 1) return ["", middle, ""];
  return [first, middle === first || middle === last ? "" : middle, last === first ? "" : last];
}

/** A tick in hours: whole hours as "8 h", a part of one as its duration, so no two ticks read alike. */
function hoursTick(v: number): string {
  return Number.isInteger(v) ? t.hours(WHOLE.format(v)) : duration(v * 60);
}

function signed(difference: number, format: (value: number) => string): string {
  const shown = format(Math.abs(difference));
  const zero = shown.replace(/[^1-9]/g, "") === "";
  return t.signed(zero ? "" : difference > 0 ? "+" : "−", shown);
}

/** With Compare on, the same figure for the range before and the difference (§30.4). */
function compared(
  ctx: Context,
  now: number | null,
  before: number | null | undefined,
  format: (value: number) => string,
): string | null {
  if (!ctx.compare || before === undefined || now === null) return null;
  if (before === null) return t.compareNothing(beforeWords(ctx));
  return t.compareLine(format(before), beforeWords(ctx), signed(now - before, format));
}

function amount(number: string, unit: string): string {
  return strings.today.amount(number, unit);
}

/** The words after a slot's value: its date, and for a week or a month how many days it is the mean of. */
function markWords(slot: Slot, grain: Grain, logged: number, extra: string | null): string {
  const when = slotWhen(slot, grain);
  const parts = [grain === "day" ? null : t.meanOf(logged), extra].filter(Boolean).join(" · ");
  return t.markWords(when, parts || null);
}

function extremesLine<T extends { date: LocalDate }>(
  rows: T[],
  pick: (row: T) => number | null,
  format: (value: number) => string,
): string {
  const found = extremes(rows, pick);
  if (!found) return "";
  return ` ${t.summary.extremes(format(found.low.value), strings.formatDay(found.low.date), format(found.high.value), strings.formatDay(found.high.date))}`;
}

/** A chart of a value a day against a goal, as bars: energy, a macro, a nutrient, water. */
function barChart<T extends { date: LocalDate }>(
  ctx: Context,
  rows: Rows<T>,
  opts: {
    key: string;
    name: string;
    small?: boolean;
    tone: Tone;
    value: (row: T) => number;
    goal: (row: T) => number | null;
    format: (value: number) => string;
    unit: string;
    /** Words after the headline, such as a nutrient's reading against its goal. */
    reading?: (average: number, goal: number | null) => string | null;
  },
): ChartModel {
  const grain = grainFor(ctx.from, ctx.to);
  const slots = slotsOf(ctx.from, ctx.to, grain, ctx.weekStart);
  const values = slotMeans(rows.days, slots, opts.value);
  const goals = slotMeans(rows.days, slots, opts.goal);
  const average = mean(rows.days.map(opts.value));
  const goalAverage = mean(rows.days.map(opts.goal).filter((g): g is number => g !== null));
  const before = rows.before ? mean(rows.before.map(opts.value)) : undefined;
  const logged = loggedDays(rows.days, opts.value);
  const reading = average !== null && opts.reading ? opts.reading(average, goalAverage) : null;
  const words = reading ? `${t.aDay(logged)} · ${reading}` : t.aDay(logged);
  const withUnit = (value: number) => amount(opts.format(value), opts.unit);
  return {
    key: opts.key,
    name: opts.small ? opts.name : undefined,
    small: opts.small,
    series: {
      kind: "bars",
      values,
      goals: goals.some((g) => g !== null) ? goals : undefined,
      tone: opts.tone,
    },
    tick: opts.format,
    headline: {
      number: average === null ? NOTHING : opts.format(average),
      unit: opts.unit,
      words,
      more: compared(ctx, average, before, opts.format),
    },
    readout: (i) => {
      const slot = slots[i] as Slot;
      const value = values[i] ?? null;
      if (value === null) return { number: NOTHING, words: t.nothingOn(slotWhen(slot, grain)) };
      const goal = goals[i] ?? null;
      return {
        number: opts.format(value),
        unit: opts.unit,
        words: markWords(
          slot,
          grain,
          loggedDays(rowsIn(rows.days, slot), opts.value),
          goal === null ? null : t.goalOf(withUnit(goal)),
        ),
      };
    },
    summary:
      average === null
        ? ""
        : `${t.summary.average(opts.name, rangeWords(ctx), withUnit(average), logged, goalAverage === null ? null : withUnit(goalAverage))}${extremesLine(rows.days, opts.value, withUnit)} ${t.summary.tableFollows}`,
    dates: footDates(slots, grain),
    slots,
    height: opts.small ? 96 : 160,
  };
}

export function energySection(rows: Rows<EnergyDay>, ctx: Context): SectionModel | null {
  if (rows.days.length === 0) return null;
  const unit = ctx.units.energy;
  const shown = (kcal: number) => convert(kcal, "kcal", unit);
  const energy = barChart(ctx, rows, {
    key: "energy",
    name: strings.nutrients.energy,
    tone: "accent",
    value: (d) => shown(d.kcal),
    goal: (d) => (d.goalKcal === null ? null : shown(d.goalKcal)),
    format: (v) => formatAmount(v, unit),
    unit: strings.units[unit],
  });
  const macros = (["protein", "carbs", "fat"] as const).map((macro) =>
    barChart(ctx, rows, {
      key: macro,
      name: strings.nutrients[macro],
      small: true,
      tone: macro,
      value: (d) => d[macro],
      goal: (d) => d.macroGoals?.[macro] ?? null,
      format: (v) => WHOLE.format(v),
      unit: strings.units.g,
    }),
  );
  return { key: "energy", title: t.sections.energy, charts: [energy, ...macros] };
}

/** An average against its goal, in the words of §1.4. */
function readingWords(
  average: number,
  goal: number | null,
  nutrient: NutrientSetting,
  format: (v: number) => string,
): string | null {
  if (goal === null) return null;
  const r = readGoal(average, goal, nutrient.direction);
  const by = amount(format(r.by), strings.units[nutrient.unit]);
  const words = strings.today.reading;
  switch (r.state) {
    case "toGo":
      return words.toGo(by);
    case "reached":
      return words.reached;
    case "underLimit":
      return words.underLimit(by);
    case "atLimit":
      return words.atLimit;
    case "overLimit":
      return words.overLimit(by);
    case "left":
      return words.left(by);
    case "onTarget":
      return words.onTarget;
    case "overTarget":
      return words.overTarget(by);
  }
}

export function nutrientSection(
  rows: Rows<NutrientDay>,
  nutrient: NutrientSetting,
  ctx: Context,
): SectionModel | null {
  if (rows.days.length === 0) return null;
  const format = (v: number) => formatAmount(v, nutrient.unit === "kcal" ? "kcal" : nutrient.unit);
  const chart = barChart(ctx, rows, {
    key: "nutrient",
    name: nutrientName(nutrient),
    tone: "accent",
    value: (d) => d.value,
    goal: (d) => d.goal,
    format,
    unit: strings.units[nutrient.unit],
    reading: (average, goal) => readingWords(average, goal, nutrient, format),
  });
  return { key: "nutrients", title: t.sections.nutrients, charts: [chart] };
}

export function waterSection(rows: Rows<WaterDay>, ctx: Context): SectionModel | null {
  if (rows.days.length === 0) return null;
  const unit = ctx.units.water;
  const shown = (ml: number) => convert(ml, "ml", unit);
  const chart = barChart(ctx, rows, {
    key: "water",
    name: t.sections.water,
    tone: "accent",
    value: (d) => shown(d.ml),
    goal: (d) => (d.goalMl === null ? null : shown(d.goalMl)),
    format: (v) => formatAmount(v, unit),
    unit: strings.units[unit],
  });
  return { key: "water", title: t.sections.water, charts: [chart] };
}

/** The slots and grain of a section drawn as points: a reading a day up to a year (§30.2). */
function pointSlots(ctx: Context) {
  const grain = grainFor(ctx.from, ctx.to, true);
  return { grain, slots: slotsOf(ctx.from, ctx.to, grain, ctx.weekStart) };
}

export function weightSection(
  rows: Rows<WeightDay> & { goalKg: number | null; leadIn?: WeightDay[] },
  ctx: Context,
): SectionModel | null {
  if (rows.days.length === 0) return null;
  const unit = ctx.units.weight === "st" ? "lb" : ctx.units.weight;
  const shown = (kg: number) => convert(kg, "kg", unit);
  const format = (v: number) => ONE.format(v);
  const withUnit = (v: number) => amount(format(v), strings.units[unit]);
  const { grain, slots } = pointSlots(ctx);
  // The six days before the range are in the line, so its first days are a mean of seven too.
  const line = smoothed([...(rows.leadIn ?? []), ...rows.days], (d) => d.kg);
  const values = slotMeans(rows.days, slots, (d) => shown(d.kg));
  const smooth = slotMeans(rows.days, slots, (d) => shown(line.get(d.date) as number));
  const sorted = [...rows.days].sort((a, b) => a.date.localeCompare(b.date));
  const first = sorted[0] as WeightDay;
  const latest = sorted.at(-1) as WeightDay;
  const change =
    sorted.length > 1
      ? signed(
          shown(line.get(latest.date) as number) - shown(line.get(first.date) as number),
          withUnit,
        )
      : null;
  const beforeLatest = rows.before?.length
    ? shown([...rows.before].sort((a, b) => a.date.localeCompare(b.date)).at(-1)?.kg as number)
    : rows.before
      ? null
      : undefined;
  const chart: ChartModel = {
    key: "weight",
    series: {
      kind: "line",
      points: values.map((v) => (v === null ? null : { value: v })),
      smooth,
      goal: rows.goalKg === null ? null : shown(rows.goalKg),
    },
    tick: (v) => AXIS.format(v),
    headline: {
      number: format(shown(latest.kg)),
      unit: strings.units[unit],
      words: t.weightWords(strings.formatDay(latest.date), change, dayCount(ctx.from, ctx.to)),
      more: compared(ctx, shown(latest.kg), beforeLatest, withUnit),
    },
    readout: (i) => {
      const slot = slots[i] as Slot;
      const value = values[i] ?? null;
      if (value === null) return { number: NOTHING, words: t.nothingOn(slotWhen(slot, grain)) };
      return {
        number: format(value),
        unit: strings.units[unit],
        words: markWords(slot, grain, rowsIn(rows.days, slot).length, null),
      };
    },
    summary: `${t.summary.latest(t.sections.weight, rangeWords(ctx), withUnit(shown(latest.kg)), strings.formatDay(latest.date), rows.days.length)}${change ? ` ${t.summary.weightChange(change)}` : ""}${extremesLine(rows.days, (d) => shown(d.kg), withUnit)} ${t.summary.tableFollows}`,
    dates: footDates(slots, grain),
    slots,
    height: 160,
  };
  return { key: "weight", title: t.sections.weight, charts: [chart] };
}

/** A measurement or a vital's stored value as the member's units show it, and how many decimals. */
export function measureUnits(choice: MeasureChoice, units: CheckInUnits) {
  const fixed = (decimals: number) =>
    new Intl.NumberFormat("en-US", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
  if (choice.kind === "vital") {
    const symbol = vitalSymbol(choice.vital, units);
    switch (choice.vital) {
      case "bodyTemperature":
        return { shown: (c: number) => celsiusTo(c, units.temperature), format: fixed(1), symbol };
      case "bloodGlucose":
        return {
          shown: (v: number) => glucoseTo(v, units.glucose),
          format: fixed(units.glucose === "mgdl" ? 0 : 1),
          symbol,
        };
      default:
        return { shown: (v: number) => v, format: fixed(0), symbol };
    }
  }
  const kind = choice.measurement;
  const symbol = measurementSymbol(kind, units);
  if (kind.kind === "custom") return { shown: (v: number) => v, format: UP_TO_TWO, symbol };
  switch (kind.key) {
    case "bodyFat":
    case "bodyWater":
      return { shown: (v: number) => v, format: fixed(1), symbol };
    case "muscleMass":
    case "boneMass":
      return {
        shown: (kg: number) => convert(kg, "kg", units.weight === "st" ? "lb" : units.weight),
        format: fixed(1),
        symbol,
      };
    case "restingEnergy":
      return {
        shown: (kcal: number) => convert(kcal, "kcal", units.energy),
        format: fixed(0),
        symbol,
      };
    case "steps":
      return { shown: (v: number) => v, format: fixed(0), symbol };
    default:
      return { shown: (cm: number) => convert(cm, "cm", units.tape), format: fixed(1), symbol };
  }
}

export function choiceName(choice: MeasureChoice): string {
  return choice.kind === "vital"
    ? strings.checkIn.vitals[choice.vital]
    : measurementName(choice.measurement);
}

export function measureSection(
  data: { rows: MeasureRows; before: MeasureRows | null },
  choice: MeasureChoice,
  ctx: Context,
): SectionModel | null {
  const { rows } = data;
  if (rows.days.length === 0) return null;
  const name = choiceName(choice);
  const title = t.sections.measurements;
  if (rows.shape === "text") {
    return { key: "measurements", title, charts: [], note: t.table.textHint };
  }
  const { grain, slots } = pointSlots(ctx);
  const sorted = [...rows.days].sort((a, b) => a.date.localeCompare(b.date));
  if (rows.shape === "pair") {
    const days = sorted as Extract<MeasureRows, { shape: "pair" }>["days"];
    const sys = slotMeans(days, slots, (d) => d.systolic);
    const dia = slotMeans(days, slots, (d) => d.diastolic);
    const pairText = (s: number, d: number) =>
      strings.checkIn.pair(WHOLE.format(s), WHOLE.format(d));
    const latest = days.at(-1) as (typeof days)[number];
    const unit = strings.checkIn.symbols.mmHg;
    const beforeDays = data.before?.shape === "pair" ? data.before.days : null;
    const beforeLatest = beforeDays
      ? ([...beforeDays].sort((a, b) => a.date.localeCompare(b.date)).at(-1) ?? null)
      : null;
    const chart: ChartModel = {
      key: "pair",
      series: {
        kind: "pair",
        pairs: sys.map((s, i) => (s === null ? null : { high: s, low: dia[i] as number })),
      },
      tick: (v) => AXIS.format(v),
      headline: {
        number: pairText(latest.systolic, latest.diastolic),
        unit,
        words: t.latestOn(strings.formatDay(latest.date)),
        // No rows before yet (still on their way) is no comparison line, as for the others.
        more:
          !ctx.compare || data.before === null
            ? null
            : beforeLatest
              ? t.compareLine(
                  pairText(beforeLatest.systolic, beforeLatest.diastolic),
                  beforeWords(ctx),
                  strings.checkIn.pair(
                    signed(latest.systolic - beforeLatest.systolic, (v) => WHOLE.format(v)),
                    signed(latest.diastolic - beforeLatest.diastolic, (v) => WHOLE.format(v)),
                  ),
                )
              : t.compareNothing(beforeWords(ctx)),
      },
      readout: (i) => {
        const slot = slots[i] as Slot;
        const s = sys[i] ?? null;
        if (s === null) return { number: NOTHING, words: t.nothingOn(slotWhen(slot, grain)) };
        const count = rowsIn(days, slot).reduce((n, d) => n + d.count, 0);
        return {
          number: pairText(s, dia[i] as number),
          unit,
          words: markWords(slot, grain, rowsIn(days, slot).length, t.readingsOf(count)),
        };
      },
      summary: `${t.summary.pair(name, rangeWords(ctx), days.length, amount(pairText(latest.systolic, latest.diastolic), unit), strings.formatDay(latest.date))} ${t.summary.tableFollows}`,
      dates: footDates(slots, grain),
      slots,
      height: 160,
    };
    return { key: "measurements", title, charts: [chart] };
  }
  const days = sorted as Extract<MeasureRows, { shape: "line" }>["days"];
  const { shown, format, symbol } = measureUnits(choice, ctx.units);
  const f = (v: number) => format.format(v);
  const withUnit = (v: number) =>
    symbol === "%" ? strings.checkIn.percentValue(f(v)) : amount(f(v), symbol);
  const means = slotMeans(days, slots, (d) => shown(d.mean));
  const lows = slots.map((slot) => {
    const inSlot = rowsIn(days, slot);
    return inSlot.length ? Math.min(...inSlot.map((d) => shown(d.low))) : null;
  });
  const highs = slots.map((slot) => {
    const inSlot = rowsIn(days, slot);
    return inSlot.length ? Math.max(...inSlot.map((d) => shown(d.high))) : null;
  });
  const hollow = slots.map((slot) => {
    const inSlot = rowsIn(days, slot);
    return inSlot.length > 0 && inSlot.every((d) => d.estimated);
  });
  const latest = days.at(-1) as (typeof days)[number];
  const beforeDays = data.before?.shape === "line" ? data.before.days : null;
  const beforeLatest = data.before
    ? beforeDays?.length
      ? shown(
          (
            [...beforeDays]
              .sort((a, b) => a.date.localeCompare(b.date))
              .at(-1) as (typeof days)[number]
          ).mean,
        )
      : null
    : undefined;
  const chart: ChartModel = {
    key: "line",
    series: {
      kind: "line",
      points: means.map((v, i) =>
        v === null
          ? null
          : { value: v, low: lows[i] ?? undefined, high: highs[i] ?? undefined, hollow: hollow[i] },
      ),
    },
    tick: (v) => AXIS.format(v),
    headline: {
      number: f(shown(latest.mean)),
      unit: symbol,
      words: t.latestOn(strings.formatDay(latest.date)),
      more: compared(ctx, shown(latest.mean), beforeLatest, f),
    },
    readout: (i) => {
      const slot = slots[i] as Slot;
      const v = means[i] ?? null;
      if (v === null) return { number: NOTHING, words: t.nothingOn(slotWhen(slot, grain)) };
      const inSlot = rowsIn(days, slot);
      const count = inSlot.reduce((n, d) => n + d.count, 0);
      const extra = [
        count > 1 ? t.rangeOf(withUnit(lows[i] as number), withUnit(highs[i] as number)) : null,
        count > 1 ? t.readingsOf(count) : null,
        hollow[i] ? t.estimated : null,
      ]
        .filter(Boolean)
        .join(" · ");
      return {
        number: f(v),
        unit: symbol,
        words: markWords(slot, grain, inSlot.length, extra || null),
      };
    },
    summary: `${t.summary.latest(
      name,
      rangeWords(ctx),
      withUnit(shown(latest.mean)),
      strings.formatDay(latest.date),
      days.reduce((n, d) => n + d.count, 0),
    )}${extremesLine(days, (d) => shown(d.mean), withUnit)} ${t.summary.tableFollows}`,
    dates: footDates(slots, grain),
    slots,
    height: 160,
  };
  return { key: "measurements", title, charts: [chart] };
}

/** Sleep's stages from the foot of a bar up (§30.2), each with its look. */
export function sleepLayers(): Layer[] {
  const name = strings.checkIn.sleep.stages;
  return [
    {
      key: "deep",
      name: name.deep,
      look: "solid",
      fill: "fill-sleep-deep",
      stroke: "stroke-sleep-deep",
    },
    { key: "light", name: name.light, look: "solid", fill: "fill-accent", stroke: "stroke-accent" },
    {
      key: "rem",
      name: name.rem,
      look: "hatch",
      fill: "fill-sleep-rem",
      stroke: "stroke-sleep-rem",
    },
    {
      key: "awake",
      name: name.awake,
      look: "outline",
      fill: "fill-surface",
      stroke: "stroke-sleep-awake",
    },
  ];
}

const STAGES: SleepStage[] = ["deep", "light", "rem", "awake"];

export function sleepSection(rows: Rows<SleepDay>, ctx: Context): SectionModel | null {
  if (rows.days.length === 0) return null;
  const grain = grainFor(ctx.from, ctx.to);
  const slots = slotsOf(ctx.from, ctx.to, grain, ctx.weekStart);
  const layers = sleepLayers();
  const hours = (minutes: number) => minutes / 60;
  const totals = slotMeans(rows.days, slots, (d) => d.minutes);
  const stacks: Stack[] = slots.map((slot, i) => {
    const total = totals[i] ?? null;
    if (total === null) return null;
    const day = grain === "day" ? rowsIn(rows.days, slot)[0] : undefined;
    if (day?.stages) {
      return { parts: Object.fromEntries(STAGES.map((s) => [s, hours(day.stages?.[s] ?? 0)])) };
    }
    return { total: hours(total) };
  });
  const average = mean(rows.days.map((d) => d.minutes));
  const before = rows.before ? mean(rows.before.map((d) => d.minutes)) : undefined;
  const staged = rows.days.filter((d) => d.stages).length;
  const chart: ChartModel = {
    key: "sleep",
    series: { kind: "stack", stacks, layers },
    tick: hoursTick,
    headline: {
      number: average === null ? NOTHING : duration(average),
      words: t.aNight(rows.days.length),
      more: compared(ctx, average, before, duration),
    },
    readout: (i) => {
      const slot = slots[i] as Slot;
      const total = totals[i] ?? null;
      if (total === null) return { number: NOTHING, words: t.nothingOn(slotWhen(slot, grain)) };
      const day = grain === "day" ? rowsIn(rows.days, slot)[0] : undefined;
      const stages = day?.stages
        ? STAGES.map((s) =>
            t.stagePart(strings.checkIn.sleep.stages[s], duration(day.stages?.[s] ?? 0)),
          ).join(", ")
        : null;
      return {
        number: duration(total),
        words: markWords(slot, grain, rowsIn(rows.days, slot).length, stages),
      };
    },
    summary:
      average === null
        ? ""
        : `${t.summary.sleep(rangeWords(ctx), duration(average), rows.days.length, staged)}${extremesLine(rows.days, (d) => d.minutes, duration)} ${t.summary.tableFollows}`,
    dates: footDates(slots, grain),
    slots,
    height: 160,
  };
  return {
    key: "sleep",
    title: t.sections.sleep,
    charts: [chart],
    layers: staged > 0 && grain === "day" ? layers : undefined,
  };
}

export function moodSection(rows: Rows<MoodDay>, ctx: Context): SectionModel | null {
  if (rows.days.length === 0) return null;
  const grain = grainFor(ctx.from, ctx.to);
  const slots = slotsOf(ctx.from, ctx.to, grain, ctx.weekStart);
  const levels = strings.checkIn.moods;
  const tick = (v: number) =>
    v <= 1 ? t.scaleLow : v >= 5 ? t.scaleHigh : (levels[Math.round(v)] ?? "");
  const f = (v: number) => ONE.format(v);
  const charts = (["mood", "energy"] as const).flatMap((which): ChartModel[] => {
    const pick = (d: MoodDay) => d[which];
    const logged = loggedDays(rows.days, pick);
    if (logged === 0) return [];
    const name = which === "mood" ? strings.checkIn.mood.mood : strings.checkIn.mood.energy;
    const values = slotMeans(rows.days, slots, pick);
    const average = mean(rows.days.map(pick).filter((v): v is number => v !== null));
    const before = rows.before
      ? mean(rows.before.map(pick).filter((v): v is number => v !== null))
      : undefined;
    return [
      {
        key: which,
        name,
        small: true,
        series: {
          kind: "line",
          points: values.map((v) => (v === null ? null : { value: v })),
          fixed: [1, 5],
          gutter: 84,
        },
        tick,
        headline: {
          number: average === null ? NOTHING : f(average),
          words: t.moodWords(logged),
          more: compared(ctx, average, before, f),
        },
        readout: (i) => {
          const slot = slots[i] as Slot;
          const v = values[i] ?? null;
          if (v === null) return { number: NOTHING, words: t.nothingOn(slotWhen(slot, grain)) };
          return {
            number: f(v),
            words: markWords(slot, grain, loggedDays(rowsIn(rows.days, slot), pick), null),
          };
        },
        summary: `${t.summary.scale(name, rangeWords(ctx), average === null ? NOTHING : f(average), logged)}${extremesLine(rows.days, pick, f)} ${t.summary.tableFollows}`,
        dates: footDates(slots, grain),
        slots,
        height: 120,
      },
    ];
  });
  return { key: "mood", title: t.sections.mood, charts };
}

export function fastingSection(rows: Rows<FastRow>, ctx: Context): SectionModel | null {
  if (rows.days.length === 0) return null;
  const fasts = [...rows.days].sort((a, b) => a.date.localeCompare(b.date));
  const slots: Slot[] = fasts.map((f) => ({ start: f.date, end: f.date }));
  const average = mean(fasts.map((f) => f.minutes)) as number;
  const reached = fasts.filter(
    (f) => f.targetMinutes !== null && f.minutes >= f.targetMinutes,
  ).length;
  const count = (n: number) => WHOLE.format(n);
  const chart: ChartModel = {
    key: "fasting",
    series: {
      kind: "bars",
      values: fasts.map((f) => f.minutes / 60),
      targets: fasts.map((f) => (f.targetMinutes === null ? null : f.targetMinutes / 60)),
      tone: "accent",
    },
    tick: hoursTick,
    headline: {
      number: count(fasts.length),
      unit: t.fastsUnit(fasts.length),
      words: t.fastWords(duration(average)),
      more: compared(
        ctx,
        fasts.length,
        rows.before ? rows.before.length || null : undefined,
        count,
      ),
    },
    readout: (i) => {
      const fast = fasts[i] as FastRow;
      const extra =
        fast.targetMinutes === null
          ? null
          : fast.minutes >= fast.targetMinutes
            ? `${t.targetOf(duration(fast.targetMinutes))} · ${t.reached}`
            : t.targetOf(duration(fast.targetMinutes));
      return { number: duration(fast.minutes), words: t.markWords(t.dayOf(fast.date), extra) };
    },
    summary: `${t.summary.fasting(rangeWords(ctx), fasts.length, duration(average), reached)} ${t.summary.tableFollows}`,
    dates: footDates(slots, "fast"),
    slots,
    height: 160,
  };
  return { key: "fasting", title: t.sections.fasting, charts: [chart] };
}

export function mindfulSection(rows: Rows<MindfulDay>, ctx: Context): SectionModel | null {
  if (rows.days.length === 0) return null;
  const grain = grainFor(ctx.from, ctx.to);
  const slots = slotsOf(ctx.from, ctx.to, grain, ctx.weekStart);
  const values = slotMeans(rows.days, slots, (d) => d.minutes);
  const total = rows.days.reduce((n, d) => n + d.minutes, 0);
  const before = rows.before
    ? rows.before.length
      ? rows.before.reduce((n, d) => n + d.minutes, 0)
      : null
    : undefined;
  const chart: ChartModel = {
    key: "mindfulness",
    series: { kind: "bars", values, tone: "accent" },
    tick: (v) => t.minutes(WHOLE.format(v)),
    headline: {
      number: duration(total),
      words: t.mindfulWords(rows.days.length),
      more: compared(ctx, total, before, duration),
    },
    readout: (i) => {
      const slot = slots[i] as Slot;
      const v = values[i] ?? null;
      if (v === null) return { number: NOTHING, words: t.nothingOn(slotWhen(slot, grain)) };
      return {
        number: duration(v),
        words: markWords(slot, grain, rowsIn(rows.days, slot).length, null),
      };
    },
    summary: `${t.summary.mindful(rangeWords(ctx), duration(total), rows.days.length)}${extremesLine(rows.days, (d) => d.minutes, duration)} ${t.summary.tableFollows}`,
    dates: footDates(slots, grain),
    slots,
    height: 120,
  };
  return { key: "mindfulness", title: t.sections.mindfulness, charts: [chart] };
}
