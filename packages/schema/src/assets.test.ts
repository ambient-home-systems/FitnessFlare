import { describe, expect, it } from "vitest";
import { CreateAssetRequest } from "./assets";
import { newId } from "./id";
import { LIMITS } from "./primitives";

describe("CreateAssetRequest", () => {
  const id = newId();
  const sha256 = "AB".repeat(32);

  it("takes an ID, a kind, a size and a digest, and keeps the digest in lower case", () => {
    expect(CreateAssetRequest.parse({ id, kind: "track", bytes: 5, sha256 })).toEqual({
      id,
      kind: "track",
      bytes: 5,
      sha256: "ab".repeat(32),
    });
  });

  it.each([
    ["an unknown kind", { id, kind: "page", bytes: 5, sha256 }],
    ["no bytes", { id, kind: "track", bytes: 0, sha256 }],
    ["too many bytes", { id, kind: "track", bytes: LIMITS.assetBytes + 1, sha256 }],
    ["a part byte", { id, kind: "track", bytes: 1.5, sha256 }],
    ["a short digest", { id, kind: "track", bytes: 5, sha256: "ab" }],
    ["a digest that is not hex", { id, kind: "track", bytes: 5, sha256: "zz".repeat(32) }],
    ["a content type", { id, kind: "track", bytes: 5, sha256, contentType: "text/html" }],
    ["an owner", { id, kind: "track", bytes: 5, sha256, memberId: newId() }],
  ])("refuses %s", (_, body) => {
    expect(CreateAssetRequest.safeParse(body).success).toBe(false);
  });
});
