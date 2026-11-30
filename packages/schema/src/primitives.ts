import { z } from "zod";

/**
 * Size caps, in one place. Each is a guard against a typo or an abusive
 * request, not a health rule: nothing here tells a member how much to drink.
 * Later tasks add their own caps here rather than beside their schemas.
 */
export const LIMITS = {
  /** A name a member gives something: a food, a meal, a meal type, a container. */
  nameLength: 200,
  /** A note on an entry, a food or a meal. */
  noteLength: 2000,
  /** An email address (RFC 5321's limit on a path). */
  emailLength: 254,
  /** One water entry, in millilitres. */
  waterEntryMl: 10_000,
  /**
   * One asset, in bytes. A request body is capped at 100 MB by Cloudflare on
   * the Free and Pro plans (Workers limits, checked 30 Nov 2026), and the
   * content arrives as one request.
   */
  assetBytes: 100_000_000,
} as const;

/** ISO 8601 UTC with milliseconds, as the Worker writes it into columns ending `_at`. */
export const Timestamp = z.iso.datetime();
export type Timestamp = z.infer<typeof Timestamp>;

/** A name a member types: trimmed, not empty, at most `LIMITS.nameLength`. */
export const Name = z.string().trim().min(1, "Must not be empty").max(LIMITS.nameLength);

/** A note a member types: trimmed, possibly empty, at most `LIMITS.noteLength`. */
export const Note = z.string().trim().max(LIMITS.noteLength);

/** One thing wrong with a request, named by the path of the field it concerns. */
export const FieldIssue = z.object({
  path: z.array(z.union([z.string(), z.number()])),
  message: z.string(),
});
export type FieldIssue = z.infer<typeof FieldIssue>;

/** The body of every refusal the API gives. */
export const ErrorBody = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    issues: z.array(FieldIssue).optional(),
  }),
});
export type ErrorBody = z.infer<typeof ErrorBody>;
