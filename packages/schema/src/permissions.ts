import { z } from "zod";
import { LocalDate } from "./dates";
import { Id } from "./id";

/**
 * What a family grant can let another member do in a profile (implementation
 * plan §4.2). Seven areas matched in behaviour with the reference product,
 * under this project's own names. Which tables each one opens is the policy
 * table's business (`apps/worker/src/data/core/policy.ts`), not this list's.
 *
 * - `diary`: write food, water and exercise entries, goals, weekly plans and
 *   favourites; read the food library, meals, meal types and settings.
 * - `checkin`: write weight, measurements, photos, mood, fasting, sleep, vitals.
 * - `medications`: write schedules and dose logs.
 * - `symptoms`: write symptom logs.
 * - `reports`: read every log the others cover, and write nothing.
 * - `foodLibrary`, `exerciseLibrary`: read foods and meals, or exercises and
 *   presets, the private ones included.
 * - `integrations`: use the owner's search providers, never see their keys.
 *
 * T0.8 added this module, because the policy table needed the names; T0.4
 * owns the rest of the shared package's foundations.
 */
export const Permission = z.enum([
  "diary",
  "checkin",
  "medications",
  "symptoms",
  "reports",
  "foodLibrary",
  "exerciseLibrary",
  "integrations",
]);
export type Permission = z.infer<typeof Permission>;

/** Every permission, in a fixed order. */
export const PERMISSIONS: readonly Permission[] = Permission.options;

/** A grant's permissions as stored: a JSON list, each name once. */
export const GrantPermissions = z
  .array(Permission)
  .refine((list) => new Set(list).size === list.length, "A permission is listed twice");
export type GrantPermissions = z.infer<typeof GrantPermissions>;

/**
 * One member letting another into their profile. It ends after `endsOn` (a
 * local date in the owner's time zone) if one is set, and when revoked. The
 * screens arrive in Phase 4; the table exists from T0.8.
 */
export const FamilyGrant = z.object({
  id: Id,
  ownerMemberId: Id,
  granteeMemberId: Id,
  permissions: GrantPermissions,
  endsOn: LocalDate.nullable(),
  revokedAt: z.iso.datetime().nullable(),
  version: z.number().int(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type FamilyGrant = z.infer<typeof FamilyGrant>;
