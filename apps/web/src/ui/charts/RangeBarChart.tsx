import { type ChartBase, ChartFrame } from "./ChartFrame";
import { valueAxis } from "./geometry";

/**
 * A pair a day (T2.11; feature spec §30.2): blood pressure, as a bar from
 * the day's mean diastolic to its mean systolic, with a cap at each end. No
 * band or line of any kind is drawn behind it: the app is a record (§18.4).
 */
export function RangeBarChart({
  pairs,
  tick,
  height = 160,
  ...base
}: ChartBase & {
  pairs: ({ high: number; low: number } | null)[];
  tick: (value: number) => string;
}) {
  const values = pairs.flatMap((p) => (p ? [p.high, p.low] : []));
  const axis = valueAxis(values, height, { fromZero: false });
  return (
    <ChartFrame
      {...base}
      height={height}
      count={pairs.length}
      ticks={axis.ticks.map((value) => ({ y: axis.y(value), label: tick(value) }))}
    >
      {(plot) => {
        const width = Math.max(Math.min(plot.barWidth, 8), 2);
        return pairs.map((p, i) =>
          p ? (
            <line
              // biome-ignore lint/suspicious/noArrayIndexKey: a slot is its place along the chart.
              key={i}
              x1={plot.centre(i)}
              x2={plot.centre(i)}
              y1={axis.y(p.low)}
              y2={axis.y(p.high)}
              className="stroke-accent"
              strokeWidth={width}
              strokeLinecap="round"
              opacity={base.mark === null || base.mark === i ? 1 : 0.4}
            />
          ) : null,
        );
      }}
    </ChartFrame>
  );
}
