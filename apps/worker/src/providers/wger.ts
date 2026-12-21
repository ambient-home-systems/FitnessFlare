import {
  type CatalogLeftOut,
  type ContentLicense,
  type Equipment,
  type ExerciseCategory,
  type Muscle,
  recordsFor,
  WGER_API,
  WGER_MEDIA,
  wgerExerciseUrl,
} from "@fitnessflare/schema";
import { z } from "zod";
import {
  getJson,
  type SourceContext,
  type SourceExercise,
  type SourcePicture,
  SourceUnavailable,
  stepsFromHtml,
} from "./exercises";

// wger (T3.5, Phase 3 plan §4.4): its public API, read a page at a time,
// only when the owner or an admin runs the import (the owner's decision of
// 21 Dec 2026, though its robots.txt asks robots not to read /api/v2; see
// `docs/licenses/exercise-sources.md`). Each exercise, its English text and
// each picture carries its own license and author: the words shown are the
// English text's, so their license and author are the text's, and each
// picture keeps its own. Anything under a license outside the shared
// package's list is left out. Pictures marked as made by AI are kept, as
// the rest (the owner's decision of 21 Dec 2026).

/** Exercises asked for a page (T3.3: a page of 100 is about 1.1 MB). */
export const WGER_PAGE = 100;

/** wger's language ID for English. */
const ENGLISH = 2;

/**
 * wger's licenses by its own IDs (`/api/v2/license/`, read on 21 Dec 2026):
 * 1 CC-BY-SA 3, 2 CC-BY-SA 4, 3 CC0, 4 CC-BY 4, 5 ODbL. ODbL is not one
 * this app takes, so it has no entry.
 */
const LICENSES: Record<number, ContentLicense> = {
  1: "cc-by-sa-3.0",
  2: "cc-by-sa-4.0",
  3: "cc0",
  4: "cc-by-4.0",
};

/** Its muscles, by their Latin names, onto this project's 17. */
const MUSCLES: Record<string, Muscle> = {
  "anterior deltoid": "shoulders",
  "biceps brachii": "biceps",
  "biceps femoris": "hamstrings",
  brachialis: "biceps",
  gastrocnemius: "calves",
  "gluteus maximus": "glutes",
  "latissimus dorsi": "lats",
  "obliquus externus abdominis": "abdominals",
  "pectoralis major": "chest",
  "quadriceps femoris": "quadriceps",
  "rectus abdominis": "abdominals",
  "serratus anterior": "chest",
  soleus: "calves",
  trapezius: "traps",
  "triceps brachii": "triceps",
};

/** Its equipment, by name, in the order one is chosen when an exercise names several. */
const EQUIPMENT: [string, Equipment][] = [
  ["barbell", "barbell"],
  ["sz-bar", "ez_bar"],
  ["dumbbell", "dumbbell"],
  ["kettlebell", "kettlebell"],
  ["cable machine", "cable"],
  ["resistance band", "bands"],
  ["swiss ball", "exercise_ball"],
  ["none (bodyweight exercise)", "bodyweight"],
  ["pull-up bar", "bodyweight"],
  ["gym mat", "bodyweight"],
  ["bench", "other"],
  ["incline bench", "other"],
];

const Named = z.object({ id: z.number().int(), name: z.string() });

const Translation = z.object({
  language: z.number().int(),
  name: z.string(),
  description: z.string().nullish(),
  license: z.number().int().nullish(),
  license_author: z.string().nullish(),
});

const Image = z.object({
  id: z.number().int(),
  uuid: z.string().min(1),
  image: z.string(),
  is_main: z.boolean().nullish(),
  license: z.number().int().nullish(),
  license_author: z.string().nullish(),
});

const Exercise = z.object({
  id: z.number().int(),
  category: Named.nullish(),
  muscles: z.array(Named).nullish(),
  muscles_secondary: z.array(Named).nullish(),
  equipment: z.array(Named).nullish(),
  images: z.array(Image).nullish(),
  translations: z.array(Translation),
});

const Page = z.object({
  count: z.number().int().min(0),
  next: z.string().nullish(),
  results: z.array(z.unknown()),
});

const author = (name: string | null | undefined) => {
  const trimmed = name?.trim();
  return trimmed ? trimmed : null;
};

function muscles(list: readonly z.infer<typeof Named>[] | null | undefined): Muscle[] {
  const mapped = (list ?? []).map((muscle) => MUSCLES[muscle.name.trim().toLowerCase()]);
  return [...new Set(mapped.filter((muscle): muscle is Muscle => muscle !== undefined))];
}

function equipmentOf(list: readonly z.infer<typeof Named>[] | null | undefined): Equipment {
  const names = new Set((list ?? []).map((item) => item.name.trim().toLowerCase()));
  return EQUIPMENT.find(([name]) => names.has(name))?.[1] ?? "other";
}

/** An exercise of wger mapped, with the pictures it may show and what of it was left out. */
export type WgerExercise = {
  /** Null when its English text is under a license this app does not take, or it has none. */
  readonly exercise: SourceExercise | null;
  readonly leftOut: Partial<Record<CatalogLeftOut, number>>;
};

/** One entry of `exerciseinfo` mapped. Null when it is not an exercise at all. */
export function fromWger(raw: unknown): WgerExercise | null {
  const parsed = Exercise.safeParse(raw);
  if (!parsed.success) return null;
  const entry = parsed.data;
  const leftOut: Partial<Record<CatalogLeftOut, number>> = {};
  const count = (reason: CatalogLeftOut) => {
    leftOut[reason] = (leftOut[reason] ?? 0) + 1;
  };

  const english = entry.translations.find((text) => text.language === ENGLISH);
  const license = english?.license == null ? undefined : LICENSES[english.license];
  if (english === undefined || english.name.trim() === "") {
    count("no_instructions");
    return { exercise: null, leftOut };
  }
  if (license === undefined) {
    count("license");
    return { exercise: null, leftOut };
  }

  const pictures: SourcePicture[] = [];
  const images = [...(entry.images ?? [])].sort(
    (a, b) => Number(b.is_main === true) - Number(a.is_main === true) || a.id - b.id,
  );
  for (const image of images) {
    const imageLicense = image.license == null ? undefined : LICENSES[image.license];
    if (imageLicense === undefined) {
      count("license");
      continue;
    }
    // Fetched only from wger's own media: an address anywhere else is no picture of its.
    if (!image.image.startsWith(WGER_MEDIA)) {
      count("picture_missing");
      continue;
    }
    pictures.push({
      sourceId: image.uuid,
      sort: pictures.length,
      license: imageLicense,
      author: author(image.license_author),
      sourceUrl: image.image,
    });
  }

  const category: ExerciseCategory =
    entry.category?.name.trim().toLowerCase() === "cardio" ? "cardio" : "strength";
  const equipment = equipmentOf(entry.equipment);
  const primary = muscles(entry.muscles);
  return {
    exercise: {
      source: "wger",
      sourceId: String(entry.id),
      name: english.name.trim(),
      category,
      equipment,
      level: null,
      records: recordsFor(category, equipment),
      primaryMuscles: primary,
      secondaryMuscles: muscles(entry.muscles_secondary).filter((m) => !primary.includes(m)),
      instructions: stepsFromHtml(english.description ?? ""),
      license,
      author: author(english.license_author),
      sourceUrl: wgerExerciseUrl(String(entry.id)),
      pictures,
    },
    leftOut,
  };
}

/** One page of wger's exercises. */
export type WgerPage = {
  readonly exercises: readonly WgerExercise[];
  /** How many exercises wger has in all. */
  readonly total: number;
  /** The offset of the next page, or null after the last. */
  readonly next: number | null;
};

/** The address of the page at `offset`. */
export function wgerPageUrl(offset: number): string {
  return `${WGER_API}exerciseinfo/?limit=${WGER_PAGE}&offset=${offset}`;
}

/** Reads the page of wger's exercises that starts at `offset`. */
export async function readWgerPage(ctx: SourceContext, offset: number): Promise<WgerPage> {
  const body = Page.safeParse(await getJson(ctx, wgerPageUrl(offset)));
  if (!body.success) throw new SourceUnavailable("not a page of exercises", false);
  const exercises = body.data.results
    .map(fromWger)
    .filter((entry): entry is WgerExercise => entry !== null);
  return { exercises, total: body.data.count, next: nextOffset(body.data.next, offset) };
}

/**
 * The offset of the page wger says comes next, or null after the last. Only
 * its offset is taken from the address it gives, so the import never reads
 * anywhere but `WGER_API`; an offset that does not move on ends the reading.
 */
function nextOffset(next: string | null | undefined, offset: number): number | null {
  if (!next) return null;
  let value: string | null;
  try {
    value = new URL(next).searchParams.get("offset");
  } catch {
    return null;
  }
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > offset ? parsed : null;
}
