import { z } from "zod";
import { LocalDate } from "./dates";
import { Id } from "./id";
import { Timestamp } from "./primitives";

/*
 * A body weight on a day (T1.7). It sits apart from the profile so that the
 * measurements' answers can use it while the settings name Check-in's own
 * choices (T2.18), with no module importing one that imports it.
 */

/** A body weight on a day (feature spec §10.5): one per day; saving again replaces it. */
export const WeightEntry = z.object({
  id: Id,
  localDate: LocalDate,
  weightKg: z.number(),
  loggedAt: Timestamp,
  version: z.number().int(),
  createdAt: Timestamp,
  updatedAt: Timestamp,
});
export type WeightEntry = z.infer<typeof WeightEntry>;
