// Large records in R2 (implementation plan §9): what a stored file is, and how
// it is served. Nothing here touches the bucket; the data layer does that,
// through a scope (src/data/core/scope.ts).
//
// What a file is comes from its first bytes, never from what a client said.
// Only the image types below are served inline. Nothing is ever identified as
// HTML or SVG, so nothing from R2 is served as either from the app's origin;
// every answer also says `nosniff` and carries a sandboxing CSP.

/** How many leading bytes `sniffContentType` looks at. */
export const SNIFF_BYTES = 16;

/** The fallback for anything not recognised: served only as a download. */
export const UNKNOWN_TYPE = "application/octet-stream";

/** Image types a browser may show inline. Never `image/svg+xml`, which can carry script. */
const INLINE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/avif",
  "image/heic",
]);

const ascii = (bytes: Uint8Array, start: number, end: number) =>
  String.fromCharCode(...bytes.subarray(start, end));

const startsWith = (bytes: Uint8Array, prefix: readonly number[], offset = 0) =>
  bytes.length >= offset + prefix.length &&
  prefix.every((byte, index) => bytes[offset + index] === byte);

/** The ISO base media brands (`ftyp`) that mean HEIC or AVIF, as iPhones write them. */
const HEIC_BRANDS = new Set(["heic", "heix", "heim", "heis", "hevc", "hevx"]);
const AVIF_BRANDS = new Set(["avif", "avis"]);

/**
 * What a file is, from its first bytes (at least `SNIFF_BYTES` of them when
 * the file is that long). Recognises the image types above, PDF, gzip, zip
 * and FIT activity files; anything else is `application/octet-stream`.
 */
export function sniffContentType(head: Uint8Array): string {
  if (startsWith(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (startsWith(head, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (head.length >= 6 && (ascii(head, 0, 6) === "GIF87a" || ascii(head, 0, 6) === "GIF89a")) {
    return "image/gif";
  }
  if (head.length >= 12 && ascii(head, 0, 4) === "RIFF" && ascii(head, 8, 12) === "WEBP") {
    return "image/webp";
  }
  if (head.length >= 12 && ascii(head, 4, 8) === "ftyp") {
    const brand = ascii(head, 8, 12);
    if (HEIC_BRANDS.has(brand)) return "image/heic";
    if (AVIF_BRANDS.has(brand)) return "image/avif";
  }
  if (head.length >= 5 && ascii(head, 0, 5) === "%PDF-") return "application/pdf";
  if (startsWith(head, [0x1f, 0x8b])) return "application/gzip";
  if (startsWith(head, [0x50, 0x4b, 0x03, 0x04])) return "application/zip";
  // A FIT file's header is 12 or 14 bytes long and says ".FIT" at byte 8.
  if (head.length >= 12 && (head[0] === 12 || head[0] === 14) && ascii(head, 8, 12) === ".FIT") {
    return "application/vnd.ant.fit";
  }
  return UNKNOWN_TYPE;
}

/** Whether a sniffed type may be shown inline. */
export function isInlineType(contentType: string): boolean {
  return INLINE_TYPES.has(contentType);
}

/**
 * Passes a stream through unchanged, keeping a copy of its first `count`
 * bytes and nothing more. `head()` answers what has passed so far.
 */
export function keepHead(
  body: ReadableStream<Uint8Array>,
  count = SNIFF_BYTES,
): { body: ReadableStream<Uint8Array>; head: () => Uint8Array } {
  const head = new Uint8Array(count);
  let kept = 0;
  const copy = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      if (kept < count) {
        const part = chunk.subarray(0, count - kept);
        head.set(part, kept);
        kept += part.length;
      }
      controller.enqueue(chunk);
    },
  });
  return { body: body.pipeThrough(copy), head: () => head.slice(0, kept) };
}

/** The file extension a download is named with. */
const EXTENSIONS: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/heic": "heic",
  "application/pdf": "pdf",
  "application/gzip": "gz",
  "application/zip": "zip",
  "application/vnd.ant.fit": "fit",
};

/**
 * The headers a stored asset is served with. An image type from the list
 * above is inline; anything else is a download. The type is always one
 * `sniffContentType` gave, so never HTML or SVG.
 *
 * The phone may keep a copy, but asks again before each use (`no-cache`),
 * with the ETag, and gets 304 with no body while the file is unchanged. It is
 * not cached as immutable: the address is `/profiles/me/...`, the same for
 * every member, so a copy used without asking could be shown to the next
 * member on a shared phone, and a deleted file would stay readable (the T0.13
 * review, issue #24). Asking means the session and the profile are checked
 * every time.
 */
export function contentHeaders(asset: {
  readonly id: string;
  readonly contentType: string | null;
  readonly bytes: number;
  readonly sha256: string;
}): Headers {
  const type = asset.contentType ?? UNKNOWN_TYPE;
  const known = type === UNKNOWN_TYPE || type in EXTENSIONS;
  const contentType = known ? type : UNKNOWN_TYPE;
  const extension = EXTENSIONS[contentType] ?? "bin";
  const disposition = isInlineType(contentType) ? "inline" : "attachment";
  return new Headers({
    "Content-Type": contentType,
    "Content-Length": String(asset.bytes),
    "Content-Disposition": `${disposition}; filename="${asset.id}.${extension}"`,
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
    ...cacheHeaders(asset),
  });
}

/** What a stored asset's answers carry for the phone's cache: a 304 sends these alone. */
export function cacheHeaders(asset: { readonly sha256: string }): Record<string, string> {
  return { "Cache-Control": "private, no-cache", ETag: `"${asset.sha256}"` };
}

/**
 * Whether a request's `If-None-Match` names this asset's content: its ETag,
 * strong or weak, in a list, or `*`.
 */
export function matchesETag(header: string | undefined, asset: { readonly sha256: string }) {
  if (header === undefined) return false;
  return header
    .split(",")
    .map((tag) => tag.trim().replace(/^W\//, ""))
    .some((tag) => tag === "*" || tag === `"${asset.sha256}"`);
}
