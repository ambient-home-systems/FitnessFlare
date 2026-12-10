import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import {
  addDays,
  CheckInDayResponse,
  ErrorBody,
  newId,
  ProgressPhotoResponse,
  ProgressPhotosResponse,
} from "@fitnessflare/schema";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../src/app";
import {
  appBindings,
  createProgressPhoto,
  getProgressPhoto,
  makePhotoCopies,
  openProfile,
  type Scope,
  sweepUnplacedPhotos,
} from "../../src/data";
import { photoCopyMaker, stripJpegMetadata } from "../../src/photos";
import { type Cast, seedCast } from "../matrix/cast";
import { SMALL_JPEG, SMALL_PNG, TAGGED_JPEG } from "./images";

// Progress photos on the server (T2.7, Phase 2 plan §6.6, feature spec §28):
// the acceptance checks the permission matrix does not cover by itself. The
// copies carry no EXIF but the orientation, applied to their pixels; replacing
// a pose removes the old photo's objects; with no Images binding, or one that
// fails, the photo is still stored and shown as it was sent. Another member's
// 404s are in test/matrix/cross.test.ts.
//
// The tests use the Images binding's offline version (sharp), which reads
// JPEG and PNG but not HEIC. HEIC was tried against the real service; see the
// plan's §2.

let cast: Cast;
let scope: Scope;

const TODAY = new Date().toISOString().slice(0, 10);
let dayOffset = 0;
/** A day of its own for each test, so no two share a pose. */
const freshDay = () => addDays(TODAY, -++dayOffset);

beforeAll(async () => {
  cast = await seedCast("photos");
  scope = await openProfile(appBindings(env).database, cast.owner.actor, "me");
});

type Init = { body?: BodyInit; json?: unknown; headers?: Record<string, string> };

/** A request to the API as the owner, waiting for what the route does after answering. */
async function request(
  method: string,
  path: string,
  init: Init = {},
  bindings: Partial<Env> = {},
): Promise<Response> {
  const ctx = createExecutionContext();
  const body = init.json !== undefined ? JSON.stringify(init.json) : init.body;
  const response = await createApp().request(
    `http://localhost:8787/api/v1/profiles/me${path}`,
    {
      method,
      headers: {
        "sec-fetch-site": "same-origin",
        ...(init.json !== undefined ? { "content-type": "application/json" } : {}),
        ...init.headers,
      },
      ...(body === undefined ? {} : { body }),
    },
    { ...appBindings(env), AUTH_MODE: "dev", DEV_MEMBER_EMAIL: cast.owner.email, ...bindings },
    ctx,
  );
  await waitOnExecutionContext(ctx);
  return response;
}

async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Uploads bytes as an asset in T0.9's two steps, and answers its ID. */
async function upload(bytes: Uint8Array, kind: "photo" | "track" = "photo"): Promise<string> {
  const id = newId();
  const declared = await request("POST", "/assets", {
    json: { id, kind, bytes: bytes.length, sha256: await sha256(bytes) },
  });
  expect(declared.status, await declared.clone().text()).toBe(201);
  const stored = await request("PUT", `/assets/${id}/content`, { body: bytes });
  expect(stored.status, await stored.clone().text()).toBe(200);
  return id;
}

async function place(body: Record<string, unknown>, bindings: Partial<Env> = {}) {
  return await request("POST", "/progress-photos", { json: body }, bindings);
}

const objectOf = (assetId: string) => env.BLOBS.head(`assets/${cast.owner.id}/${assetId}`);

async function assetRow(id: string) {
  return await env.DB.prepare("SELECT id FROM assets WHERE id = ?").bind(id).first();
}

/** The segments of a JPEG, by marker, up to the start of scan. */
function segments(jpeg: Uint8Array): number[] {
  const markers: number[] = [];
  let at = 2;
  while (at < jpeg.length && jpeg[at] === 0xff) {
    const marker = jpeg[at + 1] as number;
    markers.push(marker);
    if (marker === 0xda) break;
    at += 2 + (((jpeg[at + 2] as number) << 8) | (jpeg[at + 3] as number));
  }
  return markers;
}

const text = (bytes: Uint8Array) => new TextDecoder("latin1").decode(bytes);

describe("placing a photo", () => {
  it("stores it and makes a display copy and a thumbnail, turned upright, with no EXIF", async () => {
    const assetId = await upload(TAGGED_JPEG);
    const id = newId();
    const response = await place({ id, localDate: freshDay(), pose: "front", assetId });
    expect(response.status, await response.clone().text()).toBe(201);
    const { photo } = ProgressPhotoResponse.parse(await response.json());
    expect(photo.assetId).toBe(assetId);
    expect(photo.displayAssetId).not.toBeNull();
    expect(photo.thumbAssetId).not.toBeNull();
    // Stored 64 by 32 and turned a quarter: shown 32 by 64. Never enlarged.
    expect([photo.width, photo.height]).toEqual([32, 64]);

    for (const size of ["display", "thumb"] as const) {
      const image = await request("GET", `/progress-photos/${id}/image?size=${size}`);
      expect(image.status).toBe(200);
      expect(image.headers.get("Content-Type")).toBe("image/jpeg");
      expect(image.headers.get("Cache-Control")).toBe("private, no-cache");
      const bytes = new Uint8Array(await image.arrayBuffer());
      // No APP1 (EXIF and XMP), no comment, and nothing of what the EXIF held.
      expect(segments(bytes)).not.toContain(0xe1);
      expect(segments(bytes)).not.toContain(0xfe);
      expect(text(bytes)).not.toContain("Exif");
      expect(text(bytes)).not.toContain("Invented");
    }

    // The photo as sent is kept as it was, EXIF and all, and served only to its member.
    const original = await request("GET", `/progress-photos/${id}/image?size=original`);
    expect(new Uint8Array(await original.arrayBuffer())).toEqual(TAGGED_JPEG);
  });

  it("takes a PNG", async () => {
    const assetId = await upload(SMALL_PNG);
    const response = await place({ id: newId(), localDate: freshDay(), pose: "side", assetId });
    expect(response.status, await response.clone().text()).toBe(201);
    const { photo } = ProgressPhotoResponse.parse(await response.json());
    expect([photo.width, photo.height]).toEqual([8, 8]);
  });

  it("answers the same photo for an ID sent again", async () => {
    const assetId = await upload(SMALL_JPEG);
    const body = { id: newId(), localDate: freshDay(), pose: "back", assetId };
    expect((await place(body)).status).toBe(201);
    const again = await place(body);
    expect(again.status).toBe(200);
    expect(ProgressPhotoResponse.parse(await again.json()).photo.id).toBe(body.id);
  });

  it("refuses what is not a photo it can show", async () => {
    const day = freshDay();
    const track = await upload(new TextEncoder().encode("not a picture"), "track");
    let response = await place({ id: newId(), localDate: day, pose: "front", assetId: track });
    expect(response.status).toBe(415);

    const text = await upload(new TextEncoder().encode("a photo in name only"));
    response = await place({ id: newId(), localDate: day, pose: "front", assetId: text });
    expect(response.status).toBe(415);
    expect(ErrorBody.parse(await response.json()).error.code).toBe("photo_type");

    const pendingId = newId();
    await request("POST", "/assets", {
      json: { id: pendingId, kind: "photo", bytes: 10, sha256: await sha256(SMALL_JPEG) },
    });
    response = await place({ id: newId(), localDate: day, pose: "front", assetId: pendingId });
    expect(response.status).toBe(422);
    expect(ErrorBody.parse(await response.json()).error.code).toBe("photo_not_sent");

    response = await place({
      id: newId(),
      localDate: addDays(TODAY, 3),
      pose: "front",
      assetId: await upload(SMALL_JPEG),
    });
    expect(response.status).toBe(422);
    expect(ErrorBody.parse(await response.json()).error.code).toBe("day_ahead");
  });

  it("refuses a photo larger than the image service takes before it is sent", async () => {
    const response = await request("POST", "/assets", {
      json: { id: newId(), kind: "photo", bytes: 20_000_001, sha256: await sha256(SMALL_JPEG) },
    });
    expect(response.status).toBe(400);
  });

  it("refuses an asset another photo already shows", async () => {
    const assetId = await upload(SMALL_JPEG);
    expect(
      (await place({ id: newId(), localDate: freshDay(), pose: "front", assetId })).status,
    ).toBe(201);
    const response = await place({ id: newId(), localDate: freshDay(), pose: "front", assetId });
    expect(response.status).toBe(409);
    expect(ErrorBody.parse(await response.json()).error.code).toBe("photo_in_use");
  });
});

describe("replacing and deleting", () => {
  it("replaces a pose only when asked, and removes the old photo and its copies for good", async () => {
    const day = freshDay();
    const oldAsset = await upload(TAGGED_JPEG);
    const oldId = newId();
    const first = ProgressPhotoResponse.parse(
      await (await place({ id: oldId, localDate: day, pose: "front", assetId: oldAsset })).json(),
    ).photo;
    const oldImages = [first.assetId, first.displayAssetId, first.thumbAssetId] as string[];
    for (const id of oldImages) expect(await objectOf(id)).not.toBeNull();

    const newAsset = await upload(SMALL_JPEG);
    const refused = await place({ id: newId(), localDate: day, pose: "front", assetId: newAsset });
    expect(refused.status).toBe(409);
    const body = await refused.json();
    expect(ErrorBody.parse(body).error.code).toBe("pose_taken");
    expect(ProgressPhotoResponse.parse(body).photo.id).toBe(oldId);

    // Naming a photo that is not the pose's own replaces nothing.
    const wrong = await place({
      id: newId(),
      localDate: day,
      pose: "front",
      assetId: newAsset,
      replaces: newId(),
    });
    expect(wrong.status).toBe(409);

    const newPhotoId = newId();
    const replaced = await place({
      id: newPhotoId,
      localDate: day,
      pose: "front",
      assetId: newAsset,
      replaces: oldId,
    });
    expect(replaced.status, await replaced.clone().text()).toBe(201);
    expect((await request("GET", `/progress-photos/${oldId}`)).status).toBe(404);
    for (const id of oldImages) {
      expect(await assetRow(id)).toBeNull();
      expect(await objectOf(id)).toBeNull();
    }
    const list = ProgressPhotosResponse.parse(
      await (await request("GET", `/progress-photos?from=${day}&to=${day}`)).json(),
    );
    expect(list.photos.map((photo) => photo.id)).toEqual([newPhotoId]);
  });

  it("deletes a photo with its images, rows and objects", async () => {
    const assetId = await upload(TAGGED_JPEG);
    const id = newId();
    const { photo } = ProgressPhotoResponse.parse(
      await (await place({ id, localDate: freshDay(), pose: "side", assetId })).json(),
    );
    const images = [photo.assetId, photo.displayAssetId, photo.thumbAssetId] as string[];
    expect((await request("DELETE", `/progress-photos/${id}`)).status).toBe(204);
    expect((await request("GET", `/progress-photos/${id}`)).status).toBe(404);
    expect((await request("GET", `/progress-photos/${id}/image`)).status).toBe(404);
    for (const image of images) {
      expect(await assetRow(image)).toBeNull();
      expect(await objectOf(image)).toBeNull();
    }
    // Deleting again changes nothing.
    expect((await request("DELETE", `/progress-photos/${id}`)).status).toBe(204);
  });

  it("goes with the photo as sent when that asset is deleted", async () => {
    const assetId = await upload(SMALL_JPEG);
    const id = newId();
    await place({ id, localDate: freshDay(), pose: "back", assetId });
    expect((await request("DELETE", `/assets/${assetId}`)).status).toBe(204);
    expect((await request("GET", `/progress-photos/${id}`)).status).toBe(404);
  });
});

describe("with no copies", () => {
  it("stores and shows the photo as sent where the install has no Images binding", async () => {
    const assetId = await upload(TAGGED_JPEG);
    const id = newId();
    // Cast: an install with no Images binding, as another household's may be.
    const response = await place(
      { id, localDate: freshDay(), pose: "front", assetId },
      { IMAGES: undefined as unknown as ImagesBinding },
    );
    expect(response.status, await response.clone().text()).toBe(201);
    const { photo } = ProgressPhotoResponse.parse(await response.json());
    expect([photo.displayAssetId, photo.thumbAssetId, photo.width, photo.height]).toEqual([
      null,
      null,
      null,
      null,
    ]);
    for (const size of ["display", "thumb", "original"]) {
      const image = await request("GET", `/progress-photos/${id}/image?size=${size}`);
      expect(image.status).toBe(200);
      expect(new Uint8Array(await image.arrayBuffer())).toEqual(TAGGED_JPEG);
    }

    // The copies can be made later, once there is a binding.
    const later = await request("POST", `/progress-photos/${id}/copies`);
    expect(ProgressPhotoResponse.parse(await later.json()).photo.displayAssetId).not.toBeNull();
  });

  it("stores the photo, and leaves nothing behind, when making the copies fails", async () => {
    const failing = {
      input: () => {
        throw new Error("The image service is down");
      },
      info: async () => ({ format: "image/jpeg", fileSize: 1, width: 1, height: 1 }),
    } as unknown as ImagesBinding;
    const assetId = await upload(SMALL_JPEG);
    const before = await env.DB.prepare("SELECT count(*) AS n FROM assets WHERE member_id = ?")
      .bind(cast.owner.id)
      .first<{ n: number }>();
    const response = await place(
      { id: newId(), localDate: freshDay(), pose: "front", assetId },
      { IMAGES: failing },
    );
    expect(response.status).toBe(201);
    expect(ProgressPhotoResponse.parse(await response.json()).photo.displayAssetId).toBeNull();
    const after = await env.DB.prepare("SELECT count(*) AS n FROM assets WHERE member_id = ?")
      .bind(cast.owner.id)
      .first<{ n: number }>();
    expect(after?.n).toBe(before?.n);
  });

  it("keeps no copy of a photo deleted while they were made", async () => {
    const assetId = await upload(SMALL_JPEG);
    const placed = await createProgressPhoto(scope, {
      id: newId(),
      localDate: freshDay(),
      pose: "side",
      assetId,
    });
    if (!("created" in placed)) throw new Error("The photo was not placed");
    const photo = placed.created;
    const photoAssets = async () =>
      (
        await env.DB.prepare(
          "SELECT count(*) AS n FROM assets WHERE member_id = ? AND kind = 'photo'",
        )
          .bind(cast.owner.id)
          .first<{ n: number }>()
      )?.n;
    const before = await photoAssets();
    const maker = photoCopyMaker(env.IMAGES);
    const result = await makePhotoCopies(scope, photo, async (original) => {
      const copies = await maker?.(original);
      // The photo goes while its copies are being made.
      await env.DB.prepare("DELETE FROM progress_photos WHERE id = ?").bind(photo.id).run();
      return copies ?? null;
    });
    expect(await getProgressPhoto(scope, photo.id)).toBeNull();
    expect([result.displayAssetId, result.thumbAssetId]).toEqual([null, null]);
    // Only the photo as sent is left, for the sweep.
    expect(await photoAssets()).toBe(before);
  });
});

describe("Check-in's day and the sweep", () => {
  it("gives a day's poses in pose order, and nothing else of a photo", async () => {
    const day = freshDay();
    for (const pose of ["back", "front"]) {
      await place({ id: newId(), localDate: day, pose, assetId: await upload(SMALL_JPEG) });
    }
    const response = await request("GET", `/check-in/${day}`);
    const body = CheckInDayResponse.parse(await response.json());
    expect(body.photos).toEqual(["front", "back"]);
  });

  it("removes a photo asset that was never placed, after a day", async () => {
    const unplaced = await upload(SMALL_JPEG);
    const placedAsset = await upload(SMALL_JPEG);
    await place({ id: newId(), localDate: freshDay(), pose: "front", assetId: placedAsset });

    expect(await sweepUnplacedPhotos(scope, new Date())).toBe(0);
    const tomorrow = new Date(Date.now() + 25 * 60 * 60 * 1000);
    expect(await sweepUnplacedPhotos(scope, tomorrow)).toBeGreaterThanOrEqual(1);
    expect(await assetRow(unplaced)).toBeNull();
    expect(await objectOf(unplaced)).toBeNull();
    expect(await assetRow(placedAsset)).not.toBeNull();
    expect(await objectOf(placedAsset)).not.toBeNull();
  });
});

describe("stripJpegMetadata", () => {
  it("keeps the colour profile and the image, and drops EXIF and comments", () => {
    const stripped = stripJpegMetadata(TAGGED_JPEG);
    expect(segments(TAGGED_JPEG)).toContain(0xe1);
    expect(segments(stripped)).not.toContain(0xe1);
    expect(segments(stripped)).toContain(0xe2);
    expect(text(stripped)).toContain("ICC_PROFILE");
    expect(text(stripped)).not.toContain("Invented");
    // The scan is copied unchanged: the file ends as the original ends.
    expect(stripped.slice(-64)).toEqual(TAGGED_JPEG.slice(-64));
  });

  it("refuses what is not a JPEG", () => {
    expect(() => stripJpegMetadata(SMALL_PNG)).toThrow();
    expect(() => stripJpegMetadata(TAGGED_JPEG.slice(0, 40))).toThrow();
  });
});
