import { cleanup, render, screen } from "@testing-library/react";
import jsQR from "jsqr";
import { afterEach, describe, expect, it } from "vitest";
import { QrCode, qrPath } from "./QrCode";

afterEach(cleanup);

const URI =
  "otpauth://totp/FitnessFlare:alex%40example.com?secret=JBSWY3DPEHPK3PXPMFRGGZDFMZTWQ2LK&issuer=FitnessFlare";

/** Paints the path's squares into pixels, 8 to a module, and reads them back as a scanner would. */
function scan(size: number, path: string): string | undefined {
  const scale = 8;
  const width = size * scale;
  const pixels = new Uint8ClampedArray(width * width * 4).fill(255);
  for (const [, x, y] of path.matchAll(/M(\d+) (\d+)h1v1h-1z/g)) {
    for (let dy = 0; dy < scale; dy++) {
      for (let dx = 0; dx < scale; dx++) {
        const i = ((Number(y) * scale + dy) * width + Number(x) * scale + dx) * 4;
        pixels.fill(0, i, i + 3);
      }
    }
  }
  return jsQR(pixels, width, width)?.data;
}

describe("the QR code", () => {
  it("draws a code that scans back to the setup address", () => {
    const { size, path } = qrPath(URI);
    expect(scan(size, path)).toBe(URI);
  });

  it("is an image with a name, in the QR colours", () => {
    render(<QrCode value={URI} label="QR code" />);
    const image = screen.getByRole("img", { name: "QR code" });
    expect(image.getAttribute("class")).toContain("bg-qr-ground");
    expect(image.querySelector("path")?.getAttribute("class")).toBe("fill-qr-ink");
  });
});
