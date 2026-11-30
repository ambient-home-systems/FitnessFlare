import { z } from "zod";
import { LocalDate } from "./dates";
import { Id } from "./id";

/**
 * The most one water entry may hold, in millilitres. A guard against a typo,
 * not a health rule. T0.4's `LIMITS` takes it over.
 */
export const MAX_WATER_ML = 10_000;

/** An amount of water in millilitres, as stored: never rounded. */
const AmountMl = z.number().positive("Must be more than nothing").max(MAX_WATER_ML);

/**
 * Water drunk on a day (implementation plan §6.1). Family holding `diary` may
 * log it in someone's profile; `createdByMemberId` says who did. Containers
 * arrive with T1.12, so `containerId` is always null until then.
 */
export const WaterEntry = z.object({
  id: Id,
  profileId: Id,
  localDate: LocalDate,
  amountMl: z.number(),
  containerId: Id.nullable(),
  loggedAt: z.iso.datetime(),
  /** Null once the member who logged it has been removed. */
  createdByMemberId: Id.nullable(),
  version: z.number().int(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type WaterEntry = z.infer<typeof WaterEntry>;

/** `GET /api/v1/profiles/:profileId/water-entries?date=` */
export const WaterEntriesQuery = z.object({ date: LocalDate }).strict();
export type WaterEntriesQuery = z.infer<typeof WaterEntriesQuery>;

/** `GET /api/v1/profiles/:profileId/water-entries`: a day's entries, oldest first. */
export const WaterEntriesResponse = z.object({ entries: z.array(WaterEntry) });
export type WaterEntriesResponse = z.infer<typeof WaterEntriesResponse>;

/**
 * `POST /api/v1/profiles/:profileId/water-entries`. The client sends the ID,
 * so sending it again returns the same entry (implementation plan §3.1).
 */
export const CreateWaterEntryRequest = z
  .object({
    id: Id,
    localDate: LocalDate,
    amountMl: AmountMl,
  })
  .strict();
export type CreateWaterEntryRequest = z.infer<typeof CreateWaterEntryRequest>;

/**
 * `PATCH /api/v1/profiles/:profileId/water-entries/:id`. Names the version it
 * read; a stale one answers 409 with the current entry.
 */
export const UpdateWaterEntryRequest = z
  .object({
    version: z.number().int().positive(),
    localDate: LocalDate.optional(),
    amountMl: AmountMl.optional(),
  })
  .strict()
  .refine((body) => body.localDate !== undefined || body.amountMl !== undefined, {
    message: "Nothing to change",
  });
export type UpdateWaterEntryRequest = z.infer<typeof UpdateWaterEntryRequest>;

/** One entry: the answer to a create or an update, and the body of a 409. */
export const WaterEntryResponse = z.object({ entry: WaterEntry });
export type WaterEntryResponse = z.infer<typeof WaterEntryResponse>;
