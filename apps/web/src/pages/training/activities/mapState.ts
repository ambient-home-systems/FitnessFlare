import {
  boundsInside,
  type MapBounds,
  type MemberMapResponse,
  type Track,
} from "@fitnessflare/schema";
import type { MapState } from "./types";

/*
 * Whether the map goes under a track (feature spec §66.2): only when the
 * install has its own tiles file and the whole track lies inside its area;
 * then "Map" or "Line only", as the member chose on this screen.
 */

export type MapView = "map" | "lineOnly";

/** The area a track's places cover, as [west, south, east, north]; null with no places. */
export function trackBounds(track: Track): MapBounds | null {
  const { lat, lon } = track;
  if (!lat || !lon) return null;
  let [west, south, east, north] = [180, 90, -180, -90];
  let any = false;
  lat.forEach((a, i) => {
    const o = lon[i];
    if (a === null || o == null) return;
    any = true;
    west = Math.min(west, o);
    east = Math.max(east, o);
    south = Math.min(south, a);
    north = Math.max(north, a);
  });
  return any ? [west, south, east, north] : null;
}

export function mapStateFor(
  map: MemberMapResponse["map"],
  bounds: MapBounds | null,
  view: MapView,
  failed: boolean,
): MapState {
  if (map === null || bounds === null) return null;
  if (!boundsInside(bounds, map.bounds)) return "outside";
  if (failed) return "failed";
  return view;
}
