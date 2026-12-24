import { z } from "zod";
import { Timestamp } from "./primitives";

/*
 * The map under a track (T3.24, feature spec §66.2): the install's own tiles
 * file, one PMTiles archive of the household's region that the owner puts in
 * the install's bucket outside the app. It is nobody's and holds no member's
 * data; every signed-in member reads it, and nothing in the app writes it
 * (the owner's named exception of 24 Dec 2026). Nothing about where anyone
 * ran leaves the app: the phone asks the app's own address for each tile.
 */

/** What the tiles' data asks to be credited with, until the owner or an admin corrects it. */
export const DEFAULT_MAP_CREDIT = "© OpenStreetMap contributors";

/** The longest credit line the screen takes. */
export const MAP_CREDIT_LENGTH = 200;

/** The bytes at the start of a PMTiles file (version 3) that say what it covers. */
export const PMTILES_HEADER_BYTES = 127;

/** An area as [west, south, east, north], in degrees. */
export const MapBounds = z.tuple([
  z.number().min(-180).max(180),
  z.number().min(-90).max(90),
  z.number().min(-180).max(180),
  z.number().min(-90).max(90),
]);
export type MapBounds = z.infer<typeof MapBounds>;

/**
 * The area a PMTiles file covers, from its header (version 3: the minimum
 * and maximum longitude and latitude, each a little-endian 32-bit integer
 * of ten-millionths of a degree, at bytes 102 to 117). Null for anything
 * that is not such a file, or whose area is not one.
 */
export function pmtilesBounds(header: Uint8Array): MapBounds | null {
  if (header.length < PMTILES_HEADER_BYTES) return null;
  const magic = String.fromCharCode(...header.subarray(0, 7));
  if (magic !== "PMTiles" || header[7] !== 3) return null;
  const view = new DataView(header.buffer, header.byteOffset, header.byteLength);
  const at = (offset: number) => view.getInt32(offset, true) / 1e7;
  const bounds = MapBounds.safeParse([at(102), at(106), at(110), at(114)]);
  if (!bounds.success) return null;
  const [west, south, east, north] = bounds.data;
  return west < east && south < north ? bounds.data : null;
}

/** Whether every point of a track's area lies inside the file's (§66.2: partly outside is the line alone). */
export function boundsInside(inner: MapBounds, outer: MapBounds): boolean {
  return (
    inner[0] >= outer[0] && inner[1] >= outer[1] && inner[2] <= outer[2] && inner[3] <= outer[3]
  );
}

/** `GET /profiles/:id/map`: the map as members use it, or null when the install shows none. */
export const MemberMapResponse = z.object({
  map: z
    .object({
      bounds: MapBounds,
      credit: z.string(),
      /** Changes when the file is replaced, so the phone asks again rather than mixing two files. */
      etag: z.string(),
    })
    .nullable(),
});
export type MemberMapResponse = z.infer<typeof MemberMapResponse>;

/** `GET /profiles/:id/map/file`, for the owner and admins: the file found in the bucket. */
export const MapFileResponse = z.object({
  /** Null when there is none, or it is not a PMTiles file. */
  file: z
    .object({
      sizeBytes: z.number().int().nonnegative(),
      bounds: MapBounds,
      uploadedAt: Timestamp,
    })
    .nullable(),
});
export type MapFileResponse = z.infer<typeof MapFileResponse>;

/** `GET /admin/map`: "Show the map on activities", on unless turned off, and the credit line. */
export const MapSettingsResponse = z.object({ on: z.boolean(), credit: z.string() });
export type MapSettingsResponse = z.infer<typeof MapSettingsResponse>;

/** `PUT /admin/map`: the switch and the credit line. */
export const PutMapSettingsRequest = z
  .object({
    on: z.boolean(),
    credit: z.string().trim().min(1).max(MAP_CREDIT_LENGTH),
  })
  .strict();
export type PutMapSettingsRequest = z.infer<typeof PutMapSettingsRequest>;
