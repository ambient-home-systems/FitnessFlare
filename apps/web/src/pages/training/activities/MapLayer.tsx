import { layers, namedFlavor } from "@protomaps/basemaps";
import { addProtocol, type ErrorEvent, Map as MapLibre } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { MapBounds, MemberMapResponse } from "@fitnessflare/schema";
import { Protocol } from "pmtiles";
import { useEffect, useRef } from "react";
import { mapTilesUrl } from "../../../api/activities";

/*
 * The map under a track (T3.24, feature spec §66.2), drawn from the
 * install's own tiles file by `maplibre-gl`, which this file alone loads, so
 * the library is fetched only when a map is shown. Every tile comes from the
 * app's own address through `pmtiles`, which asks for a range of the file at
 * a time; the style is built here (`@protomaps/basemaps`, for the tiles'
 * schema) and nothing is fetched from anywhere else.
 *
 * The map is fitted to the track's area with the same margin as the line
 * drawn over it, so the line lies on its roads; it is not dragged or pinched,
 * which would move it from under the line (a Default for the owner to see).
 * Names are left out until the app serves the fonts they are drawn with.
 */

/** The line's margin in `TrackCard`, so the map's area matches it. */
const MARGIN = 20;

/** Whether the app serves the fonts names need, under `/map/fonts/`. */
const LABELS = false;

let registered = false;
function protocol() {
  if (registered) return;
  addProtocol("pmtiles", new Protocol().tile);
  registered = true;
}

/** The theme set before the first render (`src/theme/`): a dark map in the dark. */
const dark = () => document.documentElement.dataset.theme === "dark";

export default function MapLayer({
  profileId,
  map,
  bounds,
  onFailed,
}: {
  profileId: string;
  map: NonNullable<MemberMapResponse["map"]>;
  bounds: MapBounds;
  onFailed: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const container = box.current;
    if (!container) return;
    let drawn: MapLibre | null = null;
    try {
      protocol();
      const flavor = namedFlavor(dark() ? "dark" : "light");
      const all = layers("protomaps", flavor, { lang: "en" });
      // The tiles file's address, with its tag so a replaced file is read afresh.
      const url = `pmtiles://${location.origin}${mapTilesUrl(profileId)}?v=${encodeURIComponent(map.etag)}`;
      drawn = new MapLibre({
        container,
        style: {
          version: 8,
          ...(LABELS ? { glyphs: `${location.origin}/map/fonts/{fontstack}/{range}.pbf` } : {}),
          sources: {
            protomaps: { type: "vector", url, attribution: map.credit },
          },
          layers: LABELS ? all : all.filter((layer) => layer.type !== "symbol"),
        },
        bounds: [
          [bounds[0], bounds[1]],
          [bounds[2], bounds[3]],
        ],
        fitBoundsOptions: { padding: MARGIN, animate: false },
        interactive: false,
        attributionControl: { compact: false },
      });
      drawn.on("error", (event: ErrorEvent) => {
        // A tile that failed is drawn as nothing; a map that cannot start says so.
        if (!drawn?.loaded() && event.error) onFailed();
      });
    } catch {
      onFailed();
    }
    return () => drawn?.remove();
  }, [profileId, map, bounds, onFailed]);
  return (
    // The line over it is the image a screen reader is told about (`TrackLine`).
    <div ref={box} aria-hidden="true" className="h-full w-full" />
  );
}
