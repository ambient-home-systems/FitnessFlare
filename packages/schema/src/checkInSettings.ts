import { z } from "zod";
import { FAST_TARGET_HOURS, MoodTag } from "./checkin";
import { Id } from "./id";
import { categoryIdOf, MEASUREMENT_KINDS } from "./measurements";
import { LIMITS } from "./primitives";

/*
 * What a member chooses about Check-in (feature spec §29; T2.18): which of
 * the eight things Today's card shows and in what order, which measurements
 * and vitals the sheets list, the usual fast target, the mood tags and the
 * timer's tone. They are part of the member's settings, stored with the rest
 * as JSON, and each has a default, so a settings row saved before T2.18
 * reads as a new member's choices (Weight alone).
 */

/** The eight things Check-in can show on Today, in their starting order (feature spec §20.1). */
export const CHECK_IN_THINGS = [
  "weight",
  "measurements",
  "vitals",
  "fasting",
  "mood",
  "mindfulness",
  "sleep",
  "photos",
] as const;
export const CheckInThing = z.enum(CHECK_IN_THINGS);
export type CheckInThing = z.infer<typeof CheckInThing>;

/** The built-in kinds the measurements sheet lists: every kind taken once a day (§22.1). */
export const SHEET_MEASUREMENT_KINDS = MEASUREMENT_KINDS.filter((k) => k.group !== "vital").map(
  (k) => k.key,
);

/** The vitals (§23), in the order a settings screen lists them. */
export const VITAL_KINDS = MEASUREMENT_KINDS.filter((k) => k.group === "vital").map((k) => k.key);

const SHEET_KEYS = new Set<string>(SHEET_MEASUREMENT_KINDS);
const VITAL_KEYS = new Set<string>(VITAL_KINDS);

/** A kind the measurements sheet may list: a built-in kind taken once a day, or `custom:<id>`. */
const SheetKind = z.string().refine((kind) => {
  if (SHEET_KEYS.has(kind)) return true;
  const id = categoryIdOf(kind);
  return id !== null && Id.safeParse(id).success;
}, "Not a measurement the sheet lists");

const VitalKind = z.string().refine((kind) => VITAL_KEYS.has(kind), "Not a vital");

const unique = (list: string[]) => new Set(list).size === list.length;

/** The ten tags a new member starts with (feature spec §25, Default): this project's own. */
export const STARTING_MOOD_TAGS = [
  "Work",
  "School",
  "Family",
  "Friends",
  "Exercise",
  "Outdoors",
  "Rest",
  "Travel",
  "Unwell",
  "Stress",
] as const;

/** A new member's usual fast target, in hours (feature spec §24.1, Default). */
export const USUAL_FAST_TARGET_HOURS = 16;

/** A new member's choices (feature spec §29.1, Decided): Weight alone, and nothing else on. */
export const DEFAULT_CHECK_IN_SETTINGS = {
  order: [...CHECK_IN_THINGS],
  on: ["weight"],
  measurements: [],
  vitals: [],
  fastTargetHours: USUAL_FAST_TARGET_HOURS,
  moodTags: [...STARTING_MOOD_TAGS],
  timerTone: true,
} satisfies {
  order: CheckInThing[];
  on: CheckInThing[];
  measurements: string[];
  vitals: string[];
  fastTargetHours: number | null;
  moodTags: string[];
  timerTone: boolean;
};

/**
 * Check-in's part of the settings. `order` holds all eight once each; `on`
 * is what the card shows. `measurements` and `vitals` are what their sheets
 * list, in the order of `MEASUREMENT_KINDS` and then the categories' own. A
 * deleted category's kind may stay in `measurements` and is passed over. The
 * fast target is null for "No target". Turning something off deletes
 * nothing (§29.1).
 */
export const CheckInSettings = z
  .object({
    order: z
      .array(CheckInThing)
      .length(CHECK_IN_THINGS.length)
      .refine(unique, "A thing is there twice"),
    on: z.array(CheckInThing).max(CHECK_IN_THINGS.length).refine(unique, "A thing is there twice"),
    measurements: z
      .array(SheetKind)
      .max(SHEET_MEASUREMENT_KINDS.length + LIMITS.measurementCategories)
      .refine(unique, "A kind is there twice"),
    vitals: z.array(VitalKind).max(VITAL_KINDS.length).refine(unique, "A vital is there twice"),
    fastTargetHours: z
      .number()
      .int()
      .min(FAST_TARGET_HOURS[0])
      .max(FAST_TARGET_HOURS[1])
      .nullable()
      .default(DEFAULT_CHECK_IN_SETTINGS.fastTargetHours),
    moodTags: z
      .array(MoodTag)
      .max(LIMITS.moodTagList)
      .refine(
        (tags) => new Set(tags.map((tag) => tag.toLowerCase())).size === tags.length,
        "A tag is there twice",
      )
      .default([...STARTING_MOOD_TAGS]),
    timerTone: z.boolean().default(true),
  })
  .strict();
export type CheckInSettings = z.infer<typeof CheckInSettings>;
