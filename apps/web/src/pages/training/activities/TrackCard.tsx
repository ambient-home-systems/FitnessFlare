import type { Sport, Track } from "@fitnessflare/schema";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { strings } from "../../../strings";
import { Card } from "../../../ui/Card";
import { TraceChart } from "../../../ui/charts/TraceChart";
import { Segmented } from "../../../ui/Segmented";
import { climbText, clockText, distanceText, wholeDistance } from "./format";
import { distanceAlong, projectTrack, type Sample, scaleBar, wholeMarks } from "./trackGeometry";
import type { ActivityUnits, MapState } from "./types";

const t = strings.activities.track;

/** The width the card gives the line, measured, as the charts measure theirs. */
function useWidth(first: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(first);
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

const MARGIN = 20;
const MAX_HEIGHT = 260;
/** The strip under the line that holds the scale bar, so no label falls on it. */
const SCALE_STRIP = 22;
/** A whole-distance mark this near the start or the end would hide its marker. */
const MARK_CLEARANCE = 18;

/**
 * The line of a track (feature spec §66.1), drawn by this app's own SVG from
 * the display copy: true to shape with north up, the start and end told
 * apart by shape and named, a numbered mark at each whole mile or kilometre,
 * a scale bar, and a pause drawn as a break joined by a dashed line. No
 * streets, names or background. Small, it is review's glance (§63.3).
 */
export function TrackLine({
  track,
  unit,
  summary,
  markIndex = null,
  small = false,
  layer,
}: {
  track: Track;
  unit: ActivityUnits["distance"];
  /** The track in a sentence, for a screen reader: one image. */
  summary: string;
  /** The point marked from a chart, or null. */
  markIndex?: number | null;
  small?: boolean;
  /** What is drawn under the line: the map, when there is one (§66.2). */
  layer?: ReactNode;
}) {
  const [ref, width] = useWidth(334);
  const shape = projectTrack(track, width, small ? 140 : MAX_HEIGHT, small ? 12 : MARGIN);
  if (!shape) return null;
  const { points, height } = shape;
  const breaks = new Set(track.segments);
  // The parts of the recording, each joined to the next by a dashed line.
  const parts: string[] = [];
  const joins: [number, number][] = [];
  let current = "";
  let lastPoint: number | null = null;
  points.forEach((p, i) => {
    if (!p) return;
    if (breaks.has(i) && lastPoint !== null) {
      parts.push(current);
      joins.push([lastPoint, i]);
      current = "";
    }
    current += `${current === "" ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    lastPoint = i;
  });
  if (current !== "") parts.push(current);
  const first = points.find((p) => p !== null) ?? null;
  const last = [...points].reverse().find((p) => p !== null) ?? null;
  const along = distanceAlong(track);
  const clear = (x: number, y: number) =>
    [first, last].every((end) => !end || Math.hypot(end.x - x, end.y - y) >= MARK_CLEARANCE);
  const marks =
    small || !along
      ? []
      : wholeMarks(along, unit).filter((mark) => {
          const p = points[mark.index];
          return p ? clear(p.x, p.y) : false;
        });
  const bar = scaleBar(shape.metresPerPixel, width * 0.3, unit);
  const marked = markIndex === null ? null : (points[markIndex] ?? null);
  const together = first && last ? Math.hypot(first.x - last.x, first.y - last.y) < 24 : false;

  return (
    <div ref={ref} role="img" aria-label={summary} className="relative">
      {layer ? <div className="absolute inset-0 overflow-hidden rounded-sm">{layer}</div> : null}
      <svg
        width={width}
        height={small ? height : height + SCALE_STRIP}
        aria-hidden="true"
        focusable="false"
        className="relative block"
      >
        {joins.map(([a, b]) => {
          const [pa, pb] = [points[a], points[b]];
          return pa && pb ? (
            <line
              key={`join-${a}`}
              x1={pa.x}
              y1={pa.y}
              x2={pb.x}
              y2={pb.y}
              className="stroke-accent"
              strokeWidth={2}
              strokeDasharray="4 4"
            />
          ) : null;
        })}
        {parts.map((d) => (
          <path
            key={d.slice(0, 40)}
            d={d}
            fill="none"
            className="stroke-accent"
            strokeWidth={small ? 2.5 : 3}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ))}
        {marks.map((mark) => {
          const p = points[mark.index];
          return p ? (
            <g key={mark.n}>
              <circle
                cx={p.x}
                cy={p.y}
                r={8}
                className="fill-surface stroke-ink"
                strokeWidth={1.5}
              />
              <text
                x={p.x}
                y={p.y}
                textAnchor="middle"
                dominantBaseline="central"
                className="fill-ink text-[10px] font-semibold"
              >
                {mark.n}
              </text>
            </g>
          ) : null;
        })}
        {first ? (
          <g>
            <circle
              cx={first.x}
              cy={first.y}
              r={6}
              className="fill-ink stroke-surface"
              strokeWidth={2}
            />
            {small ? null : (
              <text
                x={first.x + 10}
                y={first.y - 10}
                className="fill-ink text-footnote font-semibold"
              >
                {t.start}
              </text>
            )}
          </g>
        ) : null}
        {last ? (
          <g>
            <rect
              x={last.x - 5.5}
              y={last.y - 5.5}
              width={11}
              height={11}
              className="fill-ink stroke-surface"
              strokeWidth={2}
            />
            {small ? null : (
              <text
                x={last.x + 10}
                y={together ? last.y + 20 : last.y - 10}
                className="fill-ink text-footnote font-semibold"
              >
                {t.end}
              </text>
            )}
          </g>
        ) : null}
        {marked ? (
          <circle
            cx={marked.x}
            cy={marked.y}
            r={7}
            className="fill-accent stroke-surface"
            strokeWidth={3}
          />
        ) : null}
        {small ? null : (
          <g transform={`translate(${MARGIN / 2}, ${height + SCALE_STRIP / 2})`}>
            <line x1={0} x2={bar.pixels} y1={0} y2={0} className="stroke-ink" strokeWidth={2} />
            <line x1={0} x2={0} y1={-4} y2={0} className="stroke-ink" strokeWidth={2} />
            <line
              x1={bar.pixels}
              x2={bar.pixels}
              y1={-4}
              y2={0}
              className="stroke-ink"
              strokeWidth={2}
            />
            <text
              x={bar.pixels + 6}
              y={0}
              dominantBaseline="central"
              className="fill-ink-secondary text-footnote"
            >
              {wholeDistance(bar.value, unit)}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}

/** What the readout above the line says while a moment is marked. */
function markedWords(sample: Sample, unit: ActivityUnits["distance"]): string {
  return t.marked(
    distanceText(sample.metres, unit),
    clockText(sample.seconds),
    sample.ele === null ? null : climbText(sample.ele, unit),
    sample.hr === null ? null : Math.round(sample.hr),
  );
}

/**
 * The track's card on an activity (feature spec §64, §66): the line, with
 * "Line only" and "Map" when the install has a map, and the elevation
 * profile under it. A moment pressed on the profile or the heart-rate chart
 * is marked on the line too, and said above it.
 */
export function TrackCard({
  track,
  samples,
  sport,
  distanceM,
  ascentM,
  units,
  mark,
  onMark,
  map,
  mapLayer,
  onMap,
}: {
  track: Track;
  /** The moments the profile and the heart-rate chart share. */
  samples: Sample[];
  sport: Sport;
  distanceM: number | null;
  ascentM: number | null;
  units: ActivityUnits;
  mark: number | null;
  onMark: (slot: number | null) => void;
  map: MapState;
  /** The map itself, drawn by the page from the install's file; the line goes over it. */
  mapLayer?: ReactNode;
  onMap: (view: "map" | "lineOnly") => void;
}) {
  const unit = units.distance;
  const summary = t.summary(
    sport,
    distanceText(distanceM ?? 0, unit),
    ascentM === null ? null : climbText(ascentM, unit),
  );
  const marked = mark === null ? null : (samples[mark] ?? null);
  const elevation = samples.map((s) => s.ele);
  const hasElevation = elevation.some((v) => v !== null);
  const total = samples.at(-1)?.metres ?? 0;
  const low = Math.min(...elevation.filter((v): v is number => v !== null));
  const high = Math.max(...elevation.filter((v): v is number => v !== null));
  const switchable = map === "map" || map === "lineOnly";
  return (
    <Card>
      <h2 className="text-body font-bold">{t.title}</h2>
      {switchable ? (
        <div className="mt-3">
          <Segmented
            label={t.view}
            value={map}
            options={[
              { value: "lineOnly", label: t.lineOnly },
              { value: "map", label: t.map },
            ]}
            onChange={onMap}
          />
        </div>
      ) : null}
      <p aria-live="polite" className="mt-2 min-h-6 text-subhead text-ink-secondary">
        {marked ? markedWords(marked, unit) : ""}
      </p>
      <div className="mt-1">
        <TrackLine
          track={track}
          unit={unit}
          summary={summary}
          markIndex={marked?.index ?? null}
          layer={map === "map" ? mapLayer : undefined}
        />
      </div>
      {map === "failed" ? (
        <p className="mt-2 text-footnote text-ink-secondary">{t.mapFailed}</p>
      ) : null}
      {map === "outside" ? (
        <p className="mt-2 text-footnote text-ink-secondary">{t.outside}</p>
      ) : null}
      {hasElevation ? (
        <div className="mt-4">
          <h3 className="mb-2 text-subhead font-semibold">{t.elevation}</h3>
          <TraceChart
            values={elevation}
            fill
            tick={(value) => climbText(value, unit)}
            gutter={56}
            summary={t.elevationSummary(climbText(low, unit), climbText(high, unit))}
            dates={[
              distanceText(0, unit),
              distanceText(total / 2, unit),
              distanceText(total, unit),
            ]}
            mark={mark}
            onMark={onMark}
          />
        </div>
      ) : null}
    </Card>
  );
}
