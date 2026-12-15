import { curveLinear, curveMonotoneX, line } from "d3-shape";
import { type ChartBase, ChartFrame } from "./ChartFrame";
import { valueAxis } from "./geometry";

/** A point on a line chart: its value; for a kind taken several times a day, the day's lowest and highest. */
export type LinePoint = {
  value: number;
  low?: number;
  high?: number;
  /** Drawn as a ring rather than a dot: an estimated body fat (§30.2). */
  hollow?: boolean;
};

/**
 * A line with points (T2.11; feature spec §30.2): weight, a measurement or
 * a vital, mood and energy. The axis fits the values and does not start at
 * zero. A day taken several times has a bar from its lowest to its highest
 * behind its point. `smooth` draws a line through the given values (weight's
 * seven-day mean) in place of joining the points. A goal is a quiet dashed
 * line across, drawn only when it is within the chart.
 */
export function LineChart({
  points,
  smooth,
  goal,
  fixed,
  tick,
  gutter,
  height = 160,
  ...base
}: ChartBase & {
  points: (LinePoint | null)[];
  smooth?: (number | null)[];
  goal?: number | null;
  /** A fixed scale, such as mood's 1 to 5. */
  fixed?: [number, number];
  tick: (value: number) => string;
  gutter?: number;
}) {
  const shown = points.filter((p): p is LinePoint => p !== null);
  // The smoothed line is fitted too: its first days carry the days before the
  // range, so it can start above or below every point (T2.22).
  const values = [
    ...shown.flatMap((p) => [p.value, p.low ?? p.value, p.high ?? p.value]),
    ...(smooth ?? []).filter((v): v is number => v !== null),
  ];
  const axis = valueAxis(values, height, { fromZero: false, fixed });
  const [top, foot] = [axis.y(axis.ticks.at(-1) ?? 0), axis.y(axis.ticks[0] ?? 0)];
  const goalShown =
    goal !== null && goal !== undefined && axis.y(goal) >= top - 1 && axis.y(goal) <= foot + 1;
  const dim = (i: number) => (base.mark === null || base.mark === i ? 1 : 0.4);

  return (
    <ChartFrame
      {...base}
      height={height}
      gutter={gutter}
      count={points.length}
      ticks={axis.ticks.map((value) => ({ y: axis.y(value), label: tick(value) }))}
    >
      {(plot) => {
        const joined = line<[number, number]>()
          .x((d) => d[0])
          .y((d) => d[1])
          // A smoothed line is drawn as a curve; readings are joined straight, so no shape is invented between them.
          .curve(smooth ? curveMonotoneX : curveLinear);
        const through = smooth
          ? smooth.flatMap((v, i): [number, number][] =>
              v === null ? [] : [[plot.centre(i), axis.y(v)]],
            )
          : points.flatMap((p, i): [number, number][] =>
              p === null ? [] : [[plot.centre(i), axis.y(p.value)]],
            );
        const radius = Math.max(Math.min(plot.band / 3, 4), 2);
        return (
          <>
            {goalShown ? (
              <line
                x1={0}
                x2={plot.width}
                y1={axis.y(goal)}
                y2={axis.y(goal)}
                className="stroke-ink-secondary"
                strokeWidth={1.5}
                strokeDasharray="4 3"
              />
            ) : null}
            {points.map((p, i) =>
              p && p.low !== undefined && p.high !== undefined && p.high > p.low ? (
                <line
                  // biome-ignore lint/suspicious/noArrayIndexKey: a slot is its place along the chart.
                  key={`range-${i}`}
                  x1={plot.centre(i)}
                  x2={plot.centre(i)}
                  y1={axis.y(p.low)}
                  y2={axis.y(p.high)}
                  className="stroke-accent"
                  strokeWidth={Math.max(Math.min(plot.barWidth, 6), 2)}
                  strokeLinecap="round"
                  opacity={0.35 * dim(i)}
                />
              ) : null,
            )}
            {through.length > 1 ? (
              <path
                d={joined(through) ?? ""}
                fill="none"
                className="stroke-accent"
                strokeWidth={smooth ? 2.5 : 2}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            ) : null}
            {points.map((p, i) =>
              p ? (
                <circle
                  // biome-ignore lint/suspicious/noArrayIndexKey: as above.
                  key={i}
                  cx={plot.centre(i)}
                  cy={axis.y(p.value)}
                  r={p.hollow ? radius : smooth ? radius * 0.8 : radius}
                  className={p.hollow ? "fill-surface stroke-accent" : "fill-accent"}
                  strokeWidth={p.hollow ? 2 : 0}
                  opacity={dim(i)}
                />
              ) : null,
            )}
          </>
        );
      }}
    </ChartFrame>
  );
}
