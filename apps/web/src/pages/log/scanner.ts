import { isFoodBarcode, upcEToA } from "./logging";

/*
 * Reading a barcode from the camera (T1.17, feature spec §6). iOS Safari
 * has no built-in barcode reader (the Shape Detection API is behind a flag
 * there, and has not worked on iOS since 18), so the reader is ZXing-C++
 * built to WebAssembly, through the `barcode-detector` ponyfill, with its
 * `.wasm` served from the app's own origin. Where a browser has its own
 * `BarcodeDetector` reading these formats, that is used. The picture never
 * leaves the phone.
 */

/** The barcodes found on food. */
export const FOOD_FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e"] as const;
type Format = (typeof FOOD_FORMATS)[number];

/** What reads a frame: the barcodes in it, each with its format and digits. */
export type Reader = {
  detect: (source: HTMLVideoElement) => Promise<{ format: string; rawValue: string }[]>;
};

type DetectorClass = {
  new (options: { formats: string[] }): Reader;
  getSupportedFormats: () => Promise<string[]>;
};

/** The browser's own reader, when it reads every food format. */
async function nativeReader(): Promise<Reader | null> {
  const Native = (globalThis as { BarcodeDetector?: DetectorClass }).BarcodeDetector;
  if (!Native) return null;
  try {
    const formats = await Native.getSupportedFormats();
    if (!FOOD_FORMATS.every((f) => formats.includes(f))) return null;
    return new Native({ formats: [...FOOD_FORMATS] });
  } catch {
    return null;
  }
}

/** The WebAssembly reader, loaded on demand: only when the member presses Scan. */
async function wasmReader(): Promise<Reader> {
  const [{ BarcodeDetector, prepareZXingModule }, { default: wasmUrl }] = await Promise.all([
    import("barcode-detector/ponyfill"),
    import("zxing-wasm/reader/zxing_reader.wasm?url"),
  ]);
  prepareZXingModule({
    overrides: {
      // From the app's own origin, never a CDN.
      locateFile: (path: string, prefix: string) =>
        path.endsWith(".wasm") ? wasmUrl : prefix + path,
    },
  });
  return new BarcodeDetector({ formats: [...FOOD_FORMATS] });
}

export async function makeReader(): Promise<Reader> {
  return (await nativeReader()) ?? (await wasmReader());
}

/** A reading as the digits to look up: a UPC-E widened to its UPC-A; null for anything not on food. */
export function digitsOf(reading: { format: string; rawValue: string }): string | null {
  const digits = reading.rawValue.replace(/\D/g, "");
  if (!FOOD_FORMATS.includes(reading.format as Format)) return null;
  const widened = reading.format === "upc_e" ? upcEToA(digits) : digits;
  return widened && isFoodBarcode(widened) ? widened : null;
}
