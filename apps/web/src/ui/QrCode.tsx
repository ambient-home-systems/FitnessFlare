import { useMemo } from "react";
import { encode } from "uqr";

/** The code for `value` as an SVG path, one unit square per dark module, and its width in modules. */
export function qrPath(value: string): { size: number; path: string } {
  const qr = encode(value, { ecc: "M", border: 4 });
  let path = "";
  qr.data.forEach((row, y) => {
    row.forEach((dark, x) => {
      if (dark) {
        path += `M${x} ${y}h1v1h-1z`;
      }
    });
  });
  return { size: qr.size, path };
}

/**
 * A QR code, drawn as one SVG path. Always black on white, in both themes,
 * since not every scanner reads one the other way round; the two colours are
 * tokens of their own (`qr-ink`, `qr-ground`). The quiet zone around it is
 * the four modules the standard asks for.
 */
export function QrCode({ value, label }: { value: string; label: string }) {
  const { size, path } = useMemo(() => qrPath(value), [value]);

  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      className="block size-[200px] rounded-sm bg-qr-ground"
    >
      <path d={path} className="fill-qr-ink" />
    </svg>
  );
}
