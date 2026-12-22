import { distanceBetween, METRES_PER_MILE, movingAt, type Track } from "@fitnessflare/schema";

/*
 * A track's shape on a phone (feature spec §66.1): the distance along it,
 * the line fitted true to shape into its card, the whole-mile or kilometre
 * marks, a scale bar, and the evenly spaced samples the profile and the
 * heart-rate chart share, so one press marks the same moment on all three.
 */

/** Metres along the track at each point: the device's own where it gave them, else from the places. */
export function distanceAlong(track: Track): number[] | null {
  const n = track.t.length;
  const dist = track.dist;
  if (dist?.some((d) => d !== null)) {
    let last = 0;
    return dist.map((d) => {
      last = d ?? last;
      return last;
    });
  }
  const { lat, lon } = track;
  if (!lat || !lon) return null;
  // Across a pause too: the member got from one place to the other.
  const along = [0];
  for (let i = 1; i < n; i += 1) {
    const [a, b, c, d] = [lat[i - 1], lon[i - 1], lat[i], lon[i]];
    const step = a == null || b == null || c == null || d == null ? 0 : distanceBetween(a, b, c, d);
    along.push((along[i - 1] ?? 0) + step);
  }
  return along;
}

/** A moment along the track: where it is, and what it holds. */
export type Sample = {
  /** The nearest point of the track. */
  index: number;
  metres: number;
  /** Moving seconds from the start. */
  seconds: number;
  ele: number | null;
  hr: number | null;
};

/**
 * `count` samples evenly spaced along the track's distance (or its time,
 * when it has no distance), each taken from the nearest point at or after
 * its place.
 */
export function samplesOf(track: Track, count: number): Sample[] {
  const along = distanceAlong(track);
  const moving = movingAt(track);
  const n = track.t.length;
  if (n === 0) return [];
  const axis = along ?? moving;
  const total = axis[n - 1] ?? 0;
  const samples: Sample[] = [];
  let i = 0;
  for (let k = 0; k < count; k += 1) {
    const at = count === 1 ? 0 : (total * k) / (count - 1);
    while (i < n - 1 && (axis[i] ?? 0) < at) i += 1;
    samples.push({
      index: i,
      metres: along?.[i] ?? 0,
      seconds: moving[i] ?? 0,
      ele: track.ele?.[i] ?? null,
      hr: track.hr?.[i] ?? null,
    });
  }
  return samples;
}

/** A point of the line, in pixels. */
export type Pixel = { x: number; y: number };

/**
 * The track's places fitted into a box, true to shape: north up, and east
 * and north scaled alike at the track's own latitude, so a square mile is
 * a square. Null for a track with no places. `metresPerPixel` is for the
 * scale bar.
 */
export function projectTrack(
  track: Track,
  width: number,
  maxHeight: number,
  margin: number,
): { points: (Pixel | null)[]; height: number; metresPerPixel: number } | null {
  const { lat, lon } = track;
  if (!lat || !lon) return null;
  const known = lat
    .map((a, i) => (a !== null && lon[i] != null ? [a, lon[i] as number] : null))
    .filter((p): p is [number, number] => p !== null);
  if (known.length < 2) return null;
  const lats = known.map((p) => p[0]);
  const lons = known.map((p) => p[1]);
  const [south, north] = [Math.min(...lats), Math.max(...lats)];
  const [west, east] = [Math.min(...lons), Math.max(...lons)];
  const midLat = ((south + north) / 2) * (Math.PI / 180);
  const metresPerDegree = 111_320;
  // East and north, in metres from the south-west corner.
  const spanX = Math.max((east - west) * Math.cos(midLat) * metresPerDegree, 1);
  const spanY = Math.max((north - south) * metresPerDegree, 1);
  const innerW = Math.max(width - margin * 2, 1);
  const scale = Math.min(innerW / spanX, (maxHeight - margin * 2) / spanY);
  const height = Math.max(Math.round(spanY * scale + margin * 2), 96);
  const offsetX = margin + (innerW - spanX * scale) / 2;
  const offsetY = (height - spanY * scale) / 2;
  const points = lat.map((a, i) => {
    const o = lon[i];
    if (a === null || o == null) return null;
    const x = (o - west) * Math.cos(midLat) * metresPerDegree;
    const y = (a - south) * metresPerDegree;
    return { x: offsetX + x * scale, y: height - offsetY - y * scale };
  });
  return { points, height, metresPerPixel: 1 / scale };
}

/** Metres in a mile or a kilometre. */
export const unitMetres = (unit: "mi" | "km") => (unit === "mi" ? METRES_PER_MILE : 1000);

/** The point at each whole mile or kilometre, numbered from 1; none past the end. */
export function wholeMarks(along: number[], unit: "mi" | "km"): { n: number; index: number }[] {
  const step = unitMetres(unit);
  const total = along.at(-1) ?? 0;
  const marks: { n: number; index: number }[] = [];
  let i = 0;
  for (let n = 1; n * step <= total; n += 1) {
    while (i < along.length - 1 && (along[i] ?? 0) < n * step) i += 1;
    marks.push({ n, index: i });
  }
  return marks;
}

/** A round length for the scale bar, at most `maxPixels` long: in the unit, or a fraction of it. */
export function scaleBar(
  metresPerPixel: number,
  maxPixels: number,
  unit: "mi" | "km",
): { value: number; pixels: number } {
  const steps = [0.05, 0.1, 0.2, 0.25, 0.5, 1, 2, 5, 10, 20, 50];
  const unitM = unitMetres(unit);
  let best = { value: steps[0] ?? 0.05, pixels: ((steps[0] ?? 0.05) * unitM) / metresPerPixel };
  for (const value of steps) {
    const pixels = (value * unitM) / metresPerPixel;
    if (pixels <= maxPixels) best = { value, pixels };
  }
  return best;
}
