import { PHOTO_COPY_EDGE } from "@fitnessflare/schema";
import type { CopyMaker, PhotoCopy } from "./data";

// A progress photo's two copies (T2.7, Phase 2 plan §6.6), made with the
// Images binding: a display copy and a thumbnail, each JPEG, never enlarged,
// with the phone's orientation applied to the pixels. Nothing here touches
// the database or the bucket; the data layer stores what this makes.
//
// The Images binding applies the orientation before it filters metadata, and
// by default keeps only C2PA and the EXIF copyright tag. The binding takes no
// option to drop those too, so each copy is stripped here of every metadata
// segment but its colour profile: no EXIF (where the photo was taken among
// it), no XMP, no IPTC, no C2PA, no comment.

const streamOf = (bytes: Uint8Array) => new Blob([bytes]).stream() as ReadableStream<Uint8Array>;

const ascii = (bytes: Uint8Array, start: number, length: number) =>
  String.fromCharCode(...bytes.subarray(start, start + length));

/** Markers that stand alone, with no length: TEM and RST0 to RST7. */
const STANDALONE = new Set([0x01, 0xd0, 0xd1, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7]);

/** Whether a segment is kept: everything but metadata, and of metadata only JFIF, ICC and Adobe. */
function keeps(marker: number, data: Uint8Array): boolean {
  // APP0: JFIF only (JFXX carries a thumbnail).
  if (marker === 0xe0) return ascii(data, 0, 5) === "JFIF\0";
  // APP2: the colour profile only (MPF, the other user, carries more images).
  if (marker === 0xe2) return ascii(data, 0, 12) === "ICC_PROFILE\0";
  // APP14: Adobe's colour transform flag, which decoding needs.
  if (marker === 0xee) return ascii(data, 0, 5) === "Adobe";
  // Every other APPn (EXIF, XMP, IPTC, C2PA's JUMBF, ...) and comments go.
  if (marker >= 0xe0 && marker <= 0xef) return false;
  if (marker === 0xfe) return false;
  return true;
}

/**
 * A JPEG with every metadata segment taken out but JFIF, the colour profile
 * and Adobe's flag. The image data is copied unchanged. Throws on anything
 * that is not a well-formed JPEG, so a copy that cannot be read is never
 * stored.
 */
export function stripJpegMetadata(jpeg: Uint8Array): Uint8Array {
  if (jpeg[0] !== 0xff || jpeg[1] !== 0xd8) throw new Error("Not a JPEG");
  const parts: Uint8Array[] = [jpeg.subarray(0, 2)];
  let at = 2;
  for (;;) {
    if (at >= jpeg.length || jpeg[at] !== 0xff) throw new Error("A JPEG segment was expected");
    // Fill bytes: any number of 0xFF before a marker.
    let markerAt = at;
    while (jpeg[markerAt + 1] === 0xff) markerAt++;
    const marker = jpeg[markerAt + 1];
    if (marker === undefined) throw new Error("The JPEG ended early");
    if (STANDALONE.has(marker)) {
      parts.push(jpeg.subarray(markerAt, markerAt + 2));
      at = markerAt + 2;
      continue;
    }
    if (marker === 0xd9) {
      parts.push(jpeg.subarray(markerAt, markerAt + 2));
      break;
    }
    const high = jpeg[markerAt + 2];
    const low = jpeg[markerAt + 3];
    if (high === undefined || low === undefined) throw new Error("The JPEG ended early");
    const length = (high << 8) | low;
    const end = markerAt + 2 + length;
    if (length < 2 || end > jpeg.length) throw new Error("A JPEG segment runs past the end");
    if (keeps(marker, jpeg.subarray(markerAt + 4, end))) parts.push(jpeg.subarray(markerAt, end));
    at = end;
    // Start of scan: the entropy-coded data and everything after it are kept as they are.
    if (marker === 0xda) {
      parts.push(jpeg.subarray(at));
      break;
    }
  }
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

async function copyOf(
  images: ImagesBinding,
  original: Uint8Array,
  edge: number,
): Promise<PhotoCopy> {
  const result = await images
    .input(streamOf(original))
    // Never enlarged: a small photo keeps its size.
    .transform({ width: edge, height: edge, fit: "scale-down" })
    .output({ format: "image/jpeg", quality: 85 });
  const bytes = stripJpegMetadata(new Uint8Array(await result.response().arrayBuffer()));
  const info = await images.info(streamOf(bytes));
  if (!("width" in info)) throw new Error("A copy has no size");
  return { bytes, width: info.width, height: info.height };
}

/**
 * The maker of a photo's copies for the data layer, or null where the install
 * has no Images binding. A failure is logged, with nothing of the photo, and
 * answers null: the photo is then shown as it was sent.
 */
export function photoCopyMaker(images: ImagesBinding | undefined): CopyMaker | null {
  if (images === undefined) return null;
  return async (original) => {
    try {
      const display = await copyOf(images, original, PHOTO_COPY_EDGE.display);
      const thumb = await copyOf(images, original, PHOTO_COPY_EDGE.thumb);
      return { display, thumb };
    } catch (error) {
      console.error("photos: could not make a photo's copies", error);
      return null;
    }
  };
}
