import { type MapBounds, PMTILES_HEADER_BYTES, pmtilesBounds } from "@fitnessflare/schema";
import type { Scope } from "../core/scope";

/*
 * The install's map tiles file (T3.24, feature spec §66.2), through a
 * scope's `mapTiles()`: the owner's named exception, one fixed object that
 * is nobody's. Read only. Any member's scope reads it, read-only ones too.
 */

export type MapFileFound = {
  sizeBytes: number;
  bounds: MapBounds;
  etag: string;
  uploadedAt: string;
};

/** The file in the bucket and the area its header names, or null when there is none or it is not PMTiles. */
export async function mapFile(scope: Scope): Promise<MapFileFound | null> {
  const head = await scope.mapTilesHead();
  if (head === null || head.size < PMTILES_HEADER_BYTES) return null;
  const start = await scope.mapTiles({ offset: 0, length: PMTILES_HEADER_BYTES });
  if (start === null) return null;
  const bounds = pmtilesBounds(new Uint8Array(await start.arrayBuffer()));
  if (bounds === null) return null;
  return {
    sizeBytes: head.size,
    bounds,
    etag: head.httpEtag,
    uploadedAt: head.uploaded.toISOString(),
  };
}

/** A byte range of the file (or the whole), as R2 gives it; null when there is none. */
export async function mapTiles(
  scope: Scope,
  range?: R2Range | Headers,
): Promise<R2ObjectBody | null> {
  return await scope.mapTiles(range);
}
