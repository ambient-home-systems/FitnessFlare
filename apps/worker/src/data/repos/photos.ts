import {
  type CreateProgressPhotoRequest,
  isPhotoType,
  LIMITS,
  newId,
  type PhotoSize,
  POSES,
  type Pose,
  type ProgressPhoto,
} from "@fitnessflare/schema";
import { and, asc, desc, eq, gte, lte } from "drizzle-orm";
import { assets, progressPhotos } from "../core/schema";
import type { Scope } from "../core/scope";
import { createAsset, getAsset, getAssetContent, storeAssetContent } from "./assets";
import { aheadRefusal } from "./checkin";

// Progress photos (T2.7, Phase 2 plan §6.6, feature spec §28): at most one
// photo for each pose on a day, the member's alone. The photo is uploaded as
// an asset first (T0.9's two steps); placing it in a pose makes the row, and
// then two smaller copies are made from it where the install can. Replacing
// or deleting a photo removes it and its copies for good: there is no Undo.

type Row = typeof progressPhotos.$inferSelect;

function toPhoto(row: Row): ProgressPhoto {
  return {
    id: row.id,
    localDate: row.localDate,
    pose: row.pose as Pose,
    assetId: row.assetId,
    displayAssetId: row.displayAssetId,
    thumbAssetId: row.thumbAssetId,
    width: row.width,
    height: row.height,
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** The newest day first, and a day's photos in pose order. */
function inOrder(rows: Row[]): ProgressPhoto[] {
  return rows
    .map(toPhoto)
    .sort(
      (a, b) =>
        b.localDate.localeCompare(a.localDate) || POSES.indexOf(a.pose) - POSES.indexOf(b.pose),
    );
}

/** Every image of a photo: the photo as sent, then its copies. */
function assetIdsOf(photo: ProgressPhoto): string[] {
  return [photo.assetId, photo.displayAssetId, photo.thumbAssetId].filter(
    (id): id is string => id !== null,
  );
}

/** Why a photo could not be placed. */
export type PhotoRefusal =
  | { refused: "day_ahead" }
  /** No stored asset of this profile's has the ID. */
  | { refused: "photo_not_sent" }
  /** The asset is not a photo, or not a JPEG, PNG or HEIC. */
  | { refused: "photo_type" }
  | { refused: "photo_too_large" }
  /** Another photo already shows this asset. */
  | { refused: "photo_in_use" }
  /** The pose already has a photo, which `replaces` did not name. */
  | { refused: "pose_taken"; photo: ProgressPhoto };

/** Every photo, or those between two days, both included: the newest day first. */
export async function listProgressPhotos(
  scope: Scope,
  from?: string,
  to?: string,
): Promise<ProgressPhoto[]> {
  const rows = await scope
    .rows(
      progressPhotos,
      from === undefined ? undefined : gte(progressPhotos.localDate, from),
      to === undefined ? undefined : lte(progressPhotos.localDate, to),
    )
    .orderBy(desc(progressPhotos.localDate), asc(progressPhotos.id));
  return inOrder(rows);
}

export async function getProgressPhoto(scope: Scope, id: string): Promise<ProgressPhoto | null> {
  const row = await scope.rows(progressPhotos, eq(progressPhotos.id, id)).get();
  return row ? toPhoto(row) : null;
}

/** A day's photos, for Check-in's day (only their poses are given there). */
export function photosOnQuery(scope: Scope, localDate: string) {
  return scope
    .rows(progressPhotos, eq(progressPhotos.localDate, localDate))
    .orderBy(asc(progressPhotos.id));
}

/** The poses a day has photos for, in pose order. */
export function posesOf(rows: readonly { pose: string }[]): Pose[] {
  return POSES.filter((pose) => rows.some((row) => row.pose === pose));
}

async function inPose(scope: Scope, localDate: string, pose: Pose) {
  const row = await scope
    .rows(progressPhotos, eq(progressPhotos.localDate, localDate), eq(progressPhotos.pose, pose))
    .get();
  return row ? toPhoto(row) : null;
}

/**
 * The writes that remove a photo and the rows of its images, for one batch,
 * and the step that removes their objects, to run once the batch is done.
 */
function removal(scope: Scope, photo: ProgressPhoto) {
  const ids = assetIdsOf(photo);
  return {
    writes: [
      scope.remove(progressPhotos, photo.id),
      ...ids.map((id) => scope.remove(assets, id, eq(assets.kind, "photo"))),
    ] as const,
    objects: async () => {
      for (const id of ids) await scope.removeObject(assets, id);
    },
  };
}

/** What placing a photo did. `removeObjects` deletes a replaced photo's images from R2. */
export type PlacedPhoto =
  | { created: ProgressPhoto; removeObjects: () => Promise<void> }
  | { existing: ProgressPhoto }
  | { idTaken: true };

/**
 * Puts an uploaded photo in a pose on a day, with the client's ID. Sending an
 * ID again answers the photo made with it. A pose that has a photo is
 * replaced only when `replaces` names it: the old photo's row and its images'
 * rows go in the same batch as the new row is written, and their objects are
 * removed by `removeObjects`, which the route runs after answering.
 */
export async function createProgressPhoto(
  scope: Scope,
  input: CreateProgressPhotoRequest,
): Promise<PlacedPhoto | PhotoRefusal> {
  scope.mustWrite(progressPhotos);
  const same = await getProgressPhoto(scope, input.id);
  if (same) return { existing: same };
  const ahead = aheadRefusal(input.localDate);
  if (ahead) return { refused: "day_ahead" };

  const asset = await getAsset(scope, input.assetId);
  if (asset === null || asset.status !== "stored") return { refused: "photo_not_sent" };
  if (asset.kind !== "photo" || !isPhotoType(asset.contentType)) return { refused: "photo_type" };
  if (asset.bytes > LIMITS.photoBytes) return { refused: "photo_too_large" };
  const showing = await scope.rows(progressPhotos, eq(progressPhotos.assetId, input.assetId)).get();
  if (showing) return { refused: "photo_in_use" };

  const current = await inPose(scope, input.localDate, input.pose);
  if (current !== null && current.id !== input.replaces) {
    return { refused: "pose_taken", photo: current };
  }
  const old = current === null ? null : removal(scope, current);

  const insert = scope.insert(
    progressPhotos,
    {
      id: input.id,
      localDate: input.localDate,
      pose: input.pose,
      assetId: input.assetId,
      displayAssetId: null,
      thumbAssetId: null,
      width: null,
      height: null,
    },
    // Two requests racing for one pose: the second inserts nothing.
    { onConflict: "any" },
  );
  const answers =
    old === null ? await scope.write([insert]) : await scope.write([...old.writes, insert]);
  const made = (answers[answers.length - 1] as Row[])[0];
  if (made) {
    return { created: toPhoto(made), removeObjects: old?.objects ?? (async () => {}) };
  }

  const again = await getProgressPhoto(scope, input.id);
  if (again) return { existing: again };
  const taken = await inPose(scope, input.localDate, input.pose);
  if (taken) return { refused: "pose_taken", photo: taken };
  return { idTaken: true };
}

/** One copy of a photo: a JPEG, its bytes, and its size in pixels. */
export type PhotoCopy = { bytes: Uint8Array; width: number; height: number };

/**
 * Makes a photo's display copy and thumbnail from its bytes, or answers null
 * when it cannot. Given by the route (`src/photos.ts`), so the data layer
 * never sees the Images binding and tests can hand in their own.
 */
export type CopyMaker = (
  original: Uint8Array,
) => Promise<{ display: PhotoCopy; thumb: PhotoCopy } | null>;

async function sha256Of(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Stores one copy as an asset of the profile's, in T0.9's two steps. */
async function storeCopy(scope: Scope, copy: PhotoCopy): Promise<string | null> {
  const id = newId();
  const made = await createAsset(scope, {
    id,
    kind: "photo",
    bytes: copy.bytes.byteLength,
    sha256: await sha256Of(copy.bytes),
  });
  if (!("created" in made)) return null;
  const stored = await storeAssetContent(
    scope,
    id,
    new Blob([copy.bytes]).stream(),
    copy.bytes.byteLength,
  );
  return stored?.status === "stored" ? id : null;
}

/** Reads an asset's stored content whole: a photo is at most `LIMITS.photoBytes`. */
async function contentOf(scope: Scope, assetId: string): Promise<Uint8Array | null> {
  const found = await getAssetContent(scope, assetId);
  if (found === null || found.body === null) return null;
  return new Uint8Array(await new Response(found.body).arrayBuffer());
}

/**
 * Makes a photo's two copies and records them on its row (Phase 2 plan §6.6).
 * With no maker, or when making or storing them fails, the photo is answered
 * as it is and shown as it was sent. A photo deleted or replaced meanwhile
 * keeps no copy: what was stored for it is removed.
 */
export async function makePhotoCopies(
  scope: Scope,
  photo: ProgressPhoto,
  maker: CopyMaker | null,
): Promise<ProgressPhoto> {
  scope.mustWrite(progressPhotos);
  if (maker === null || photo.displayAssetId !== null) return photo;
  const original = await contentOf(scope, photo.assetId);
  if (original === null) return photo;
  const copies = await maker(original);
  if (copies === null) return photo;

  const stored: string[] = [];
  const forget = async () => {
    for (const id of stored) {
      await scope.write([scope.remove(assets, id)]);
      await scope.removeObject(assets, id);
    }
  };
  try {
    const display = await storeCopy(scope, copies.display);
    if (display !== null) stored.push(display);
    const thumb = await storeCopy(scope, copies.thumb);
    if (thumb !== null) stored.push(thumb);
    if (display === null || thumb === null) {
      await forget();
      return photo;
    }
    const [updated] = await scope.write([
      scope.update(progressPhotos, photo.id, photo.version, {
        displayAssetId: display,
        thumbAssetId: thumb,
        width: copies.display.width,
        height: copies.display.height,
      }),
    ]);
    const row = updated[0];
    if (row) return toPhoto(row);
  } catch (error) {
    console.error("photos: could not store a photo's copies", error);
  }
  await forget();
  return (await getProgressPhoto(scope, photo.id)) ?? photo;
}

/**
 * Deletes a photo, the rows of its images in the same batch, and answers the
 * step that removes their objects, for the route to run after answering.
 * Deleting one already gone, or one the scope cannot see, changes nothing.
 */
export async function deleteProgressPhoto(scope: Scope, id: string): Promise<() => Promise<void>> {
  scope.mustWrite(progressPhotos);
  const photo = await getProgressPhoto(scope, id);
  if (photo === null) return async () => {};
  const { writes, objects } = removal(scope, photo);
  await scope.write(writes);
  return objects;
}

/**
 * One of a photo's images as a stream, for serving: a copy, or the photo as
 * sent where that copy was not made. Null when the scope cannot see the photo.
 */
export async function getPhotoImage(
  scope: Scope,
  id: string,
  size: PhotoSize,
  held: Parameters<typeof getAssetContent>[2],
): Promise<Awaited<ReturnType<typeof getAssetContent>>> {
  const photo = await getProgressPhoto(scope, id);
  if (photo === null) return null;
  const copy =
    size === "display" ? photo.displayAssetId : size === "thumb" ? photo.thumbAssetId : null;
  return await getAssetContent(scope, copy ?? photo.assetId, held);
}

/** A photo's asset left unplaced longer than this was never used, and is swept. */
export const UNPLACED_PHOTO_MS = 24 * 60 * 60 * 1000;

/**
 * The daily sweep's part for photos (Phase 2 plan §4.3), in the profile's own
 * scope: a photo asset older than a day that no photo shows was sent and
 * never placed, or is a copy left by a failure, and is removed with its
 * object. Answers how many went.
 */
export async function sweepUnplacedPhotos(scope: Scope, now: Date): Promise<number> {
  scope.mustWrite(progressPhotos);
  scope.mustWrite(assets);
  const cutoff = new Date(now.getTime() - UNPLACED_PHOTO_MS).toISOString();
  const [candidates, photos] = await scope.read([
    scope
      .rows(assets, and(eq(assets.kind, "photo"), lte(assets.createdAt, cutoff)))
      .orderBy(asc(assets.id)),
    scope.rows(progressPhotos).orderBy(asc(progressPhotos.id)),
  ]);
  const shown = new Set(photos.flatMap((row) => assetIdsOf(toPhoto(row))));
  let removed = 0;
  for (const asset of candidates) {
    if (shown.has(asset.id)) continue;
    await scope.write([scope.remove(assets, asset.id, eq(assets.kind, "photo"))]);
    await scope.removeObject(assets, asset.id);
    removed++;
  }
  return removed;
}
