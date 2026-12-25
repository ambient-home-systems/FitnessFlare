// The catalog walk of Phase 3's gate, part 3 (T3.29), against an invented
// catalog answered by a stand-in for the API.

import { describe, expect, it } from "vitest";
import { walkCatalog } from "./catalog-walk.mjs";

type Image = { id: string; license: string; author: string | null; sourceUrl: string | null };
type Exercise = {
  id: string;
  retired: boolean;
  hasPicture: boolean;
  instructions: string[];
  license: string;
  author: string | null;
  sourceUrl: string | null;
  primaryMuscles: string[];
  secondaryMuscles: string[];
  images: Image[];
};

const exercise = (id: string, over: Partial<Exercise> = {}): Exercise => ({
  id,
  retired: false,
  hasPicture: false,
  instructions: ["Stand tall.", "Lift."],
  license: "unlicense",
  author: null,
  sourceUrl: null,
  primaryMuscles: ["chest"],
  secondaryMuscles: [],
  images: [],
  ...over,
});

/** A stand-in for the API: the catalog's two routes and its pictures. */
function api(exercises: Exercise[], pictures: Record<string, { status: number; type: string }>) {
  return async (path: string): Promise<Response> => {
    if (path === "/catalog/exercises") {
      return Response.json({ exercises });
    }
    const one = path.match(/^\/catalog\/exercises\/(.+)$/);
    if (one) {
      const found = exercises.find((e) => e.id === one[1]);
      return found ? Response.json({ exercise: found }) : new Response(null, { status: 404 });
    }
    const picture = path.match(/^\/catalog\/images\/(.+)$/);
    const served = picture ? pictures[picture[1] ?? ""] : undefined;
    if (!served) return new Response(null, { status: 404 });
    return new Response(served.status === 200 ? new Uint8Array([1, 2, 3]) : null, {
      status: served.status,
      headers: { "Content-Type": served.type },
    });
  };
}

const credited = (id: string): Image => ({
  id,
  license: "cc-by-sa-4.0",
  author: "A. Maker",
  sourceUrl: "https://example.com/picture",
});

describe("walkCatalog", () => {
  it("finds nothing wrong in a whole catalog, and counts what it walked", async () => {
    const walk = await walkCatalog(
      api(
        [
          exercise("e1", { hasPicture: true, images: [credited("p1")] }),
          exercise("e2"),
          exercise("e3", { retired: true, instructions: [] }),
        ],
        { p1: { status: 200, type: "image/jpeg" } },
      ),
    );
    expect(walk.problems).toEqual([]);
    expect(walk.counts).toEqual({ exercises: 2, retired: 1, pictures: 1, withDiagramOnly: 1 });
  });

  it("names each exercise and picture that falls short", async () => {
    const walk = await walkCatalog(
      api(
        [
          exercise("no-steps", { instructions: [" "] }),
          exercise("no-diagram", { primaryMuscles: [] }),
          exercise("text-uncredited", { license: "cc-by-4.0" }),
          exercise("pictures", {
            hasPicture: true,
            images: [
              { id: "uncredited", license: "cc-by-sa-3.0", author: null, sourceUrl: null },
              credited("gone"),
              credited("html"),
              { id: "free", license: "cc0", author: null, sourceUrl: null },
            ],
          }),
          exercise("disagrees", { hasPicture: true }),
        ],
        {
          uncredited: { status: 200, type: "image/png" },
          html: { status: 200, type: "text/html" },
          free: { status: 200, type: "image/webp" },
        },
      ),
    );
    expect(walk.problems).toEqual(
      expect.arrayContaining([
        { id: "no-steps", what: "no instructions" },
        { id: "no-diagram", what: "no picture and no muscles for its diagram" },
        { id: "text-uncredited", what: "no credit for its cc-by-4.0 text" },
        { id: "uncredited", what: "picture with no credit for its cc-by-sa-3.0 license" },
        { id: "gone", what: "picture answered 404" },
        { id: "html", what: "picture served as text/html" },
        { id: "disagrees", what: "its list entry and its pictures disagree" },
      ]),
    );
    expect(walk.problems).toHaveLength(7);
  });

  it("stops when the list cannot be read", async () => {
    await expect(walkCatalog(async () => new Response(null, { status: 401 }))).rejects.toThrow(
      "The catalog's list answered 401",
    );
  });
});
