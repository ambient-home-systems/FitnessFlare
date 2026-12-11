import {
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { bands, plotWidth, slotAt, stepMark } from "./geometry";

/** A phone's column less the screen's and the card's padding: the width before the first measure. */
const FIRST_WIDTH = 334;

/** The plot as a shape draws in it: its size and where each slot sits across it. */
export type Plot = ReturnType<typeof bands> & { width: number; height: number };

/** What every chart is given, whatever its shape. */
export type ChartBase = {
  /** The chart in a sentence or two, for a screen reader (§30.3): one image with its summary. */
  summary: string;
  /** The first, middle and last slot's dates, along the foot. */
  dates: readonly [string, string, string];
  /** The slot under a finger or the arrow keys, or null. The card shows it above the chart. */
  mark: number | null;
  onMark: (slot: number | null) => void;
  /** The plot's height in pixels. */
  height?: number;
};

/** The width the chart is given by its card, measured, and followed as it changes. */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(FIRST_WIDTH);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => {
      if (element.clientWidth > 0) setWidth(element.clientWidth);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/**
 * What every Trends chart sits in (T2.11; feature spec §30.3): the plot
 * drawn at the width it is given, at most three lines across with their
 * values in a gutter on the right, the first, middle and last dates along
 * the foot, and the mark.
 *
 * Pressing or dragging along the chart marks the nearest slot; lifting the
 * finger clears it. A drag up or down still scrolls the page (`pan-y`).
 * From a keyboard the chart is one thing to focus, and the arrow keys move
 * the mark a slot at a time. To a screen reader it is one image with its
 * summary. Nothing is animated.
 */
export function ChartFrame({
  count,
  ticks,
  gutter = 44,
  summary,
  dates,
  mark,
  onMark,
  height = 160,
  children,
}: Omit<ChartBase, "height"> & {
  height?: number;
  count: number;
  /** The lines across: where each sits and its value as words. */
  ticks: { y: number; label: string }[];
  /** Room on the right for the values, in pixels. */
  gutter?: number;
  children: (plot: Plot) => ReactNode;
}) {
  const [ref, width] = useWidth();
  const pressing = useRef(false);
  const inner = plotWidth(width, gutter);
  const plot: Plot = { ...bands(count, inner), width: inner, height };

  const markAt = (event: PointerEvent<HTMLDivElement>) => {
    const left = event.currentTarget.getBoundingClientRect().left;
    onMark(slotAt(event.clientX - left, count, inner));
  };
  const release = () => {
    pressing.current = false;
    onMark(null);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      onMark(null);
      return;
    }
    const next = stepMark(mark, event.key, count);
    if (next !== mark) {
      event.preventDefault();
      onMark(next);
    }
  };

  return (
    <div>
      <div
        ref={ref}
        role="img"
        aria-label={summary}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: the chart is one thing to focus, so the arrow keys can move its mark (§30.3).
        tabIndex={0}
        onKeyDown={onKeyDown}
        onBlur={() => onMark(null)}
        onPointerDown={(event) => {
          pressing.current = true;
          event.currentTarget.setPointerCapture?.(event.pointerId);
          markAt(event);
        }}
        onPointerMove={(event) => {
          if (pressing.current) markAt(event);
        }}
        onPointerUp={release}
        onPointerCancel={release}
        className="relative touch-pan-y select-none"
        style={{ height }}
      >
        <svg
          width={width}
          height={height}
          aria-hidden="true"
          focusable="false"
          className="block overflow-visible"
        >
          {ticks.map((tick) => (
            <line
              key={tick.y}
              x1={0}
              x2={inner}
              y1={tick.y}
              y2={tick.y}
              className="stroke-rule"
              strokeWidth={1}
            />
          ))}
          {children(plot)}
          {mark !== null ? (
            <line
              x1={plot.centre(mark)}
              x2={plot.centre(mark)}
              y1={0}
              y2={height}
              className="stroke-ink-secondary"
              strokeWidth={1}
            />
          ) : null}
        </svg>
        {ticks.map((tick) => (
          <span
            key={tick.y}
            aria-hidden="true"
            className="absolute -translate-y-1/2 pl-1.5 text-footnote whitespace-nowrap text-ink-secondary"
            style={{ top: tick.y, left: inner }}
          >
            {tick.label}
          </span>
        ))}
      </div>
      <div
        aria-hidden="true"
        className="mt-1 grid grid-cols-3 gap-1 text-footnote text-ink-secondary"
        style={{ paddingRight: gutter }}
      >
        <span>{dates[0]}</span>
        <span className="text-center">{dates[1]}</span>
        <span className="text-right">{dates[2]}</span>
      </div>
    </div>
  );
}

/**
 * The line above a chart (§30.1, §30.3): the headline, a number with its
 * unit and words, or, while a slot is marked, that slot's date and value in
 * its place. No box floats over the chart. It is spoken as it changes.
 */
export function ChartReadout({
  number,
  unit,
  words,
  more,
  small = false,
}: {
  number: string;
  unit?: string;
  words: string;
  /** A second line, such as the comparison with the range before. */
  more?: string | null;
  /** For the smaller charts under a section's main one. */
  small?: boolean;
}) {
  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className={small ? "min-h-[2.6rem]" : "min-h-[4.2rem]"}
    >
      <p>
        <span className={small ? "text-body font-bold" : "text-title1 font-extrabold"}>
          {number}
        </span>
        {unit ? (
          <span className="ml-1 text-subhead font-semibold text-ink-secondary">{unit}</span>
        ) : null}
      </p>
      <p className="text-footnote text-ink-secondary">{words}</p>
      {more ? <p className="text-footnote text-ink">{more}</p> : null}
    </div>
  );
}
