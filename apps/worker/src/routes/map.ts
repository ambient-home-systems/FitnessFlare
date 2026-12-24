import type { MapFileResponse, MemberMapResponse } from "@fitnessflare/schema";
import { Hono } from "hono";
import { adminOnly } from "../auth/middleware";
import type { AppEnv } from "../auth/types";
import { mapFile, mapTiles, readMapSettings, systemScope } from "../data";
import { notFound } from "../http";
import { profileRoute } from "./profiles";

/*
 * The map under a track (T3.24, feature spec §66.2), at
 * `/api/v1/profiles/:profileId/map`. The tiles file is the install's, nobody's,
 * and holds no member's data: the owner's named exception of 24 Dec 2026 lets
 * every signed-in member read it through their own scope (`mapTiles()`), and
 * nothing here writes it. The routes are declared on the catalog kind's read
 * right, the one every member has to what is nobody's.
 */

/** As every answer under /api/v1 that is kept at all: the browser asks again, by the file's tag. */
const TILE_CACHE = "private, no-cache";

export const mapRoutes = new Hono<AppEnv>()
  // The map as members use it: null when the install has no file or has turned it off.
  .get("/", profileRoute("catalog_exercise_images", "read"), async (c) => {
    const [file, settings] = await Promise.all([
      mapFile(c.get("scope")),
      // The switch and the credit, set by the owner or an admin: no member's data.
      readMapSettings(systemScope(c.env.database, "the map's settings")),
    ]);
    const body: MemberMapResponse = {
      map:
        file && settings.on
          ? { bounds: file.bounds, credit: settings.credit, etag: file.etag }
          : null,
    };
    return c.json(body);
  })
  // The file's bytes, a range at a time as the map's reader asks for them.
  .get("/tiles", profileRoute("catalog_exercise_images", "read"), async (c) => {
    const range = c.req.header("Range");
    const object = await mapTiles(c.get("scope"), range ? c.req.raw.headers : undefined);
    if (object === null) return notFound(c);
    const headers = new Headers({
      "Content-Type": "application/octet-stream",
      "Cache-Control": TILE_CACHE,
      ETag: object.httpEtag,
      "Accept-Ranges": "bytes",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    });
    const part = object.range as { offset?: number; length?: number } | undefined;
    if (range && part && part.offset !== undefined && part.length !== undefined) {
      headers.set(
        "Content-Range",
        `bytes ${part.offset}-${part.offset + part.length - 1}/${object.size}`,
      );
      headers.set("Content-Length", String(part.length));
      return new Response(object.body, { status: 206, headers });
    }
    headers.set("Content-Length", String(object.size));
    return new Response(object.body, { headers });
  })
  // What Map under More shows of the file, for the owner and admins.
  .get("/file", profileRoute("catalog_exercise_images", "read"), adminOnly, async (c) => {
    const file = await mapFile(c.get("scope"));
    const body: MapFileResponse = {
      file: file
        ? { sizeBytes: file.sizeBytes, bounds: file.bounds, uploadedAt: file.uploadedAt }
        : null,
    };
    return c.json(body);
  });
