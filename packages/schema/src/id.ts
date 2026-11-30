import { z } from "zod";

type RandomSource = { getRandomValues<T extends Uint8Array>(array: T): T };

/**
 * A new UUIDv7: 48 bits of Unix milliseconds, then random bits. IDs made later
 * sort later, which keeps new rows together in the index. Ported from
 * Recipeflare.
 *
 * Works in Workers, browsers and Node, which all provide a global `crypto`.
 * T0.7 added this module for the members table; T0.4 owns the rest of it.
 */
export function newId(now: number = Date.now()): string {
  const bytes = new Uint8Array(16);
  (globalThis as unknown as { crypto: RandomSource }).crypto.getRandomValues(bytes);

  let time = Math.floor(now);
  for (let i = 5; i >= 0; i--) {
    bytes[i] = time % 256;
    time = Math.floor(time / 256);
  }
  // Version 7 in the high nibble of byte 6; RFC 9562 variant in byte 8.
  bytes[6] = 0x70 | ((bytes[6] ?? 0) & 0x0f);
  bytes[8] = 0x80 | ((bytes[8] ?? 0) & 0x3f);

  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}

/** A row's ID: a UUIDv7 in lower case, as `newId()` makes. */
export const Id = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/, "Not an ID");
export type Id = z.infer<typeof Id>;
