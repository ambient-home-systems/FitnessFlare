import { type AssetResponse, CreateAssetRequest, Id } from "@fitnessflare/schema";
import { Hono } from "hono";
import type { AppEnv } from "../auth/types";
import { cacheHeaders, contentHeaders, matchesETag } from "../blobs";
import { createAsset, deleteAsset, getAssetContent, storeAssetContent } from "../data";
import { errorBody, jsonBody, notFound } from "../http";
import { profileRoute } from "./profiles";

/** The request's `Content-Length`, or null when it sent none or one that is not a number. */
function contentLength(header: string | undefined): number | null {
  if (header === undefined || !/^\d+$/.test(header)) return null;
  return Number(header);
}

/**
 * `/api/v1/profiles/:profileId/assets` (T0.9): large records in R2,
 * uploaded in two steps (implementation plan §9). Private to the profile's
 * owner. No screen uses them yet; Phase 2's photos and Phase 3's tracks will.
 */
export const assetRoutes = new Hono<AppEnv>()
  .post("/", profileRoute("assets", "write"), jsonBody(CreateAssetRequest), async (c) => {
    const result = await createAsset(c.get("scope"), c.req.valid("json"));
    if ("idTaken" in result) {
      return c.json(errorBody("id_taken", "That ID is already in use"), 409);
    }
    if ("created" in result) {
      const body: AssetResponse = { asset: result.created };
      return c.json(body, 201);
    }
    const body: AssetResponse = { asset: result.existing };
    return c.json(body, 200);
  })
  // The body is the file itself, streamed to R2; its content type is ignored.
  .put("/:id/content", profileRoute("assets", "write"), async (c) => {
    const id = c.req.param("id");
    if (!Id.safeParse(id).success) return notFound(c);
    const asset = await storeAssetContent(
      c.get("scope"),
      id,
      c.req.raw.body,
      contentLength(c.req.header("Content-Length")),
    );
    if (asset === null) return notFound(c);
    const body: AssetResponse = { asset };
    return c.json(body);
  })
  .get("/:id/content", profileRoute("assets", "read"), async (c) => {
    const id = c.req.param("id");
    if (!Id.safeParse(id).success) return notFound(c);
    const ifNoneMatch = c.req.header("If-None-Match");
    const found = await getAssetContent(c.get("scope"), id, (asset) =>
      matchesETag(ifNoneMatch, asset),
    );
    if (found === null) return notFound(c);
    // Asked again by a phone that kept a copy: the session and the profile
    // were checked on the way here, and nothing is read from R2.
    if (found.held) return new Response(null, { status: 304, headers: cacheHeaders(found.asset) });
    if (found.body === null) {
      return c.json(errorBody("not_stored", "This file has not been uploaded yet"), 409);
    }
    return new Response(found.body, { headers: contentHeaders(found.asset) });
  })
  // The row goes first; the object goes after the answer (§9).
  .delete("/:id", profileRoute("assets", "write"), async (c) => {
    const id = c.req.param("id");
    if (Id.safeParse(id).success) {
      const removeObject = await deleteAsset(c.get("scope"), id);
      c.executionCtx.waitUntil(removeObject());
    }
    return c.body(null, 204);
  });
