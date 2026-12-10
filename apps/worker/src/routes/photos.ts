import {
  CreateProgressPhotoRequest,
  Id,
  PhotoImageQuery,
  ProgressPhotoQuery,
  type ProgressPhotoResponse,
  type ProgressPhotosResponse,
} from "@fitnessflare/schema";
import { Hono } from "hono";
import type { AppEnv } from "../auth/types";
import { cacheHeaders, contentHeaders, matchesETag } from "../blobs";
import {
  createProgressPhoto,
  deleteProgressPhoto,
  getPhotoImage,
  getProgressPhoto,
  listProgressPhotos,
  makePhotoCopies,
  type PhotoRefusal,
} from "../data";
import { errorBody, jsonBody, notFound, queryParams } from "../http";
import { photoCopyMaker } from "../photos";
import { profileRoute } from "./profiles";

// Progress photos (T2.7, Phase 2 plan §6.6, feature spec §28), the member's
// alone. The photo is first uploaded as an asset of kind `photo` (POST and
// PUT …/assets); placing it in a pose makes its row, then its display copy
// and thumbnail in the same request where the install can. Its images are
// served `private, no-cache`, as every asset is, so the phone asks again
// before each use and the session is checked every time.

const REFUSALS: Record<
  PhotoRefusal["refused"],
  { status: 409 | 413 | 415 | 422; message: string }
> = {
  day_ahead: { status: 422, message: "That day has not come yet" },
  photo_not_sent: { status: 422, message: "That photo has not been sent yet" },
  photo_type: { status: 415, message: "A photo must be a JPEG, PNG or HEIC file" },
  photo_too_large: { status: 413, message: "That photo is larger than 20 MB" },
  photo_in_use: { status: 409, message: "That photo is already shown" },
  pose_taken: { status: 409, message: "That pose already has a photo on that day" },
};

/** `/api/v1/profiles/:profileId/progress-photos`. */
export const photoRoutes = new Hono<AppEnv>()
  .get("/", profileRoute("progress_photos", "read"), queryParams(ProgressPhotoQuery), async (c) => {
    const { from, to } = c.req.valid("query");
    const body: ProgressPhotosResponse = {
      photos: await listProgressPhotos(c.get("scope"), from, to),
    };
    return c.json(body);
  })
  .post(
    "/",
    profileRoute("progress_photos", "write"),
    jsonBody(CreateProgressPhotoRequest),
    async (c) => {
      const scope = c.get("scope");
      const result = await createProgressPhoto(scope, c.req.valid("json"));
      if ("refused" in result) {
        const { status, message } = REFUSALS[result.refused];
        const error = errorBody(result.refused, message);
        if (result.refused === "pose_taken") {
          const body: ProgressPhotoResponse = { photo: result.photo };
          return c.json({ ...error, ...body }, status);
        }
        return c.json(error, status);
      }
      if ("idTaken" in result) {
        return c.json(errorBody("id_taken", "That ID is already in use"), 409);
      }
      if ("existing" in result) {
        const body: ProgressPhotoResponse = { photo: result.existing };
        return c.json(body, 200);
      }
      // A replaced photo's images go after the answer, as an asset's do.
      c.executionCtx.waitUntil(result.removeObjects());
      const photo = await makePhotoCopies(scope, result.created, photoCopyMaker(c.env.IMAGES));
      const body: ProgressPhotoResponse = { photo };
      return c.json(body, 201);
    },
  )
  .get("/:id", profileRoute("progress_photos", "read"), async (c) => {
    const id = c.req.param("id");
    if (!Id.safeParse(id).success) return notFound(c);
    const photo = await getProgressPhoto(c.get("scope"), id);
    if (photo === null) return notFound(c);
    const body: ProgressPhotoResponse = { photo };
    return c.json(body);
  })
  // Makes the copies again where they are missing: a request cut off, or the
  // image service failing on the day. A photo that has them is answered as it is.
  .post("/:id/copies", profileRoute("progress_photos", "write"), async (c) => {
    const id = c.req.param("id");
    if (!Id.safeParse(id).success) return notFound(c);
    const scope = c.get("scope");
    const photo = await getProgressPhoto(scope, id);
    if (photo === null) return notFound(c);
    const body: ProgressPhotoResponse = {
      photo: await makePhotoCopies(scope, photo, photoCopyMaker(c.env.IMAGES)),
    };
    return c.json(body);
  })
  .get(
    "/:id/image",
    profileRoute("progress_photos", "read"),
    queryParams(PhotoImageQuery),
    async (c) => {
      const id = c.req.param("id");
      if (!Id.safeParse(id).success) return notFound(c);
      const ifNoneMatch = c.req.header("If-None-Match");
      const found = await getPhotoImage(c.get("scope"), id, c.req.valid("query").size, (asset) =>
        matchesETag(ifNoneMatch, asset),
      );
      if (found === null || (found.body === null && !found.held)) return notFound(c);
      if (found.held)
        return new Response(null, { status: 304, headers: cacheHeaders(found.asset) });
      return new Response(found.body, { headers: contentHeaders(found.asset) });
    },
  )
  // The rows go first, in one batch; the objects go after the answer.
  .delete("/:id", profileRoute("progress_photos", "write"), async (c) => {
    const id = c.req.param("id");
    if (Id.safeParse(id).success) {
      const removeObjects = await deleteProgressPhoto(c.get("scope"), id);
      c.executionCtx.waitUntil(removeObjects());
    }
    return c.body(null, 204);
  });
