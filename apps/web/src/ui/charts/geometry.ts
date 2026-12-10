import { scaleLinear } from "d3-scale";

/*
 * The arithmetic of Trends' charts (T2.11, the Phase 2 plan's §7.3): where a
 * day sits across the chart, where a value sits up it, and which few values
 * get a line across. Pure, so it is tested without drawing anything.
 */

/** Room at the top and foot of the plot, so a point or a bar's cap is never cut. */
export const PLOT_PAD = 6;

/** The plot's width once the gutter for the axis values is taken off. */
export function plotWidth(width: number, gutter: number): number {
  return Math.max(width - gutter, 1);
}

/** Across the chart: each of `count` slots is an equal band, and a mark sits at its centre. */
export function bands(count: number, width: number) {
  const band = width / Math.max(count, 1);
  return {
    band,
    x0: (i: number) => i * band,
    centre: (i: number) => i * band + band / 2,
    /** A bar's width in its band: most of it, at most 24 px, never under 1.5 px. */
    barWidth: Math.max(Math.min(band * 0.62, 24), 1.5),
  };
}

/** The slot under a point across the chart, or null when there is none. */
export function slotAt(x: number, count: number, width: number): number | null {
  if (count === 0 || width <= 0) return null;
  return Math.min(Math.max(Math.floor((x / width) * count), 0), count - 1);
}

/** Where a press along the chart moves the mark from the keyboard (§30.3): a day at a time. */
export function stepMark(mark: number | null, key: string, count: number): number | null {
  if (count === 0) return null;
  switch (key) {
    case "ArrowRight":
      return mark === null ? 0 : Math.min(mark + 1, count - 1);
    case "ArrowLeft":
      return mark === null ? count - 1 : Math.max(mark - 1, 0);
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return mark;
  }
}

/** The value axis: a scale from values to pixels down the plot, and at most three lines across. */
export type ValueAxis = { y: (value: number) => number; ticks: number[] };

/**
 * The value axis for a plot `height` pixels tall. Bars start at zero; a line
 * fits its values (`fromZero` false), as weight does (§30.2). The values
 * fill the plot with a little room above, and at most three round numbers
 * inside it get a line (the house style), so the tallest bar is never left
 * at half height for the sake of a round top.
 */
export function valueAxis(
  values: number[],
  height: number,
  { fromZero = true, fixed }: { fromZero?: boolean; fixed?: [number, number] } = {},
): ValueAxis {
  const finite = values.filter((v) => Number.isFinite(v));
  let low = fixed ? fixed[0] : fromZero ? 0 : Math.min(...finite);
  let high = fixed ? fixed[1] : Math.max(...finite, fromZero ? 0 : -Infinity);
  if (!Number.isFinite(low) || !Number.isFinite(high)) {
    low = 0;
    high = 1;
  }
  if (high === low) {
    // One value, or all the same: give it room either way.
    const room = Math.abs(high) * 0.05 || 1;
    high += room;
    if (!fromZero) low -= room;
  }
  if (!fixed) {
    const room = (high - low) * 0.08;
    high += room;
    if (!fromZero) low -= room;
  }
  const scale = scaleLinear().domain([low, high]);
  let ticks = fixed ? [low, (low + high) / 2, high] : scale.ticks(2);
  // A narrow span may hold one round number at that step: ask for a finer one.
  if (ticks.length < 2) ticks = scale.ticks(5);
  // d3 may offer four or more round numbers; keep the ends and the middle.
  if (ticks.length > 3) {
    ticks = [
      ticks[0] as number,
      ticks[Math.floor(ticks.length / 2)] as number,
      ticks.at(-1) as number,
    ];
  }
  scale.range([height - PLOT_PAD, PLOT_PAD]);
  return { y: (value) => scale(value), ticks };
}

/** A bar from the foot of the plot up to `top`, its top corners rounded. */
export function barPath(x: number, top: number, width: number, foot: number): string {
  const height = Math.max(foot - top, 0);
  const r = Math.min(width / 2, 3, height);
  return [
    `M${x},${foot}`,
    `V${top + r}`,
    `Q${x},${top} ${x + r},${top}`,
    `H${x + width - r}`,
    `Q${x + width},${top} ${x + width},${top + r}`,
    `V${foot}`,
    "Z",
  ].join(" ");
}

/**
 * A goal as a stepped line (§30.2): flat across each slot that has one, a
 * step where it changes, and a break where a slot has none.
 */
export function steppedPath(
  goals: (number | null)[],
  x0: (i: number) => number,
  band: number,
  y: (value: number) => number,
): string {
  const parts: string[] = [];
  let open = false;
  goals.forEach((goal, i) => {
    if (goal === null) {
      open = false;
      return;
    }
    const top = y(goal).toFixed(1);
    parts.push(`${open ? "V" : "M"}${open ? top : `${x0(i).toFixed(1)},${top}`}`);
    parts.push(`H${(x0(i) + band).toFixed(1)}`);
    open = true;
  });
  return parts.join(" ");
}
