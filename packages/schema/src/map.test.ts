import { describe, expect, it } from "vitest";
import { boundsInside, PMTILES_HEADER_BYTES, pmtilesBounds } from "./map";

/** A PMTiles version 3 header with the given area, the rest zero. */
function header(bounds: [number, number, number, number], magic = "PMTiles", version = 3) {
  const bytes = new Uint8Array(PMTILES_HEADER_BYTES);
  for (let i = 0; i < 7; i++) bytes[i] = magic.charCodeAt(i);
  bytes[7] = version;
  const view = new DataView(bytes.buffer);
  bounds.forEach((value, i) => {
    view.setInt32(102 + i * 4, Math.round(value * 1e7), true);
  });
  return bytes;
}

describe("pmtilesBounds", () => {
  it("reads the area a file covers", () => {
    expect(pmtilesBounds(header([-0.51, 51.28, 0.33, 51.69]))).toEqual([-0.51, 51.28, 0.33, 51.69]);
  });

  it("refuses what is not a version 3 file", () => {
    expect(pmtilesBounds(header([0, 0, 1, 1], "PMTilez"))).toBeNull();
    expect(pmtilesBounds(header([0, 0, 1, 1], "PMTiles", 2))).toBeNull();
    expect(pmtilesBounds(new Uint8Array(20))).toBeNull();
  });

  it("refuses an area that is not one", () => {
    expect(pmtilesBounds(header([1, 0, 0, 1]))).toBeNull();
    expect(pmtilesBounds(header([0, 0, 1, 95]))).toBeNull();
  });
});

describe("boundsInside", () => {
  it("is true only when the whole of the inner area is inside", () => {
    expect(boundsInside([0.1, 0.1, 0.2, 0.2], [0, 0, 1, 1])).toBe(true);
    expect(boundsInside([-0.1, 0.1, 0.2, 0.2], [0, 0, 1, 1])).toBe(false);
  });
});
