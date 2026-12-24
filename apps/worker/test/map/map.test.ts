import { env } from "cloudflare:workers";
import {
  DEFAULT_MAP_CREDIT,
  MapFileResponse,
  MapSettingsResponse,
  MemberMapResponse,
  PMTILES_HEADER_BYTES,
} from "@fitnessflare/schema";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { MAP_TILES_KEY } from "../../src/data/core/scope";
import { type Cast, seedCast } from "../matrix/cast";
import { asMember } from "../matrix/request";

// The map's tiles file (T3.24, feature spec §66.2): the owner's named
// exception of 24 Dec 2026. One fixed object, nobody's, read by every member
// through their own scope, written by nothing in the app. The file here is
// invented: a PMTiles header naming an area, then bytes that count.

let cast: Cast;

const BOUNDS: [number, number, number, number] = [-1.5, 50.5, 0.5, 51.75];

function inventedFile(): Uint8Array {
  const bytes = new Uint8Array(4096);
  for (let i = 0; i < bytes.length; i++) bytes[i] = i % 251;
  const magic = "PMTiles";
  for (let i = 0; i < 7; i++) bytes[i] = magic.charCodeAt(i);
  bytes[7] = 3;
  const view = new DataView(bytes.buffer);
  BOUNDS.forEach((value, i) => {
    view.setInt32(102 + i * 4, Math.round(value * 1e7), true);
  });
  return bytes;
}

const FILE = inventedFile();

beforeAll(async () => {
  cast = await seedCast("map");
  await env.DB.exec("DELETE FROM install_settings");
});

afterEach(async () => {
  await env.BLOBS.delete(MAP_TILES_KEY);
  await env.DB.exec("DELETE FROM install_settings");
});

const as = (who: keyof Cast, method: string, path: string, body?: unknown, readOnly = false) =>
  asMember((cast[who] as { email: string }).email, method, path, body, { readOnly });

describe("with no file", () => {
  it("members see no map, and the owner's screen finds none", async () => {
    const member = await as("otherMember", "GET", "/profiles/me/map");
    expect(member.status).toBe(200);
    expect(MemberMapResponse.parse(await member.json()).map).toBeNull();
    const tiles = await as("otherMember", "GET", "/profiles/me/map/tiles");
    expect(tiles.status).toBe(404);
    const file = await as("installOwner", "GET", "/profiles/me/map/file");
    expect(MapFileResponse.parse(await file.json()).file).toBeNull();
  });

  it("a file that is not PMTiles is no map", async () => {
    await env.BLOBS.put(MAP_TILES_KEY, new Uint8Array(PMTILES_HEADER_BYTES + 10));
    const member = await as("owner", "GET", "/profiles/me/map");
    expect(MemberMapResponse.parse(await member.json()).map).toBeNull();
  });
});

describe("with a file", () => {
  it("every member reads its area and credit, read-only credentials too", async () => {
    await env.BLOBS.put(MAP_TILES_KEY, FILE);
    for (const who of ["owner", "otherMember", "readOnlyOwner", "admin"] as const) {
      const response = await as(who, "GET", "/profiles/me/map", undefined, who === "readOnlyOwner");
      expect(response.status).toBe(200);
      const { map } = MemberMapResponse.parse(await response.json());
      expect(map?.bounds).toEqual(BOUNDS);
      expect(map?.credit).toBe(DEFAULT_MAP_CREDIT);
    }
  });

  it("answers a range of bytes, as the map's reader asks", async () => {
    await env.BLOBS.put(MAP_TILES_KEY, FILE);
    const response = await asMember(
      cast.otherMember.email,
      "GET",
      "/profiles/me/map/tiles",
      undefined,
      {
        headers: { Range: "bytes=1000-1099" },
      },
    );
    expect(response.status).toBe(206);
    expect(response.headers.get("Content-Range")).toBe(`bytes 1000-1099/${FILE.length}`);
    expect(response.headers.get("Cache-Control")).toBe("private, no-cache");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(FILE.subarray(1000, 1100));
  });

  it("answers the whole file without a range", async () => {
    await env.BLOBS.put(MAP_TILES_KEY, FILE);
    const response = await as("owner", "GET", "/profiles/me/map/tiles");
    expect(response.status).toBe(200);
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(FILE);
  });

  it("is not another member's profile's to open", async () => {
    await env.BLOBS.put(MAP_TILES_KEY, FILE);
    const response = await as("otherMember", "GET", `/profiles/${cast.owner.id}/map/tiles`);
    expect(response.status).toBe(404);
  });

  it("the file's size and area are shown to the owner and admins only", async () => {
    await env.BLOBS.put(MAP_TILES_KEY, FILE);
    const owner = await as("installOwner", "GET", "/profiles/me/map/file");
    expect(MapFileResponse.parse(await owner.json()).file).toMatchObject({
      sizeBytes: FILE.length,
      bounds: BOUNDS,
    });
    expect((await as("otherMember", "GET", "/profiles/me/map/file")).status).toBe(403);
  });

  it("turned off, members see no map", async () => {
    await env.BLOBS.put(MAP_TILES_KEY, FILE);
    const put = await as("admin", "PUT", "/admin/map", { on: false, credit: "Invented credit" });
    expect(MapSettingsResponse.parse(await put.json())).toEqual({
      on: false,
      credit: "Invented credit",
    });
    const member = await as("otherMember", "GET", "/profiles/me/map");
    expect(MemberMapResponse.parse(await member.json()).map).toBeNull();
    await as("admin", "PUT", "/admin/map", { on: true, credit: "Invented credit" });
    const again = MemberMapResponse.parse(
      await (await as("otherMember", "GET", "/profiles/me/map")).json(),
    );
    expect(again.map?.credit).toBe("Invented credit");
  });
});

describe("who may change the settings", () => {
  it("not a member, nor a read-only credential", async () => {
    const body = { on: false, credit: "x" };
    expect((await as("otherMember", "PUT", "/admin/map", body)).status).toBe(403);
    expect((await as("installOwner", "PUT", "/admin/map", body, true)).status).toBe(403);
    const settings = MapSettingsResponse.parse(
      await (await as("installOwner", "GET", "/admin/map")).json(),
    );
    expect(settings).toEqual({ on: true, credit: DEFAULT_MAP_CREDIT });
  });

  it("refuses an empty credit", async () => {
    expect((await as("admin", "PUT", "/admin/map", { on: true, credit: "  " })).status).toBe(400);
  });
});
