import {
  convert,
  distanceIn,
  type LocalDate,
  type Muscle,
  paceOrSpeed,
  type Sport,
} from "@fitnessflare/schema";
import { strings } from "../../strings";
import type { Layer, Stack } from "../../ui/charts/StackedBarChart";
import { duration } from "../check-in/format";
import { clock } from "../training/format";
import { type ChartModel, type Context, footDates, type Readout, slotWhen } from "./sections";
import type {
  DistanceRow,
  StrengthDay,
  TrainingDay,
  TrainingSectionKey,
  TrainingTrendsView,
  ZoneDay,
} from "./trainingTypes";
import { dayCount, grainFor, rowsIn, type Slot, slotsOf } from "./trends";
import type { Rows } from "./types";

const t = strings.trends;
const x = strings.trainingTrends;

/*
 * Training's four Trends sections as their cards draw them (feature spec
 * §72): Training days as a strip of days (a bar a week past 90 days),
 * Strength always by week (by month past two years), Distance with pace and
 * heart rate one above the other, and time in zones stacked from zone 1.
 * Nothing is predicted and no score is made.
 */

/** The strip of days, with its own headline (§72). */
export type StripModel = {
  from: LocalDate;
  to: LocalDate;
  trained: Set<LocalDate>;
  summary: string;
};

/** A muscle's work sets a week, with a quiet bar's share of the most. */
export type MuscleRow = { key: string; name: string; value: string; share: number };

export type TrainingSectionModel = {
  key: TrainingSectionKey;
  title: string;
  /** Training days up to 90 days: the strip, under its headline. */
  strip?: { headline: Readout; model: StripModel };
  charts: ChartModel[];
  muscles?: MuscleRow[];
  layers?: Layer[];
  note?: string;
};

const ONE = new Intl.NumberFormat("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const WHOLE = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const AXIS = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const NOTHING = "–";

const named = (ctx: Context) => ctx.range !== "custom" && ctx.range !== "all";
const rangeWords = (ctx: Context) => t.rangeWords(dayCount(ctx.from, ctx.to), named(ctx));
const weeksIn = (ctx: Context) => dayCount(ctx.from, ctx.to) / 7;

/** With Compare on, the same figure for the range before and the plain difference (§30.4). */
function compared(
  ctx: Context,
  now: number,
  before: number | null | undefined,
  format: (v: number) => string,
): string | null {
  if (!ctx.compare || before === undefined) return null;
  const words = t.beforeWords(dayCount(ctx.from, ctx.to));
  if (before === null) return t.compareNothing(words);
  const diff = now - before;
  const shown = format(Math.abs(diff));
  const zero = shown.replace(/[^1-9]/g, "") === "";
  return t.compareLine(format(before), words, t.signed(zero ? "" : diff > 0 ? "+" : "−", shown));
}

/** A bar a slot: the sum of the slot's rows. */
function sums<T extends { date: LocalDate }>(
  rows: T[],
  slots: Slot[],
  pick: (row: T) => number,
): (number | null)[] {
  return slots.map((slot) => {
    const inside = rowsIn(rows, slot);
    return inside.length === 0 ? null : inside.reduce((sum, row) => sum + pick(row), 0);
  });
}

/** The grain of a section always grouped (§72): by week, and by month past two years. */
function groupedSlots(ctx: Context) {
  const grain = dayCount(ctx.from, ctx.to) > 731 ? ("month" as const) : ("week" as const);
  return { grain, slots: slotsOf(ctx.from, ctx.to, grain, ctx.weekStart) };
}

// ---------------------------------------------------------------------------
// Training days.

const trainedDay = (d: TrainingDay) => d.workouts + d.activities > 0;

/** The most weeks in a row with at least one day trained. */
export function longestRun(weeksTrained: boolean[]): number {
  let best = 0;
  let now = 0;
  for (const trained of weeksTrained) {
    now = trained ? now + 1 : 0;
    best = Math.max(best, now);
  }
  return best;
}

export function trainingDaysSection(
  rows: Rows<TrainingDay>,
  ctx: Context,
): TrainingSectionModel | null {
  const trainedDays = rows.days.filter(trainedDay);
  if (trainedDays.length === 0) return null;
  const n = dayCount(ctx.from, ctx.to);
  const perWeek = trainedDays.length / (n / 7);
  const before = rows.before ? rows.before.filter(trainedDay).length / (n / 7) : undefined;
  const headline: Readout = {
    number: ONE.format(perWeek),
    unit: x.daysAWeek,
    words: x.daysWords(n),
    more: compared(ctx, perWeek, before, (v) => ONE.format(v)),
  };
  const trained = new Set(trainedDays.map((d) => d.date));
  if (n <= 90) {
    return {
      key: "trainingDays",
      title: x.sections.trainingDays,
      strip: {
        headline,
        model: {
          from: ctx.from,
          to: ctx.to,
          trained,
          summary: x.stripSummary(rangeWords(ctx), trained.size, ONE.format(perWeek)),
        },
      },
      charts: [],
    };
  }
  const slots = slotsOf(ctx.from, ctx.to, "week", ctx.weekStart);
  const values = slots.map((slot) => rowsIn(trainedDays, slot).length);
  return {
    key: "trainingDays",
    title: x.sections.trainingDays,
    charts: [
      {
        key: "trainingDays",
        series: { kind: "bars", values, tone: "accent" },
        tick: (v) => WHOLE.format(v),
        headline,
        readout: (i) => ({
          number: WHOLE.format(values[i] ?? 0),
          unit: x.daysAWeek,
          words: slotWhen(slots[i] as Slot, "week"),
        }),
        summary: x.stripSummary(rangeWords(ctx), trained.size, ONE.format(perWeek)),
        dates: footDates(slots, "week"),
        slots,
        height: 140,
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// Strength.

export function strengthSection(
  rows: Rows<StrengthDay>,
  view: TrainingTrendsView,
  ctx: Context,
): TrainingSectionModel | null {
  if (rows.days.length === 0) return null;
  const unit = view.liftUnit;
  const lift = (kg: number) => (unit === "kg" ? kg : convert(kg, "kg", "lb"));
  const liftText = (v: number) => `${WHOLE.format(v)} ${strings.training.units[unit]}`;
  const { grain, slots } = groupedSlots(ctx);
  const weeks = weeksIn(ctx);
  const workouts = rows.days.reduce((s, d) => s + d.workouts, 0);
  const sets = rows.days.reduce((s, d) => s + d.workSets, 0);
  const workoutsWeek = workouts / weeks;
  const setsWeek = sets / weeks;
  const before = rows.before ? rows.before.reduce((s, d) => s + d.workouts, 0) / weeks : undefined;
  const volume = sums(rows.days, slots, (d) => lift(d.volumeKg));
  const volumeChart: ChartModel = {
    key: "volume",
    name: grain === "month" ? x.volumeMonthName : x.volumeName,
    series: { kind: "bars", values: volume, tone: "accent" },
    tick: (v) => AXIS.format(v),
    headline: {
      number: ONE.format(workoutsWeek),
      unit: x.workoutsAWeek,
      words: x.setsAWeek(WHOLE.format(setsWeek)),
      more: compared(ctx, workoutsWeek, before, (v) => ONE.format(v)),
    },
    readout: (i) => {
      const slot = slots[i] as Slot;
      const value = volume[i] ?? null;
      const inside = rowsIn(rows.days, slot);
      if (value === null) return { number: NOTHING, words: t.nothingOn(slotWhen(slot, grain)) };
      return {
        number: WHOLE.format(value),
        unit: strings.training.units[unit],
        words: x.volumeWeek(
          slotWhen(slot, grain),
          inside.reduce((s, d) => s + d.workouts, 0),
          inside.reduce((s, d) => s + d.workSets, 0),
        ),
      };
    },
    summary: x.volumeSummary(rangeWords(ctx), ONE.format(workoutsWeek), WHOLE.format(setsWeek)),
    dates: footDates(slots, grain),
    slots,
    height: 160,
  };
  const charts = [volumeChart];

  const picked = view.exercise?.options.find((o) => o.ref === view.exercise?.picked);
  // A day's estimate is null past 12 reps, and its heaviest null with weight added (T3.19).
  const done = rows.days.filter((d) => d.best?.oneRepKg != null);
  const lifted = rows.days.filter((d) => d.best?.heaviestKg != null);
  if (picked && done.length > 0) {
    const pointGrain = grainFor(ctx.from, ctx.to, true);
    const pointSlots = slotsOf(ctx.from, ctx.to, pointGrain, ctx.weekStart);
    const best = pointSlots.map((slot) => {
      const inside = rowsIn(done, slot);
      return inside.length === 0
        ? null
        : Math.max(...inside.map((d) => lift(d.best?.oneRepKg ?? 0)));
    });
    const heaviest = pointSlots.map((slot) => {
      const inside = rowsIn(lifted, slot);
      return inside.length === 0
        ? null
        : Math.max(...inside.map((d) => lift(d.best?.heaviestKg ?? 0)));
    });
    const latest = done.at(-1) as StrengthDay;
    charts.push({
      key: "max",
      name: x.maxName(picked.name),
      small: true,
      series: {
        kind: "line",
        points: best.map((v) => (v === null ? null : { value: v })),
        smooth: heaviest,
      },
      tick: (v) => AXIS.format(v),
      headline: {
        number: WHOLE.format(lift(latest.best?.oneRepKg ?? 0)),
        unit: strings.training.units[unit],
        words: done.length === 1 ? x.onceOnly : x.heaviestLine,
      },
      readout: (i) => {
        const slot = pointSlots[i] as Slot;
        const value = best[i] ?? null;
        if (value === null)
          return { number: NOTHING, words: t.nothingOn(slotWhen(slot, pointGrain)) };
        return {
          number: WHOLE.format(value),
          unit: strings.training.units[unit],
          words: x.maxReadout(slotWhen(slot, pointGrain), liftText(heaviest[i] ?? 0)),
        };
      },
      summary: x.maxSummary(
        picked.name,
        done.length,
        strings.formatDay((done[0] as StrengthDay).date),
        strings.formatDay(latest.date),
      ),
      dates: footDates(pointSlots, pointGrain),
      slots: pointSlots,
      height: 120,
    });
  }

  const perMuscle = new Map<string, number>();
  for (const day of rows.days) {
    for (const [muscle, n] of Object.entries(day.muscles)) {
      perMuscle.set(muscle, (perMuscle.get(muscle) ?? 0) + (n ?? 0));
    }
  }
  const ordered = [...perMuscle.entries()].sort((a, b) => b[1] - a[1]);
  const most = ordered[0]?.[1] ?? 1;
  const muscles = ordered.map(([key, n]) => ({
    key,
    name: strings.training.musclesTitle[key as Muscle] ?? key,
    value: x.muscleSets(ONE.format(n / weeks)),
    share: n / most,
  }));
  return { key: "strength", title: x.sections.strength, charts, muscles };
}

// ---------------------------------------------------------------------------
// Distance.

export function distanceSection(
  rows: Rows<DistanceRow>,
  view: TrainingTrendsView,
  ctx: Context,
): TrainingSectionModel | null {
  if (rows.days.length === 0 || !view.sport) return null;
  const sport: Sport = view.sport.picked;
  const unit = view.distanceUnit;
  const dist = (m: number) => distanceIn(m, unit);
  const distText = (m: number) => `${ONE.format(dist(m))} ${unit}`;
  const { grain, slots } = groupedSlots(ctx);
  const weeks = weeksIn(ctx);
  const total = rows.days.reduce((s, d) => s + d.metres, 0);
  const perWeek = dist(total) / weeks;
  const before = rows.before
    ? dist(rows.before.reduce((s, d) => s + d.metres, 0)) / weeks
    : undefined;
  const longest = rows.days.reduce((a, b) => (b.metres > a.metres ? b : a));
  const bars = sums(rows.days, slots, (d) => dist(d.metres));
  const charts: ChartModel[] = [
    {
      key: "distance",
      name: x.distanceName,
      series: { kind: "bars", values: bars, tone: "accent" },
      tick: (v) => AXIS.format(v),
      headline: {
        number: ONE.format(perWeek),
        unit,
        words: `${x.distanceHeadline(Math.round(weeks))} · ${x.longest(distText(longest.metres), strings.today.shortDay(longest.date))}`,
        more: compared(ctx, perWeek, before, (v) => `${ONE.format(v)} ${unit}`),
      },
      readout: (i) => {
        const slot = slots[i] as Slot;
        const value = bars[i] ?? null;
        if (value === null) return { number: NOTHING, words: t.nothingOn(slotWhen(slot, grain)) };
        return {
          number: ONE.format(value),
          unit,
          words: x.distanceWeek(slotWhen(slot, grain), rowsIn(rows.days, slot).length),
        };
      },
      summary: x.distanceSummary(
        x.sportTitles[sport],
        rangeWords(ctx),
        distText(total / weeks),
        rows.days.length,
      ),
      dates: footDates(slots, grain),
      slots,
      height: 140,
    },
  ];

  // Pace or speed, a point an activity, the faster end at the top (§72).
  const pointGrain = grainFor(ctx.from, ctx.to, true);
  const pointSlots = slotsOf(ctx.from, ctx.to, pointGrain, ctx.weekStart);
  const first = paceOrSpeed(sport, rows.days[0]?.metres ?? 1, rows.days[0]?.seconds ?? 1, unit);
  const isSpeed = first?.kind === "speed";
  // A pace is drawn negated, so the faster (smaller) pace sits higher; its ticks drop the sign.
  const paceValue = (d: DistanceRow) => {
    const ps = paceOrSpeed(sport, d.metres, d.seconds, unit);
    if (!ps) return null;
    return ps.kind === "speed" ? ps.value : -ps.seconds;
  };
  const paceWords = (v: number) => (isSpeed ? ONE.format(v) : clock(Math.abs(v)));
  const paceUnit =
    first?.kind === "speed" ? x.speedUnits[first.unit] : first ? x.paceUnits[first.per] : "";
  const paces = pointSlots.map((slot) => {
    const values = rowsIn(rows.days, slot)
      .map(paceValue)
      .filter((v): v is number => v !== null);
    return values.length === 0 ? null : values.reduce((a, b) => a + b, 0) / values.length;
  });
  const shownPaces = paces.filter((v): v is number => v !== null);
  const latestPace = shownPaces.at(-1) ?? 0;
  charts.push({
    key: "pace",
    name: isSpeed ? x.speedName : x.paceName,
    small: true,
    series: { kind: "line", points: paces.map((v) => (v === null ? null : { value: v })) },
    tick: paceWords,
    headline: {
      number: paceWords(latestPace),
      unit: paceUnit,
      words: t.latestOn(strings.formatDay((rows.days.at(-1) as DistanceRow).date)),
    },
    readout: (i) => {
      const slot = pointSlots[i] as Slot;
      const value = paces[i] ?? null;
      if (value === null)
        return { number: NOTHING, words: t.nothingOn(slotWhen(slot, pointGrain)) };
      const inside = rowsIn(rows.days, slot);
      return {
        number: paceWords(value),
        unit: paceUnit,
        words: x.activityOn(inside.map((d) => d.name).join(", "), slotWhen(slot, pointGrain)),
      };
    },
    summary: x.paceSummary(
      shownPaces.length,
      paceWords(Math.max(...shownPaces)),
      paceWords(Math.min(...shownPaces)),
    ),
    dates: footDates(pointSlots, pointGrain),
    slots: pointSlots,
    height: 110,
  });

  const withHr = rows.days.filter((d) => d.avgHr !== null);
  if (withHr.length > 0) {
    const hrs = pointSlots.map((slot) => {
      const values = rowsIn(withHr, slot).map((d) => d.avgHr as number);
      return values.length === 0 ? null : values.reduce((a, b) => a + b, 0) / values.length;
    });
    const shown = hrs.filter((v): v is number => v !== null);
    charts.push({
      key: "hr",
      name: x.hrName,
      small: true,
      series: { kind: "line", points: hrs.map((v) => (v === null ? null : { value: v })) },
      tick: (v) => WHOLE.format(v),
      headline: {
        number: WHOLE.format(shown.at(-1) ?? 0),
        unit: x.hrUnit,
        words: t.latestOn(strings.formatDay((withHr.at(-1) as DistanceRow).date)),
      },
      readout: (i) => {
        const slot = pointSlots[i] as Slot;
        const value = hrs[i] ?? null;
        if (value === null)
          return { number: NOTHING, words: t.nothingOn(slotWhen(slot, pointGrain)) };
        return { number: WHOLE.format(value), unit: x.hrUnit, words: slotWhen(slot, pointGrain) };
      },
      summary: x.hrSummary(
        withHr.length,
        WHOLE.format(Math.min(...shown)),
        WHOLE.format(Math.max(...shown)),
      ),
      dates: footDates(pointSlots, pointGrain),
      slots: pointSlots,
      height: 110,
    });
  }
  return { key: "distance", title: x.sportTitles[sport], charts };
}

// ---------------------------------------------------------------------------
// Zones.

/** Each zone's classes written out whole, so Tailwind finds them in the source. */
const ZONE_CLASSES = [
  ["fill-zone-1", "stroke-zone-1"],
  ["fill-zone-2", "stroke-zone-2"],
  ["fill-zone-3", "stroke-zone-3"],
  ["fill-zone-4", "stroke-zone-4"],
  ["fill-zone-5", "stroke-zone-5"],
] as const;

export const ZONE_LAYERS: Layer[] = ZONE_CLASSES.map(([fill, stroke], i) => ({
  key: `z${i + 1}`,
  name: x.zone(i + 1),
  look: "solid",
  fill,
  stroke,
}));

export function zonesSection(rows: Rows<ZoneDay>, ctx: Context): TrainingSectionModel | null {
  if (rows.days.length === 0) return null;
  const { grain, slots } = groupedSlots(ctx);
  const totalOf = (d: ZoneDay) => d.seconds.reduce((a, b) => a + b, 0);
  const total = rows.days.reduce((s, d) => s + totalOf(d), 0);
  const before = rows.before ? rows.before.reduce((s, d) => s + totalOf(d), 0) : undefined;
  const hours = (s: number) => s / 3600;
  const stacks: Stack[] = slots.map((slot) => {
    const inside = rowsIn(rows.days, slot);
    if (inside.length === 0) return null;
    const parts: Record<string, number> = {};
    for (let z = 0; z < 5; z += 1) {
      parts[`z${z + 1}`] = hours(inside.reduce((s, d) => s + (d.seconds[z] ?? 0), 0));
    }
    return { parts };
  });
  return {
    key: "zones",
    title: x.sections.zones,
    layers: ZONE_LAYERS,
    note: x.zonesNote,
    charts: [
      {
        key: "zones",
        series: { kind: "stack", stacks, layers: ZONE_LAYERS },
        tick: (v) => t.hours(AXIS.format(v)),
        headline: {
          number: duration(total / 60),
          words: x.zonesHeadline(rangeWords(ctx)),
          more: compared(ctx, total / 60, before === undefined ? undefined : before / 60, duration),
        },
        readout: (i) => {
          const slot = slots[i] as Slot;
          const stack = stacks[i];
          if (!stack || !("parts" in stack)) {
            return { number: NOTHING, words: t.nothingOn(slotWhen(slot, grain)) };
          }
          const sum = Object.values(stack.parts).reduce((a, b) => a + b, 0);
          const parts = ZONE_LAYERS.filter((l) => (stack.parts[l.key] ?? 0) > 0)
            .map((l) => x.zonePart(l.name, duration((stack.parts[l.key] ?? 0) * 60)))
            .join(", ");
          return { number: duration(sum * 60), words: x.zonesWeek(slotWhen(slot, grain), parts) };
        },
        summary: x.zonesSummary(rangeWords(ctx), duration(total / 60)),
        dates: footDates(slots, grain),
        slots,
        height: 160,
      },
    ],
  };
}

/** Each training section's model, or null when the range has nothing for it. */
export function trainingModel(
  key: TrainingSectionKey,
  view: TrainingTrendsView,
  ctx: Context,
): TrainingSectionModel | "loading" | "failed" | null {
  const data = view.sections[key];
  if (data === "loading" || data === "failed") return data;
  switch (key) {
    case "trainingDays":
      return trainingDaysSection(data as Rows<TrainingDay>, ctx);
    case "strength":
      return strengthSection(data as Rows<StrengthDay>, view, ctx);
    case "distance":
      return distanceSection(data as Rows<DistanceRow>, view, ctx);
    case "zones":
      return zonesSection(data as Rows<ZoneDay>, ctx);
  }
}
