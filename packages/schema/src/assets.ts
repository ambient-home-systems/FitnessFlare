import { z } from "zod";
import { Id } from "./id";
import { LIMITS, Timestamp } from "./primitives";

/**
 * What an asset holds (implementation plan §9). An enumeration that grows:
 * each later phase adds its own kinds (heart-rate series, lab documents,
 * exports). A track is a GPS track; a photo is a progress photo; an import
 * is a CSV file to import (T2.14); an activity file is a FIT or GPX file as
 * sent, kept so it can be read again (T3.17). The importer's own working
 * files (`import_work`) and a track's display copy (`track_display`) are
 * made by the server alone, never declared by a client.
 */
export const ASSET_KINDS = ["track", "photo", "import", "activity_file"] as const;
export const AssetKind = z.enum(ASSET_KINDS);
export type AssetKind = z.infer<typeof AssetKind>;

/** A SHA-256 digest in hex. Upper case is accepted and stored in lower case. */
export const Sha256 = z
  .string()
  .regex(/^[0-9a-fA-F]{64}$/, "Must be a SHA-256 digest in hex")
  .transform((value) => value.toLowerCase());

/** `pending` until its content has been stored and checked, then `stored`. */
export const AssetStatus = z.enum(["pending", "stored"]);
export type AssetStatus = z.infer<typeof AssetStatus>;

/**
 * A large record kept in R2, with its row in `assets` saying whose it is
 * (§9). Like every profile's data, only its owner reads or writes it.
 * `contentType` is what the stored bytes were found to be, never what a
 * client said; null until the content is stored.
 */
export const Asset = z.object({
  id: Id,
  profileId: Id,
  kind: z.string(),
  contentType: z.string().nullable(),
  bytes: z.number().int(),
  sha256: z.string(),
  status: AssetStatus,
  version: z.number().int(),
  createdAt: Timestamp,
  updatedAt: Timestamp,
});
export type Asset = z.infer<typeof Asset>;

/**
 * `POST /api/v1/profiles/:profileId/assets`: the first of the two steps. It
 * declares the size and digest that `PUT …/content` must then match. The
 * client sends the ID, so sending it again returns the same asset.
 */
export const CreateAssetRequest = z
  .object({
    id: Id,
    kind: AssetKind,
    bytes: z.number().int().positive().max(LIMITS.assetBytes),
    sha256: Sha256,
  })
  .strict()
  // A photo larger than the image service takes could never be made smaller
  // (T2.7), so it is refused before a byte of it is sent.
  .refine((asset) => asset.kind !== "photo" || asset.bytes <= LIMITS.photoBytes, {
    path: ["bytes"],
    message: "A photo is at most 20 MB",
  })
  // A file to import is at most 25 MB (feature spec §31.2), refused before it is sent.
  .refine((asset) => asset.kind !== "import" || asset.bytes <= LIMITS.importFileBytes, {
    path: ["bytes"],
    message: "A file to import is at most 25 MB",
  })
  // An activity file is at most 4 MB (T3.3, feature spec §63.1), refused before it is sent.
  .refine((asset) => asset.kind !== "activity_file" || asset.bytes <= LIMITS.activityFileBytes, {
    path: ["bytes"],
    message: "An activity file is at most 4 MB",
  });
export type CreateAssetRequest = z.infer<typeof CreateAssetRequest>;

/** One asset: the answer to a create and to storing its content. */
export const AssetResponse = z.object({ asset: Asset });
export type AssetResponse = z.infer<typeof AssetResponse>;
