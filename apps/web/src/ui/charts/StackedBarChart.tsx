import { useId } from "react";
import { type ChartBase, ChartFrame } from "./ChartFrame";
import { barPath, valueAxis } from "./geometry";

/**
 * A layer of a stack, from the foot up, and how it is drawn: solid, hatched
 * or outlined, so a layer is told by pattern and order as well as colour
 * (§30.2). `fill` and `stroke` are token classes.
 */
export type Layer = {
  key: string;
  name: string;
  look: "solid" | "hatch" | "outline";
  fill: string;
  stroke: string;
};

/** A slot of a stacked chart: a plain total, or its layers' values. */
export type Stack = { total: number } | { parts: Record<string, number> } | null;

const GAP = 1.5;

function totalOf(stack: Stack, layers: Layer[]): number {
  if (!stack) return 0;
  return "total" in stack
    ? stack.total
    : layers.reduce((sum, l) => sum + (stack.parts[l.key] ?? 0), 0);
}

/** A layer's swatch, for the key under a chart. */
export function LayerSwatch({ layer, patternId }: { layer: Layer; patternId: string }) {
  return (
    <svg width={14} height={14} aria-hidden="true" focusable="false" className="flex-none">
      <rect
        x={1}
        y={1}
        width={12}
        height={12}
        rx={3}
        fill={layer.look === "hatch" ? `url(#${patternId}-${layer.key})` : undefined}
        className={
          layer.look === "solid"
            ? layer.fill
            : layer.look === "outline"
              ? `fill-surface ${layer.stroke}`
              : layer.stroke
        }
        strokeWidth={layer.look === "hatch" ? 1 : layer.look === "outline" ? 1.5 : 0}
      />
    </svg>
  );
}

/** The patterns a hatched layer is drawn with, for the chart and its key. */
export function LayerPatterns({ layers, id }: { layers: Layer[]; id: string }) {
  return (
    <svg width={0} height={0} aria-hidden="true" focusable="false" className="absolute">
      <defs>
        {layers
          .filter((l) => l.look === "hatch")
          .map((l) => (
            <pattern
              key={l.key}
              id={`${id}-${l.key}`}
              width={5}
              height={5}
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <rect width={5} height={5} className="fill-surface" />
              <line x1={0} y1={0} x2={0} y2={5} className={l.stroke} strokeWidth={3} />
            </pattern>
          ))}
      </defs>
    </svg>
  );
}

/**
 * Stacked bars (T2.11; feature spec §30.2): sleep, a bar a day woken, its
 * total; a night with stages is stacked by stage in a fixed order from the
 * foot, each layer a hair apart. A night without stages is a plain bar in
 * the accent. The key names every layer in the same order.
 */
export function StackedBarChart({
  stacks,
  layers,
  tick,
  height = 160,
  ...base
}: ChartBase & {
  stacks: Stack[];
  layers: Layer[];
  tick: (value: number) => string;
}) {
  const id = useId().replace(/:/g, "");
  const axis = valueAxis(
    stacks.map((s) => totalOf(s, layers)),
    height,
  );
  const foot = axis.y(0);
  return (
    <>
      <LayerPatterns layers={layers} id={id} />
      <ChartFrame
        {...base}
        height={height}
        count={stacks.length}
        ticks={axis.ticks.map((value) => ({ y: axis.y(value), label: tick(value) }))}
      >
        {(plot) =>
          stacks.map((stack, i) => {
            if (!stack) return null;
            const x = plot.centre(i) - plot.barWidth / 2;
            const opacity = base.mark === null || base.mark === i ? 1 : 0.4;
            if ("total" in stack) {
              return (
                <path
                  // biome-ignore lint/suspicious/noArrayIndexKey: a slot is its place along the chart.
                  key={i}
                  d={barPath(x, axis.y(stack.total), plot.barWidth, foot)}
                  className="fill-accent"
                  opacity={opacity}
                />
              );
            }
            let below = 0;
            return (
              // biome-ignore lint/suspicious/noArrayIndexKey: as above.
              <g key={i} opacity={opacity}>
                {layers.map((layer, n) => {
                  const value = stack.parts[layer.key] ?? 0;
                  if (value <= 0) return null;
                  const bottom = axis.y(below) - (below > 0 ? GAP : 0);
                  below += value;
                  const top = axis.y(below);
                  const last =
                    n === layers.length - 1 ||
                    layers.slice(n + 1).every((l) => !(stack.parts[l.key] ?? 0));
                  const d = last
                    ? barPath(x, top, plot.barWidth, bottom)
                    : `M${x},${bottom} V${top} H${x + plot.barWidth} V${bottom} Z`;
                  return (
                    <path
                      key={layer.key}
                      d={d}
                      fill={layer.look === "hatch" ? `url(#${id}-${layer.key})` : undefined}
                      className={
                        layer.look === "solid"
                          ? layer.fill
                          : layer.look === "outline"
                            ? `fill-surface ${layer.stroke}`
                            : layer.stroke
                      }
                      strokeWidth={layer.look === "solid" ? 0 : 1}
                    />
                  );
                })}
              </g>
            );
          })
        }
      </ChartFrame>
    </>
  );
}

/** The key under a stacked chart: every layer, in order from the foot, with its swatch. */
export function LayerKey({ layers, label }: { layers: Layer[]; label: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <>
      <LayerPatterns layers={layers} id={id} />
      <ul aria-label={label} className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-footnote">
        {layers.map((layer) => (
          <li key={layer.key} className="flex items-center gap-1.5">
            <LayerSwatch layer={layer} patternId={id} />
            {layer.name}
          </li>
        ))}
      </ul>
    </>
  );
}
