import {
  type CatalogLeftOut,
  type Equipment,
  type ExerciseCategory,
  type ExerciseLevel,
  FREE_EXERCISE_DB_URL,
  freeExerciseDbUrl,
  MUSCLES,
  type Muscle,
  recordsFor,
} from "@fitnessflare/schema";
import { z } from "zod";
import {
  fitsCatalog,
  getJson,
  type SourceContext,
  type SourceExercise,
  SourceUnavailable,
} from "./exercises";

// Free Exercise DB (T3.5, Phase 3 plan §4.4): one JSON file read at the
// commit the shared package names, so what an install imports is what was
// reviewed (`docs/licenses/exercise-sources.md`). Its data is public domain
// (The Unlicense); its pictures are not cleared, so none is imported
// (decision 1): an exercise from here has no pictures of its own.

/** One exercise as the file holds it, read loosely: a field it lacks is left out, not guessed. */
const Raw = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  level: z.string().nullish(),
  equipment: z.string().nullish(),
  category: z.string().nullish(),
  primaryMuscles: z.array(z.string()).nullish(),
  secondaryMuscles: z.array(z.string()).nullish(),
  instructions: z.array(z.string()).nullish(),
});

const EQUIPMENT: Record<string, Equipment> = {
  barbell: "barbell",
  dumbbell: "dumbbell",
  kettlebells: "kettlebell",
  machine: "machine",
  cable: "cable",
  bands: "bands",
  "e-z curl bar": "ez_bar",
  "medicine ball": "medicine_ball",
  "exercise ball": "exercise_ball",
  "foam roll": "foam_roller",
  "body only": "bodyweight",
  other: "other",
};

const CATEGORIES: Record<string, ExerciseCategory> = {
  strength: "strength",
  powerlifting: "powerlifting",
  "olympic weightlifting": "olympic",
  strongman: "strongman",
  plyometrics: "plyometrics",
  cardio: "cardio",
  stretching: "stretching",
};

const LEVELS: Record<string, ExerciseLevel> = {
  beginner: "beginner",
  intermediate: "intermediate",
  expert: "advanced",
};

/** Its muscles are the 17 this project's list was taken from, written with spaces. */
function muscles(words: readonly string[] | null | undefined): Muscle[] {
  const keys = (words ?? []).map((word) => word.trim().toLowerCase().replace(/\s+/g, "_"));
  return [
    ...new Set(keys.filter((key): key is Muscle => (MUSCLES as readonly string[]).includes(key))),
  ];
}

/** What reading the file gave: its exercises in this app's shape, and what was left out. */
export type FreeExerciseDbRead = {
  readonly exercises: readonly SourceExercise[];
  readonly leftOut: Partial<Record<CatalogLeftOut, number>>;
};

/** One entry mapped, or why it was left out. */
export function fromFreeExerciseDb(raw: unknown): SourceExercise | CatalogLeftOut | null {
  const parsed = Raw.safeParse(raw);
  if (!parsed.success) return null;
  const entry = parsed.data;
  const category = CATEGORIES[entry.category?.trim().toLowerCase() ?? ""] ?? "strength";
  const equipment = EQUIPMENT[entry.equipment?.trim().toLowerCase() ?? ""] ?? "other";
  const primary = muscles(entry.primaryMuscles);
  const instructions = (entry.instructions ?? []).map((step) => step.trim()).filter(Boolean);
  const secondary = muscles(entry.secondaryMuscles).filter((muscle) => !primary.includes(muscle));
  // Two entries at the reviewed commit have no steps (T3.3), and none of its
  // pictures are taken: with no steps, or no muscles to draw, it has nothing
  // to show (the owner's decision of 25 Dec 2026).
  if (instructions.length === 0) return "no_instructions";
  if (primary.length + secondary.length === 0) return "nothing_to_draw";
  if (!fitsCatalog(instructions)) return "too_long";
  return {
    source: "free_exercise_db",
    sourceId: entry.id,
    name: entry.name.trim(),
    category,
    equipment,
    level: LEVELS[entry.level?.trim().toLowerCase() ?? ""] ?? null,
    records: recordsFor(category, equipment),
    primaryMuscles: primary,
    secondaryMuscles: secondary,
    instructions,
    license: "unlicense",
    author: null,
    sourceUrl: freeExerciseDbUrl(entry.id),
    pictures: [],
  };
}

/**
 * Reads the whole file. An entry that is not an exercise at all is
 * skipped; a file that is not a list of them is `SourceUnavailable`.
 */
export async function readFreeExerciseDb(ctx: SourceContext): Promise<FreeExerciseDbRead> {
  const body = await getJson(ctx, FREE_EXERCISE_DB_URL);
  if (!Array.isArray(body)) throw new SourceUnavailable("not a list of exercises", false);
  const exercises: SourceExercise[] = [];
  const leftOut: Partial<Record<CatalogLeftOut, number>> = {};
  const seen = new Set<string>();
  for (const raw of body) {
    const mapped = fromFreeExerciseDb(raw);
    if (mapped === null) continue;
    if (typeof mapped === "string") {
      leftOut[mapped] = (leftOut[mapped] ?? 0) + 1;
      continue;
    }
    // An ID twice would be one row: the first stands.
    if (seen.has(mapped.sourceId)) continue;
    seen.add(mapped.sourceId);
    exercises.push(mapped);
  }
  return { exercises, leftOut };
}
