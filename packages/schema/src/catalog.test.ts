import { describe, expect, it } from "vitest";
import { CatalogImportCounts, emptyCatalogCounts } from "./catalog";

describe("an import's counts", () => {
  it("reads an import saved before a reason to leave out was added", () => {
    // As staging held its first import (22 Dec 2026), before `nothing_to_draw`:
    // read whole, the Exercise library screen could not load (25 Dec 2026).
    const saved = {
      ...emptyCatalogCounts(),
      leftOut: {
        license: 0,
        not_image: 0,
        picture_too_large: 10,
        picture_missing: 0,
        no_instructions: 23,
        too_long: 0,
      },
    };
    const read = CatalogImportCounts.safeParse(saved);
    expect(read.success).toBe(true);
    expect(read.data?.leftOut.nothing_to_draw).toBeUndefined();
  });

  it("still refuses a reason it does not know", () => {
    const counts = { ...emptyCatalogCounts(), leftOut: { made_up: 1 } };
    expect(CatalogImportCounts.safeParse(counts).success).toBe(false);
  });
});
