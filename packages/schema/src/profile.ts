import { z } from "zod";
import { CheckInSettings, DEFAULT_CHECK_IN_SETTINGS } from "./checkInSettings";
import { LocalDate } from "./dates";
import { Id } from "./id";
import { DEFAULT_SHOWN_NUTRIENTS, GoalDirection, NutrientKey } from "./nutrients";
import { LIMITS, Timestamp } from "./primitives";
import { defaultTrainingSettings, TrainingSettings } from "./training";
import { GlucoseUnit, TemperatureUnit } from "./units";
import { WeightEntry } from "./weight";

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
/** A tape measurement's unit (feature spec §18.3, T2.18). */
export const TapeUnit = z.enum(["in", "cm"]);
/** A distance's unit (feature spec §38.3, T3.4): a set's distance, and later a run's. */
export const DistanceUnit = z.enum(["mi", "km"]);
export type DistanceUnit = z.infer<typeof DistanceUnit>;

/**
 * What the tab bar's second place is (the owner's decision at T3.12, 22 Dec
 * 2026; feature spec §39): Training, or Foods for a member who would rather
 * keep it. The other one is a row under More.
 */
export const TabChoice = z.enum(["training", "foods"]);
export type TabChoice = z.infer<typeof TabChoice>;

/**
 * The member's settings (feature spec §13.2 and §13.4): units for display,
 * the week, the date style, which nutrients Today shows beyond energy and the
 * macros, and any nutrient's direction the member changed. Stored as JSON and
 * checked against this on every write and every read.
 *
 * T2.18 added the tape, temperature and glucose units (§18.3) and Check-in's
 * choices (§29). Each has a default, the US set and a new member's choices,
 * so a row saved before them reads as if they had been chosen so.
 *
 * T3.4 added the distance unit (§38.3, defaulted the same way) and
 * Training's settings (§54), which are absent until saved.
 *
 * T3.12 added the tab bar's second place (§39), Training for everyone until
 * the member chooses Foods, and whether they track food at all.
 */
export const Settings = z
  .object({
    units: z
      .object({
        weight: WeightUnit,
        height: HeightUnit,
        water: WaterUnit,
        energy: EnergyUnit,
        tape: TapeUnit.default("in"),
        temperature: TemperatureUnit.default("f"),
        glucose: GlucoseUnit.default("mgdl"),
        distance: DistanceUnit.default("mi"),
      })
      .strict(),
    weekStart: z.enum(["sunday", "monday"]),
    dateStyle: z.enum(["dayMonth", "monthDay"]),
    shown: z.array(NutrientKey).max(100),
    directions: z.record(NutrientKey, GoalDirection),
    checkIn: CheckInSettings.default(() => structuredClone(DEFAULT_CHECK_IN_SETTINGS)),
    /**
     * Training's settings (feature spec §54), absent until the member saves
     * one: `trainingSettingsOf()` then gives a new member's, which follow the
     * body weight unit.
     */
    training: TrainingSettings.optional(),
    /** The tab bar's second place (§39): Training unless the member chose Foods. */
    tab: TabChoice.default("training"),
    /**
     * Whether the member tracks food (the owner's decision of 22 Dec 2026,
     * feature spec §39). Off, Today and Log draw no food and the tab bar's
     * second place is Training; nothing logged is deleted.
     */
    food: z.boolean().default(true),
  })
  .strict();
export type Settings = z.infer<typeof Settings>;

/** A new member's settings (feature spec §13.2 and §18.3, Decided): the US set. */
export const DEFAULT_SETTINGS: Settings = {
  units: {
    weight: "lb",
    height: "ftin",
    water: "floz",
    energy: "kcal",
    tape: "in",
    temperature: "f",
    glucose: "mgdl",
    distance: "mi",
  },
  weekStart: "sunday",
  dateStyle: "dayMonth",
  shown: DEFAULT_SHOWN_NUTRIENTS.filter(
    (key) => !["energy", "protein", "carbs", "fat"].includes(key),
  ),
  directions: {},
  checkIn: structuredClone(DEFAULT_CHECK_IN_SETTINGS),
  tab: "training",
  food: true,
};

/** `GET /settings`: the member's settings, or the new member's before any are saved (`version` 0). */
export const SettingsResponse = z.object({ settings: Settings, version: z.number().int() });
export type SettingsResponse = z.infer<typeof SettingsResponse>;

/** `PUT /settings`: the whole settings, naming the version read (0 for none yet). */
export const PutSettingsRequest = z
  .object({ version: z.number().int().nonnegative(), settings: Settings })
  .strict();
export type PutSettingsRequest = z.infer<typeof PutSettingsRequest>;

// A day's weight is in weight.ts.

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

/** A member's training settings: those saved, or a new member's for their body weight unit (feature spec §54). */
export function trainingSettingsOf(
  settings: Pick<Settings, "units" | "training">,
): TrainingSettings {
  return settings.training ?? defaultTrainingSettings(settings.units.weight);
}
