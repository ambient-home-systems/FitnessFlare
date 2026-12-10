import { type ChartBase, ChartFrame } from "./ChartFrame";
import { barPath, steppedPath, valueAxis } from "./geometry";

/** The colour a series is drawn in: the accent for the member's own values, or a macro's own. */
export type Tone = "accent" | "protein" | "carbs" | "fat";

export const TONE_FILL: Record<Tone, string> = {
  accent: "fill-accent",
  protein: "fill-protein",
  carbs: "fill-carbs",
  fat: "fill-fat",
};

/**
 * Bars against a goal (T2.11; feature spec §30.2): a bar a slot, a gap where
 * nothing was logged, never a zero. A goal is a quiet stepped line in
 * secondary ink, dashed, so it is told from the bars by shape as well as
 * colour; a slot with no goal has a bar and no line. `targets` draws a mark
 * across each bar instead, for a fast against its own target.
 */
export function BarChart({
  values,
  goals,
  targets,
  tone = "accent",
  tick,
  height = 160,
  ...base
}: ChartBase & {
  values: (number | null)[];
  goals?: (number | null)[];
  targets?: (number | null)[];
  tone?: Tone;
  /** A value on the axis as words. */
  tick: (value: number) => string;
}) {
  const all = [...values, ...(goals ?? []), ...(targets ?? [])].filter(
    (v): v is number => v !== null,
  );
  const axis = valueAxis(all, height);
  const foot = axis.y(0);
  return (
    <ChartFrame
      {...base}
      height={height}
      count={values.length}
      ticks={axis.ticks.map((value) => ({ y: axis.y(value), label: tick(value) }))}
    >
      {(plot) => (
        <>
          {values.map((value, i) =>
            value === null ? null : (
              <path
                // biome-ignore lint/suspicious/noArrayIndexKey: a slot is its place along the chart.
                key={i}
                d={barPath(plot.centre(i) - plot.barWidth / 2, axis.y(value), plot.barWidth, foot)}
                className={TONE_FILL[tone]}
                opacity={base.mark === null || base.mark === i ? 1 : 0.4}
              />
            ),
          )}
          {goals ? (
            <path
              d={steppedPath(goals, plot.x0, plot.band, axis.y)}
              fill="none"
              className="stroke-ink-secondary"
              strokeWidth={1.5}
              strokeDasharray="4 3"
            />
          ) : null}
          {targets?.map((target, i) =>
            target === null ? null : (
              <line
                // biome-ignore lint/suspicious/noArrayIndexKey: as above.
                key={i}
                x1={plot.centre(i) - Math.min(plot.band * 0.45, plot.barWidth / 2 + 4)}
                x2={plot.centre(i) + Math.min(plot.band * 0.45, plot.barWidth / 2 + 4)}
                y1={axis.y(target)}
                y2={axis.y(target)}
                className="stroke-ink"
                strokeWidth={2}
                strokeLinecap="round"
              />
            ),
          )}
        </>
      )}
    </ChartFrame>
  );
}
