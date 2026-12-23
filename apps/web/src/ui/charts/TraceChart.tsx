import { area, curveLinear, line } from "d3-shape";
import { type ChartBase, ChartFrame } from "./ChartFrame";
import { valueAxis } from "./geometry";

/**
 * A trace along an activity (T3.21; feature spec §64, §66.1): many slots
 * joined by one line with no dots, such as elevation along the track or
 * heart rate over the activity, in Trends' frame and with its rules. A slot
 * with no value breaks the line. `fill` shades under it, for elevation. The
 * marked slot has a dot.
 */
export function TraceChart({
  values,
  fill = false,
  tick,
  gutter,
  height = 120,
  ...base
}: ChartBase & {
  values: (number | null)[];
  fill?: boolean;
  tick: (value: number) => string;
  gutter?: number;
}) {
  const shown = values.filter((v): v is number => v !== null);
  const axis = valueAxis(shown, height, { fromZero: false });
  const foot = axis.y(axis.ticks[0] ?? 0);
  const marked = base.mark === null ? null : (values[base.mark] ?? null);
  return (
    <ChartFrame
      {...base}
      height={height}
      gutter={gutter}
      count={values.length}
      ticks={axis.ticks.map((value) => ({ y: axis.y(value), label: tick(value) }))}
    >
      {(plot) => {
        const defined = (v: number | null): v is number => v !== null;
        const joined = line<number | null>()
          .defined(defined)
          .x((_, i) => plot.centre(i))
          .y((v) => axis.y(v ?? 0))
          .curve(curveLinear);
        const under = area<number | null>()
          .defined(defined)
          .x((_, i) => plot.centre(i))
          .y0(foot)
          .y1((v) => axis.y(v ?? 0))
          .curve(curveLinear);
        return (
          <>
            {fill ? <path d={under(values) ?? ""} className="fill-accent" opacity={0.16} /> : null}
            <path
              d={joined(values) ?? ""}
              fill="none"
              className="stroke-accent"
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {base.mark !== null && marked !== null ? (
              <circle
                cx={plot.centre(base.mark)}
                cy={axis.y(marked)}
                r={4.5}
                className="fill-accent stroke-surface"
                strokeWidth={2}
              />
            ) : null}
          </>
        );
      }}
    </ChartFrame>
  );
}
