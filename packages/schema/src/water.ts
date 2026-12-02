import { z } from "zod";
import { LocalDate } from "./dates";
import { Id } from "./id";
import { LIMITS, Name, Timestamp } from "./primitives";

/** An amount of water in millilitres, as stored: never rounded. */
const AmountMl = z.number().positive("Must be more than nothing").max(LIMITS.waterEntryMl);

/**
 * Water drunk on a day (implementation plan §6.1). Only the profile's own
 * member reads or writes it, so `createdByMemberId` is always theirs.
 * `amountMl` is what counts towards the day: a container's share is applied
 * once, when the entry is logged (T1.12). `containerId` names the container
 * it was logged with, which may since have been deleted; null for an amount
 * typed.
 */
export const WaterEntry = z.object({
  id: Id,
  profileId: Id,
  localDate: LocalDate,
  amountMl: z.number(),
  containerId: Id.nullable(),
  loggedAt: Timestamp,
  /** Null once the member who logged it has been removed. */
  createdByMemberId: Id.nullable(),
  version: z.number().int(),
  createdAt: Timestamp,
  updatedAt: Timestamp,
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
 * With a container and no amount, it logs one of that container: its volume
 * times what it counts as (feature spec §3.6, T1.12). With an amount, the
 * amount is what counts, as given: Undo sends an entry back as it was, and
 * its container's share is never applied twice.
 */
export const CreateWaterEntryRequest = z
  .object({
    id: Id,
    localDate: LocalDate,
    amountMl: AmountMl.optional(),
    containerId: Id.nullable().optional(),
  })
  .strict()
  .refine((body) => body.amountMl !== undefined || typeof body.containerId === "string", {
    message: "An amount or a container",
    path: ["amountMl"],
  });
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

/** What a container counts as: more than nothing, at most all water. */
const HydrationFactor = z.number().positive("Must be more than 0").max(1, "At most 100%");
const VolumeMl = z.number().positive("Must be more than nothing").max(LIMITS.waterEntryMl);

/**
 * A water container (feature spec §13.5, T1.12): a name, its volume in
 * millilitres, and what it counts as, 1 for water and less for a drink that
 * should count as less than its volume. The first three, in the member's
 * order, are Today's quick-add buttons.
 */
export const WaterContainer = z.object({
  id: Id,
  name: z.string(),
  volumeMl: z.number(),
  hydrationFactor: z.number(),
  sort: z.number().int(),
  version: z.number().int(),
  createdAt: Timestamp,
  updatedAt: Timestamp,
});
export type WaterContainer = z.infer<typeof WaterContainer>;

export const WaterContainersResponse = z.object({ containers: z.array(WaterContainer) });
export type WaterContainersResponse = z.infer<typeof WaterContainersResponse>;

export const WaterContainerResponse = z.object({ container: WaterContainer });
export type WaterContainerResponse = z.infer<typeof WaterContainerResponse>;

/** `POST /water-containers` with the client's ID. */
export const CreateWaterContainerRequest = z
  .object({
    id: Id,
    name: Name,
    volumeMl: VolumeMl,
    hydrationFactor: HydrationFactor.default(1),
    sort: z.number().int().min(0).max(1000),
  })
  .strict();
export type CreateWaterContainerRequest = z.infer<typeof CreateWaterContainerRequest>;

/** `PATCH /water-containers/:id`, naming the version read. Entries already logged do not change. */
export const UpdateWaterContainerRequest = z
  .object({
    version: z.number().int().positive(),
    name: Name.optional(),
    volumeMl: VolumeMl.optional(),
    hydrationFactor: HydrationFactor.optional(),
    sort: z.number().int().min(0).max(1000).optional(),
  })
  .strict();
export type UpdateWaterContainerRequest = z.infer<typeof UpdateWaterContainerRequest>;
