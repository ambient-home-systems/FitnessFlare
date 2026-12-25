import { z } from "zod";
import { dayPartOf, type Sport } from "./activities";
import type { LocalDate } from "./dates";
import { Id } from "./id";
import { Timestamp } from "./primitives";
import { TRANSFER_FILES, type TransferFile } from "./transfer";

// The whole-profile export (T2.17, Phase 2 plan §7.5, feature spec §32): one
// zip of everything the member logged, made by an `export` job and kept
// seven days. One at a time: making another replaces the one there.

/** Days an export is kept before the daily sweep removes it (§32). */
export const EXPORT_KEPT_DAYS = 7;

/**
 * The zip's files, in order: a CSV of this app's own format for each kind of
 * thing logged, the member's own foods, training's three files (T3.26), then
 * their meals and their goals, settings and training's lists as JSON.
 * Photos, when ticked, follow under `photos/`, and tracks under `tracks/`.
 */
export const EXPORT_FILES = [
  ...TRANSFER_FILES.map((file) => `${file}.csv` as `${TransferFile}.csv`),
  "meals.json",
  "settings.json",
] as const;
export type ExportFileName = (typeof EXPORT_FILES)[number];

/** A photo's name in the zip: its day and pose, `photos/2026-12-01-front.jpg`. */
export function exportPhotoName(localDate: LocalDate, pose: string, contentType: string): string {
  const extension =
    contentType === "image/png" ? "png" : contentType === "image/heic" ? "heic" : "jpg";
  return `photos/${localDate}-${pose}.${extension}`;
}

/**
 * A track's name in the zip (feature spec §74.3): its day and its name made
 * safe for a file, `tracks/2026-12-01-morning-run.gpx`. `taken` holds the
 * names already used; a second of the same name gains a number.
 */
export function exportTrackName(localDate: LocalDate, name: string, taken: Set<string>): string {
  const slug =
    name
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "activity";
  let candidate = `tracks/${localDate}-${slug}.gpx`;
  for (let n = 2; taken.has(candidate); n++) candidate = `tracks/${localDate}-${slug}-${n}.gpx`;
  taken.add(candidate);
  return candidate;
}

/**
 * A track's title in its GPX file: the activity's own name, or, for one the
 * app names, the part of the day and the sport ("Morning run"), from the
 * hour it started on the member's clock, as the app names it in English.
 */
export function trackTitle(name: string | null, sport: Sport, localHour: number): string {
  if (name !== null && name.trim() !== "") return name;
  const part = dayPartOf(localHour);
  const word = sport === "other" ? "activity" : sport;
  return `${part.charAt(0).toUpperCase()}${part.slice(1)} ${word}`;
}

/** The zip's name when it is downloaded: `fitnessflare-export-2026-12-12.zip`. */
export function exportZipName(made: LocalDate): string {
  return `fitnessflare-export-${made}.zip`;
}

/** Why an export failed, as a code the app explains (§32). */
export const EXPORT_FAILURES = {
  /** The zip would be past 4 GiB: the photos, most likely. */
  tooLarge: "too_large",
  /** One of its own files was gone before it was packed. */
  partGone: "part_gone",
} as const;

/** `POST /profiles/:profileId/exports`: make one, with the client's ID. */
export const CreateExportRequest = z
  .object({
    id: Id,
    photos: z.boolean(),
    /** "Include tracks" (§74.3): off unless ticked. */
    tracks: z.boolean().default(false),
  })
  .strict();
export type CreateExportRequest = z.infer<typeof CreateExportRequest>;

/**
 * Where the member's export stands. `making` while its job runs; `ready`
 * with its size, when it was made and when it is removed; `failed` with the
 * job's code; `removed` once the sweep (or "Delete now") has taken the file.
 */
export const ExportView = z.object({
  id: Id,
  status: z.enum(["making", "ready", "failed", "removed"]),
  withPhotos: z.boolean(),
  withTracks: z.boolean(),
  bytes: z.number().int().nullable(),
  madeAt: Timestamp.nullable(),
  removesAt: Timestamp.nullable(),
  failure: z.string().nullable(),
});
export type ExportView = z.infer<typeof ExportView>;

/** `GET /profiles/:profileId/exports`: the member's export, if any, and how many photos and tracks they have. */
export const ExportResponse = z.object({
  export: ExportView.nullable(),
  photos: z.number().int().nonnegative(),
  tracks: z.number().int().nonnegative(),
});
export type ExportResponse = z.infer<typeof ExportResponse>;
