import { z } from "zod";
import { LocalDate } from "./dates";
import { Id } from "./id";
import { DEFAULT_SHOWN_NUTRIENTS, GoalDirection, NutrientKey } from "./nutrients";
import { LIMITS, Timestamp } from "./primitives";

/*
 * The member's profile, settings and body weight (implementation plan §6.2,
 * feature spec §10.5, §12 and §13; built in T1.7). Amounts are in their
 * stored units: centimetres and kilograms, never rounded.
 */

/** Sex, as the energy formulas use it and for nothing else. Left out is allowed. */
export const Sex = z.enum(["female", "male"]);
export type Sex = z.infer<typeof Sex>;

const HeightCm = z.number().min(LIMITS.heightCm.min).max(LIMITS.heightCm.max);
const WeightKg = z.number().min(LIMITS.weightKg.min).max(LIMITS.weightKg.max);

/**
 * What the energy formulas need about the member. Each field may be empty.
 * A profile is dated: a change applies from the day it names, and earlier
 * days keep the profile they had (feature spec §13.1).
 */
export const Profile = z.object({
  id: Id,
  effectiveFrom: LocalDate,
  birthDate: LocalDate.nullable(),
  sex: Sex.nullable(),
  heightCm: z.number().nullable(),
  goalWeightKg: z.number().nullable(),
  version: z.number().int(),
  createdAt: Timestamp,
  updatedAt: Timestamp,
});
export type Profile = z.infer<typeof Profile>;

/** `GET /profile`: the profile in force today, or null before one is saved. */
export const ProfileResponse = z.object({ profile: Profile.nullable() });
export type ProfileResponse = z.infer<typeof ProfileResponse>;

/**
 * `PUT /profile`: the profile from `effectiveFrom` (the client's today). With
 * a version, it changes that day's profile; without, it makes one. The ID is
 * the client's, so sending it again makes one row.
 */
export const PutProfileRequest = z
  .object({
    id: Id,
    version: z.number().int().positive().optional(),
    effectiveFrom: LocalDate,
    birthDate: LocalDate.nullable(),
    sex: Sex.nullable(),
    heightCm: HeightCm.nullable(),
    goalWeightKg: WeightKg.nullable(),
  })
  .strict();
export type PutProfileRequest = z.infer<typeof PutProfileRequest>;

export const WeightUnit = z.enum(["lb", "kg", "st"]);
export const HeightUnit = z.enum(["ftin", "cm"]);
export const WaterUnit = z.enum(["floz", "ml", "l"]);
export const EnergyUnit = z.enum(["kcal", "kj"]);

/**
 * The member's settings (feature spec §13.2 and §13.4): units for display,
 * the week, the date style, which nutrients Today shows beyond energy and the
 * macros, and any nutrient's direction the member changed. Stored as JSON and
 * checked against this on every write and every read.
 */
export const Settings = z
  .object({
    units: z
      .object({ weight: WeightUnit, height: HeightUnit, water: WaterUnit, energy: EnergyUnit })
      .strict(),
    weekStart: z.enum(["sunday", "monday"]),
    dateStyle: z.enum(["dayMonth", "monthDay"]),
    shown: z.array(NutrientKey).max(100),
    directions: z.record(NutrientKey, GoalDirection),
  })
  .strict();
export type Settings = z.infer<typeof Settings>;

/** A new member's settings (feature spec §13.2, Decided): the US set. */
export const DEFAULT_SETTINGS: Settings = {
  units: { weight: "lb", height: "ftin", water: "floz", energy: "kcal" },
  weekStart: "sunday",
  dateStyle: "dayMonth",
  shown: DEFAULT_SHOWN_NUTRIENTS.filter(
    (key) => !["energy", "protein", "carbs", "fat"].includes(key),
  ),
  directions: {},
};

/** `GET /settings`: the member's settings, or the new member's before any are saved (`version` 0). */
export const SettingsResponse = z.object({ settings: Settings, version: z.number().int() });
export type SettingsResponse = z.infer<typeof SettingsResponse>;

/** `PUT /settings`: the whole settings, naming the version read (0 for none yet). */
export const PutSettingsRequest = z
  .object({ version: z.number().int().nonnegative(), settings: Settings })
  .strict();
export type PutSettingsRequest = z.infer<typeof PutSettingsRequest>;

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

/** `GET /weight-entries?from=&to=`: the weights between two days, newest first. */
export const WeightEntriesQuery = z.object({ from: LocalDate, to: LocalDate }).strict();
export const WeightEntriesResponse = z.object({ entries: z.array(WeightEntry) });
export type WeightEntriesResponse = z.infer<typeof WeightEntriesResponse>;

/** `POST /weight-entries`: a day's weight. A day that has one already has it replaced. */
export const CreateWeightEntryRequest = z
  .object({ id: Id, localDate: LocalDate, weightKg: WeightKg })
  .strict();
export type CreateWeightEntryRequest = z.infer<typeof CreateWeightEntryRequest>;

export const UpdateWeightEntryRequest = z
  .object({ version: z.number().int().positive(), weightKg: WeightKg })
  .strict();
export type UpdateWeightEntryRequest = z.infer<typeof UpdateWeightEntryRequest>;

export const WeightEntryResponse = z.object({ entry: WeightEntry });
export type WeightEntryResponse = z.infer<typeof WeightEntryResponse>;
