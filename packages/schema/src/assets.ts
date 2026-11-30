import { z } from "zod";
import { Id } from "./id";

/**
 * What an asset holds (implementation plan §9). An enumeration that grows:
 * each later phase adds its own kinds (heart-rate series, lab documents,
 * exports). A track is a GPS track; a photo is a progress photo.
 */
export const ASSET_KINDS = ["track", "photo"] as const;
export const AssetKind = z.enum(ASSET_KINDS);
export type AssetKind = z.infer<typeof AssetKind>;

/**
 * The largest asset, in bytes. A request body is capped at 100 MB by
 * Cloudflare on the Free and Pro plans (Workers limits, checked 30 Nov 2026),
 * and the content arrives as one request.
 */
export const MAX_ASSET_BYTES = 100_000_000;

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
 * (§9). Private to its owner: no family permission reads or writes it.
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
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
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
    bytes: z.number().int().positive().max(MAX_ASSET_BYTES),
    sha256: Sha256,
  })
  .strict();
export type CreateAssetRequest = z.infer<typeof CreateAssetRequest>;

/** One asset: the answer to a create and to storing its content. */
export const AssetResponse = z.object({ asset: Asset });
export type AssetResponse = z.infer<typeof AssetResponse>;
