import { z } from "zod";
import { LocalDate } from "./dates";
import { Id } from "./id";
import { Timestamp } from "./primitives";

// Progress photos (T2.7, Phase 2 plan §6.6, feature spec §28): three poses for
// a day, each a photo the member uploaded as an asset, with a display copy and
// a thumbnail made from it where the install can. The member's alone, always.

/** The three poses, in the order a day's photos are shown. */
export const POSES = ["front", "side", "back"] as const;
export const Pose = z.enum(POSES);
export type Pose = z.infer<typeof Pose>;

/**
 * What a photo may be, as its first bytes say (never what the phone said):
 * JPEG, PNG, and HEIC as an iPhone sends it. Anything else is refused.
 */
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/heic"] as const;

export function isPhotoType(contentType: string | null): boolean {
  return contentType !== null && (PHOTO_TYPES as readonly string[]).includes(contentType);
}

/** The long side of each copy, in pixels (Phase 2 plan §6.6). Never enlarged. */
export const PHOTO_COPY_EDGE = { display: 2048, thumb: 400 } as const;

/** Which of a photo's images to read: a copy falls back to the photo as sent. */
export const PhotoSize = z.enum(["original", "display", "thumb"]);
export type PhotoSize = z.infer<typeof PhotoSize>;

/**
 * A progress photo, as the API gives it. `assetId` is the photo as sent;
 * `displayAssetId` and `thumbAssetId` are its copies, null where they could
 * not be made, and then the photo as sent is shown. `width` and `height` are
 * the display copy's, or null with no copy.
 */
export const ProgressPhoto = z.object({
  id: Id,
  localDate: LocalDate,
  pose: Pose,
  assetId: Id,
  displayAssetId: Id.nullable(),
  thumbAssetId: Id.nullable(),
  width: z.number().int().nullable(),
  height: z.number().int().nullable(),
  version: z.number().int(),
  createdAt: Timestamp,
  updatedAt: Timestamp,
});
export type ProgressPhoto = z.infer<typeof ProgressPhoto>;

/**
 * `POST /progress-photos`: puts an uploaded photo (an asset of kind `photo`,
 * stored) in a pose on a day. The client sends the ID, so sending it again
 * answers the same photo. A pose that already has a photo is replaced only
 * when `replaces` names that photo; the old one and its copies are then
 * removed for good (feature spec §28).
 */
export const CreateProgressPhotoRequest = z
  .object({
    id: Id,
    localDate: LocalDate,
    pose: Pose,
    assetId: Id,
    replaces: Id.optional(),
  })
  .strict();
export type CreateProgressPhotoRequest = z.infer<typeof CreateProgressPhotoRequest>;

/** `GET /progress-photos`: every photo, or those between two days, both included. */
export const ProgressPhotoQuery = z
  .object({ from: LocalDate.optional(), to: LocalDate.optional() })
  .strict();
export type ProgressPhotoQuery = z.infer<typeof ProgressPhotoQuery>;

/** `GET …/progress-photos/:id/image`: the display copy unless asked otherwise. */
export const PhotoImageQuery = z.object({ size: PhotoSize.default("display") }).strict();
export type PhotoImageQuery = z.infer<typeof PhotoImageQuery>;

export const ProgressPhotoResponse = z.object({ photo: ProgressPhoto });
export type ProgressPhotoResponse = z.infer<typeof ProgressPhotoResponse>;

/** The newest day first, and a day's photos in pose order. */
export const ProgressPhotosResponse = z.object({ photos: z.array(ProgressPhoto) });
export type ProgressPhotosResponse = z.infer<typeof ProgressPhotosResponse>;
