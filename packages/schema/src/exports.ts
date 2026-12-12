import { z } from "zod";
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
 * thing logged, the member's own foods, then their meals and their goals and
 * settings as JSON. Photos, when ticked, follow under `photos/`.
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
export const CreateExportRequest = z.object({ id: Id, photos: z.boolean() }).strict();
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
  bytes: z.number().int().nullable(),
  madeAt: Timestamp.nullable(),
  removesAt: Timestamp.nullable(),
  failure: z.string().nullable(),
});
export type ExportView = z.infer<typeof ExportView>;

/** `GET /profiles/:profileId/exports`: the member's export, if any, and how many photos they have. */
export const ExportResponse = z.object({
  export: ExportView.nullable(),
  photos: z.number().int().nonnegative(),
});
export type ExportResponse = z.infer<typeof ExportResponse>;
