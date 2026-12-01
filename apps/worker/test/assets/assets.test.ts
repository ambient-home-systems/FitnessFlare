import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { AssetResponse, ErrorBody, newId } from "@fitnessflare/schema";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../src/app";
import { sniffContentType } from "../../src/blobs";
import { appBindings, ContentMismatch, openProfile } from "../../src/data";
import { Database } from "../../src/data/core/database";
import { assets } from "../../src/data/core/schema";
import { type Cast, seedCast } from "../matrix/cast";

// Large records in R2 through their routes (T0.9, implementation plan §9):
// the acceptance checks the permission matrix does not cover by itself. A
// 5 MB synthetic track goes up as a stream and comes back byte for byte; a
// wrong size or digest is refused and nothing is stored; nothing is served
// inline but known images, and never as HTML or SVG.

let cast: Cast;

beforeAll(async () => {
  cast = await seedCast("assets");
});

/** A request to the API as the cast's owner, signed in through the dev provider. */
async function request(
  method: string,
  path: string,
  init: { body?: BodyInit; headers?: Record<string, string> } = {},
  email = cast.owner.email,
): Promise<{ response: Response; ctx: ExecutionContext }> {
  const ctx = createExecutionContext();
  const response = await createApp().request(
    `http://localhost:8787/api/v1/profiles/me${path}`,
    {
      method,
      headers: { "sec-fetch-site": "same-origin", ...init.headers },
      ...(init.body === undefined ? {} : { body: init.body }),
    },
    { ...appBindings(env), AUTH_MODE: "dev", DEV_MEMBER_EMAIL: email },
    ctx,
  );
  return { response, ctx };
}

async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Makes the pending row: the first step. */
async function declare(id: string, bytes: number, digest: string, email = cast.owner.email) {
  const { response } = await request(
    "POST",
    "/assets",
    {
      body: JSON.stringify({ id, kind: "track", bytes, sha256: digest }),
      headers: { "content-type": "application/json" },
    },
    email,
  );
  return response;
}

/** Sends the content: the second step. */
async function upload(id: string, body: BodyInit, headers: Record<string, string> = {}) {
  const { response } = await request("PUT", `/assets/${id}/content`, {
    body,
    headers: { "content-type": "application/octet-stream", ...headers },
  });
  return response;
}

/** A body as text, whatever its content type says. */
async function textOf(response: Response) {
  return new TextDecoder().decode(await response.arrayBuffer());
}

async function code(response: Response) {
  return ErrorBody.parse(await response.json()).error.code;
}

async function row(id: string) {
  return await env.DB.prepare("SELECT * FROM assets WHERE id = ?").bind(id).first();
}

const objectKey = (id: string) => `assets/${cast.ownerId}/${id}`;

/** Declares and uploads `content` in one go, and answers the stored asset. */
async function store(content: Uint8Array, contentType = "application/octet-stream") {
  const id = newId();
  expect((await declare(id, content.length, await sha256(content))).status).toBe(201);
  const response = await upload(id, content, { "content-type": contentType });
  expect(response.status).toBe(200);
  return id;
}

// A synthetic GPS track: one point a second, as text, 5 MiB exactly. Made in
// chunks, so the upload below is a stream that never exists whole.
const TRACK_BYTES = 5 * 1024 * 1024;
const LINE_BYTES = 64;

function trackLine(n: number): string {
  const lat = (51.5 + Math.sin(n / 1000) / 100).toFixed(7);
  const lon = (-0.12 + Math.cos(n / 1000) / 100).toFixed(7);
  const ele = (30 + (n % 50) / 10).toFixed(1);
  return `${n},${lat},${lon},${ele}`.padEnd(LINE_BYTES - 1, " ").concat("\n");
}

function trackChunk(index: number, lines: number): Uint8Array {
  let text = "";
  for (let n = index * lines; n < (index + 1) * lines; n++) text += trackLine(n);
  return new TextEncoder().encode(text);
}

const LINES_PER_CHUNK = 1024;
const CHUNKS = TRACK_BYTES / (LINES_PER_CHUNK * LINE_BYTES);

/** The track as a stream, made a chunk at a time as it is read, with no length. */
function trackStream(): ReadableStream<Uint8Array> {
  let index = 0;
  return new ReadableStream({
    pull(controller) {
      if (index === CHUNKS) return controller.close();
      controller.enqueue(trackChunk(index, LINES_PER_CHUNK));
      index += 1;
    },
  });
}

async function trackDigest(): Promise<string> {
  const digest = new crypto.DigestStream("SHA-256");
  await trackStream().pipeTo(digest);
  return Array.from(new Uint8Array(await digest.digest), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

describe("a 5 MB track", () => {
  const id = newId();

  it("uploads as a stream and is stored, checked against its declared size and digest", async () => {
    const digest = await trackDigest();
    const declared = await declare(id, TRACK_BYTES, digest);
    expect(declared.status).toBe(201);
    expect(AssetResponse.parse(await declared.json()).asset).toMatchObject({
      status: "pending",
      contentType: null,
      bytes: TRACK_BYTES,
      sha256: digest,
    });

    const response = await upload(id, trackStream());

    expect(response.status).toBe(200);
    expect(AssetResponse.parse(await response.json()).asset).toMatchObject({
      status: "stored",
      contentType: "application/octet-stream",
      version: 2,
    });
    const object = await env.BLOBS.head(objectKey(id));
    expect(object?.size).toBe(TRACK_BYTES);
  });

  it("reads back byte for byte", async () => {
    const { response } = await request("GET", `/assets/${id}/content`);

    expect(response.status).toBe(200);
    expect(response.headers.get("content-length")).toBe(String(TRACK_BYTES));
    const body = new Uint8Array(await response.arrayBuffer());
    expect(body.length).toBe(TRACK_BYTES);
    const chunkBytes = LINES_PER_CHUNK * LINE_BYTES;
    for (let index = 0; index < CHUNKS; index++) {
      const expected = trackChunk(index, LINES_PER_CHUNK);
      const got = body.subarray(index * chunkBytes, (index + 1) * chunkBytes);
      expect(
        got.every((byte, i) => byte === expected[i]),
        `chunk ${index}`,
      ).toBe(true);
    }
  });

  it("is served as a private download that the phone asks about again before each use", async () => {
    const { response } = await request("GET", `/assets/${id}/content`);
    await response.body?.cancel();

    expect(response.headers.get("content-type")).toBe("application/octet-stream");
    expect(response.headers.get("content-disposition")).toBe(`attachment; filename="${id}.bin"`);
    expect(response.headers.get("cache-control")).toBe("private, no-cache");
    expect(response.headers.get("etag")).toBe(`"${await trackDigest()}"`);
  });
});

describe("each step, repeated", () => {
  it("makes the row once, and stores the content once", async () => {
    const content = new TextEncoder().encode("a short track");
    const id = newId();
    const digest = await sha256(content);

    const first = await declare(id, content.length, digest);
    const again = await declare(id, content.length, digest);
    expect(first.status).toBe(201);
    expect(again.status).toBe(200);
    const made = AssetResponse.parse(await first.json()).asset;
    expect(AssetResponse.parse(await again.json()).asset).toEqual(made);

    const stored = await upload(id, content);
    // Sent again, even with other bytes: the stored content never changes.
    const resent = await upload(id, new TextEncoder().encode("something else"));
    expect(stored.status).toBe(200);
    expect(resent.status).toBe(200);
    const asset = AssetResponse.parse(await stored.json()).asset;
    expect(AssetResponse.parse(await resent.json()).asset).toEqual(asset);
    expect(asset.version).toBe(2);

    const { response } = await request("GET", `/assets/${id}/content`);
    expect(await textOf(response)).toBe("a short track");
  });

  it("answers 409 for an ID another profile holds, and says nothing of it", async () => {
    const id = newId();
    const content = new TextEncoder().encode("theirs");
    expect((await declare(id, 6, await sha256(content), cast.otherMember.email)).status).toBe(201);

    const response = await declare(id, 6, await sha256(content));

    expect(response.status).toBe(409);
    expect(await code(response)).toBe("id_taken");
  });
});

describe("content that does not match what was declared", () => {
  const content = new TextEncoder().encode("ten bytes!");

  async function refused(declaredBytes: number, declaredDigest: string, body: BodyInit) {
    const id = newId();
    expect((await declare(id, declaredBytes, declaredDigest)).status).toBe(201);
    const response = await upload(id, body);
    return { id, response };
  }

  it.each([
    ["one byte short", content.length + 1],
    ["one byte over", content.length - 1],
  ])("is refused when it is %s, and nothing is stored", async (_, declaredBytes) => {
    // Sent as a stream, so no Content-Length warns the Worker in advance.
    const { id, response } = await refused(
      declaredBytes,
      await sha256(content),
      new Response(content).body as ReadableStream,
    );

    expect(response.status).toBe(422);
    expect(await code(response)).toBe("content_mismatch");
    expect((await row(id))?.status).toBe("pending");
    expect(await env.BLOBS.head(objectKey(id))).toBeNull();
  });

  it("is refused from its Content-Length before a byte is read", async () => {
    const { id, response } = await refused(content.length + 5, await sha256(content), content);

    expect(response.status).toBe(422);
    expect(await code(response)).toBe("content_mismatch");
    expect(await env.BLOBS.head(objectKey(id))).toBeNull();
  });

  it("is refused when its digest differs, and nothing is stored", async () => {
    const other = new TextEncoder().encode("ten bytes?");
    const { id, response } = await refused(content.length, await sha256(other), content);

    expect(response.status).toBe(422);
    expect(await code(response)).toBe("content_mismatch");
    expect((await row(id))?.status).toBe("pending");
    expect(await env.BLOBS.head(objectKey(id))).toBeNull();
  });

  it("can then be sent again, right", async () => {
    const { id } = await refused(content.length, await sha256(content), "ten bytes?");

    const response = await upload(id, content);

    expect(response.status).toBe(200);
    expect((await row(id))?.status).toBe("stored");
  });

  it("with no body at all is refused", async () => {
    const id = newId();
    expect((await declare(id, content.length, await sha256(content))).status).toBe(201);
    const { response } = await request("PUT", `/assets/${id}/content`, {
      headers: { "content-type": "application/octet-stream" },
    });

    expect(response.status).toBe(422);
  });
});

describe("the Worker's own check of the digest", () => {
  it("deletes what a bucket stored without checking, and refuses it", async () => {
    // R2 refuses a wrong digest itself (the local simulator does), but its
    // documentation does not say so. This bucket ignores the digest, as R2
    // might, to show the Worker's own check is enough on its own.
    const careless = new Proxy(env.BLOBS, {
      get(target, name) {
        if (name === "put") {
          return (key: string, value: ReadableStream) => target.put(key, value);
        }
        const value = Reflect.get(target, name);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    const scope = await openProfile(Database.open(env.DB, careless), cast.owner.actor, "me");
    const id = newId();
    const content = new TextEncoder().encode("ten bytes!");

    await expect(
      scope.putObject(assets, id, new Response(content).body as ReadableStream, {
        bytes: content.length,
        sha256: await sha256(new TextEncoder().encode("ten bytes?")),
      }),
    ).rejects.toBeInstanceOf(ContentMismatch);
    expect(await env.BLOBS.head(objectKey(id))).toBeNull();
  });
});

describe("serving", () => {
  const png = Uint8Array.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52,
  ]);

  it("shows a known image inline, by what its bytes are", async () => {
    // Sent as something else: the request's content type is never believed.
    const id = await store(png, "text/html");
    const { response } = await request("GET", `/assets/${id}/content`);
    await response.body?.cancel();

    expect(response.headers.get("content-type")).toBe("image/png");
    expect(response.headers.get("content-disposition")).toBe(`inline; filename="${id}.png"`);
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it.each([
    ["HTML", "<!doctype html><html><body><script>alert(1)</script></body></html>", "text/html"],
    [
      "SVG",
      '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
      "image/svg+xml",
    ],
    ["an SVG behind an XML declaration", '<?xml version="1.0"?><svg/>', "image/svg+xml"],
  ])("never serves %s inline, or as itself", async (_, text, claimed) => {
    const id = await store(new TextEncoder().encode(text), claimed);
    const { response } = await request("GET", `/assets/${id}/content`);

    expect(response.headers.get("content-type")).toBe("application/octet-stream");
    expect(response.headers.get("content-disposition")).toMatch(/^attachment;/);
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("content-security-policy")).toBe("default-src 'none'; sandbox");
    expect(await textOf(response)).toBe(text);
  });

  it("answers 409 while the content is not stored yet", async () => {
    const id = newId();
    expect((await declare(id, 5, await sha256(new Uint8Array(5)))).status).toBe(201);

    const { response } = await request("GET", `/assets/${id}/content`);

    expect(response.status).toBe(409);
    expect(await code(response)).toBe("not_stored");
  });

  it("answers 404 for an asset that does not exist", async () => {
    const { response } = await request("GET", `/assets/${newId()}/content`);
    expect(response.status).toBe(404);
  });
});

describe("a copy the phone kept (issue #24)", () => {
  const content = new TextEncoder().encode("a progress photo, as far as this test cares");
  let id = "";
  let etag = "";

  beforeAll(async () => {
    id = await store(content);
    etag = `"${await sha256(content)}"`;
  });

  it.each([
    ["its ETag", () => etag],
    ["its ETag, weak", () => `W/${etag}`],
    ["a list holding it", () => `"something-else", ${etag}`],
  ])("is still good for its owner, asked with %s: 304 and no body", async (_, header) => {
    const { response } = await request("GET", `/assets/${id}/content`, {
      headers: { "if-none-match": header() },
    });

    expect(response.status).toBe(304);
    expect(await response.text()).toBe("");
    expect(response.headers.get("etag")).toBe(etag);
    expect(response.headers.get("cache-control")).toBe("private, no-cache");
  });

  it("is sent again whole when it is not what the phone kept", async () => {
    const { response } = await request("GET", `/assets/${id}/content`, {
      headers: { "if-none-match": '"not-this-one"' },
    });

    expect(response.status).toBe(200);
    expect(await textOf(response)).toBe(new TextDecoder().decode(content));
  });

  it("is never confirmed to another member at the same address", async () => {
    // The address is /profiles/me/..., the same for every member: on a shared
    // phone the next member's request carries the first member's ETag.
    const { response } = await request(
      "GET",
      `/assets/${id}/content`,
      { headers: { "if-none-match": etag } },
      cast.otherMember.email,
    );

    expect(response.status).toBe(404);
  });

  it("is not confirmed once the asset is deleted", async () => {
    const { ctx } = await request("DELETE", `/assets/${id}`);
    await waitOnExecutionContext(ctx);

    const { response } = await request("GET", `/assets/${id}/content`, {
      headers: { "if-none-match": etag },
    });

    expect(response.status).toBe(404);
  });
});

describe("deleting", () => {
  it("removes the row before answering, and the object after", async () => {
    const id = await store(new TextEncoder().encode("to be deleted"));
    expect(await env.BLOBS.head(objectKey(id))).not.toBeNull();

    const { response, ctx } = await request("DELETE", `/assets/${id}`);

    expect(response.status).toBe(204);
    expect(await row(id)).toBeNull();
    await waitOnExecutionContext(ctx);
    expect(await env.BLOBS.head(objectKey(id))).toBeNull();

    const { response: again } = await request("DELETE", `/assets/${id}`);
    expect(again.status).toBe(204);
  });

  it("cannot reach another profile's object", async () => {
    const id = newId();
    const content = new TextEncoder().encode("another member's");
    expect((await declare(id, content.length, await sha256(content))).status).toBe(201);
    expect((await upload(id, content)).status).toBe(200);

    // Another member deletes the same ID in their own profile: nothing of the owner's goes.
    const { ctx } = await request("DELETE", `/assets/${id}`, {}, cast.otherMember.email);
    await waitOnExecutionContext(ctx);

    expect(await row(id)).not.toBeNull();
    expect(await env.BLOBS.head(objectKey(id))).not.toBeNull();
  });
});

describe("sniffContentType", () => {
  const bytes = (...values: number[]) => Uint8Array.from(values);
  const text = (value: string) => new TextEncoder().encode(value);

  it.each([
    ["image/png", bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)],
    ["image/jpeg", bytes(0xff, 0xd8, 0xff, 0xe0)],
    ["image/gif", text("GIF89a")],
    ["image/webp", text("RIFF\0\0\0\0WEBPVP8 ")],
    ["image/heic", text("\0\0\0\x18ftypheic")],
    ["image/avif", text("\0\0\0\x1cftypavif")],
    ["application/pdf", text("%PDF-1.7")],
    ["application/gzip", bytes(0x1f, 0x8b, 0x08)],
    ["application/zip", bytes(0x50, 0x4b, 0x03, 0x04)],
    ["application/vnd.ant.fit", text("\x0e\x10\0\0\0\0\0\0.FIT")],
    ["application/octet-stream", text("<svg>")],
    ["application/octet-stream", text("<html>")],
    ["application/octet-stream", bytes()],
  ])("finds %s", (type, head) => {
    expect(sniffContentType(head)).toBe(type);
  });
});
