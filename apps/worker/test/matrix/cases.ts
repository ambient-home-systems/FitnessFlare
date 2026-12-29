import { env } from "cloudflare:workers";
import {
  addDays,
  DEFAULT_CALCULATION_SETTINGS,
  DEFAULT_SETTINGS,
  NEW_MEMBER_GOAL,
  newId,
  WEEKDAYS,
  type WeekDays,
} from "@fitnessflare/schema";
import { eq } from "drizzle-orm";
import { expect } from "vitest";
import {
  archiveExercise,
  cancelJob,
  createAsset,
  createCategory,
  createCustomNutrient,
  createDiaryEntry,
  createExercise,
  createFast,
  createFitnessTest,
  createFood,
  createJob,
  createMeal,
  createMealType,
  createMeasurement,
  createMindfulSession,
  createMoodEntry,
  createProgressPhoto,
  createRoutine,
  createShoe,
  createSleepSession,
  createTrainingPlan,
  createTypedActivity,
  createWaterContainer,
  createWaterEntry,
  deleteActivity,
  deleteAsset,
  deleteCalculation,
  deleteCategory,
  deleteCustomNutrient,
  deleteDiaryEntry,
  deleteExerciseSettings,
  deleteFast,
  deleteFitnessTest,
  deleteFood,
  deleteGoalSet,
  deleteJob,
  deleteMeal,
  deleteMealType,
  deleteMeasurement,
  deleteMindfulSession,
  deleteMoodEntry,
  deletePlan,
  deleteProfile,
  deleteProgressPhoto,
  deletePushSubscription,
  deleteRoutine,
  deleteSettingsRow,
  deleteShoe,
  deleteSleepSession,
  deleteTimerAlert,
  deleteTrainingPlan,
  deleteWaterContainer,
  deleteWaterEntry,
  deleteWeightEntry,
  exerciseSettingsRows,
  getActivity,
  getAsset,
  getCalculation,
  getCategory,
  getCustomNutrient,
  getDiaryEntry,
  getEnrolment,
  getExercise,
  getExerciseSettingsRow,
  getFast,
  getFavourite,
  getFitnessTest,
  getFood,
  getGoalSet,
  getJob,
  getMeal,
  getMealFavourite,
  getMealType,
  getMeasurement,
  getMindfulSession,
  getMoodEntry,
  getPlan,
  getPresetRow,
  getProfile,
  getProgressPhoto,
  getRoutine,
  getSettingsRow,
  getShoe,
  getSleepSession,
  getTrainingPlan,
  getWaterContainer,
  getWaterEntry,
  getWeightEntry,
  getWorkoutExerciseRow,
  getWorkoutRow,
  getWorkoutSetRow,
  insertSettings,
  listActivities,
  listAssets,
  listCalculations,
  listCategories,
  listCustomNutrients,
  listDiaryEntries,
  listEnrolments,
  listExercises,
  listFasts,
  listFavourites,
  listFitnessTests,
  listFoods,
  listGoalSets,
  listJobs,
  listMealFavourites,
  listMeals,
  listMealTypes,
  listMeasurements,
  listMindfulSessions,
  listMoodEntries,
  listPlans,
  listPresetRows,
  listProfiles,
  listProgressPhotos,
  listPushSubscriptions,
  listRoutines,
  listSettingsRows,
  listShoes,
  listSleepSessions,
  listTimerAlerts,
  listTrainingPlans,
  listWaterContainers,
  listWaterEntries,
  listWeightEntries,
  listWorkoutExerciseRows,
  listWorkoutRows,
  listWorkoutSetRows,
  putCalculation,
  putExerciseSettings,
  putGoal,
  putPlan,
  putPreset,
  putProfile,
  putPushSubscription,
  putTimerAlert,
  putWorkout,
  removeEnrolment,
  removeExercise,
  removeFavourite,
  removeMealFavourite,
  removePresetRow,
  removeWorkout,
  removeWorkoutExercise,
  removeWorkoutSet,
  type Scope,
  saveWeightEntry,
  starFood,
  starMeal,
  startProgram,
  storeAssetContent,
  updateActivity,
  updateCategory,
  updateCustomNutrient,
  updateDiaryEntry,
  updateEnrolment,
  updateExercise,
  updateFast,
  updateFitnessTest,
  updateFood,
  updateMeal,
  updateMealType,
  updateMeasurement,
  updateMindfulSession,
  updateMoodEntry,
  updatePresetRow,
  updateRoutine,
  updateSettingsRow,
  updateShoe,
  updateSleepSession,
  updateTrainingPlan,
  updateWaterContainer,
  updateWaterEntry,
  updateWeightEntry,
} from "../../src/data";
import type { PolicyTable } from "../../src/data/core/policy";
import { catalogExerciseImages, catalogExercises } from "../../src/data/core/schema";
import { insertFileActivity } from "../activities/fixtures";
import { SMALL_JPEG } from "../photos/images";
import { FIXTURE_DATE } from "./cast";

// One case per table in the policy (implementation plan §4.7). A profile
// table's case says how to seed one row for the owner and how to call its
// repository's list, get, create, update and delete; the harness in
// tables.test.ts runs every actor through every operation and works out from
// the policy what should happen. A system table's case is `SYSTEM`: the
// harness checks that no profile scope can reach it at all.
//
// The type below makes a case compulsory: a table added to the policy with
// no case here does not compile, and a table added to the database with no
// policy entry fails tables.test.ts.

/** How the matrix drives one profile table. Each write must succeed when it is allowed. */
export type TableCase = {
  /** Inserts one row for the profile straight into the database, at version 1, and answers its ID. */
  seed(profileId: string, createdBy: string): Promise<string>;
  list(scope: Scope): Promise<readonly { id: string }[]>;
  get(scope: Scope, id: string): Promise<{ id: string } | null>;
  /** Creates a row with this ID. */
  create(scope: Scope, id: string): Promise<void>;
  /** Changes a row last seen at version 1. Left out for a table whose rows are made and removed only. */
  update?(scope: Scope, id: string): Promise<void>;
  /**
   * A synced table (Phase 3 plan §7.3, T3.7), changed only by
   * `upsertNewer()`: sends the row again with `rev` 2, which replaces the
   * one seeded at `rev` 1.
   */
  replace?(scope: Scope, id: string): Promise<void>;
  /**
   * A household library table (§4.2): inserts a row the household may read,
   * and reads one through the scope's library, as another member would.
   * `seed` makes a private row.
   */
  household?: {
    seedShared(profileId: string): Promise<string>;
    read(scope: Scope, id: string): Promise<{ id: string } | null>;
  };
  remove(scope: Scope, id: string): Promise<void>;
};

export const SYSTEM = "system" as const;

/** A full-text index (§6.3): no helper reads it as a table; it is read through `search()`. */
export const INDEX = "index" as const;

/**
 * A catalog table (T3.5, Phase 3 plan §4.1): nobody's rows, read by every
 * member through their own scope's `catalog()`, written by no scope. The
 * case seeds a row straight into the database, as the import would, and
 * reads it back through a scope.
 */
export type CatalogCase = {
  readonly catalog: true;
  seed(): Promise<string>;
  get(scope: Scope, id: string): Promise<{ id: string } | null>;
};

/** A catalog exercise, as the import would leave it: invented, from no source. */
export async function insertCatalogExercise(name = "Matrix press"): Promise<string> {
  const id = newId();
  await env.DB.prepare(
    `INSERT INTO catalog_exercises (id, source, source_id, name, category, equipment, level, records,
       primary_muscles, secondary_muscles, instructions, license, author, source_url, retired, seen_at,
       version, created_at, updated_at)
     VALUES (?, 'free_exercise_db', ?, ?, 'strength', 'barbell', 'beginner', 'weight_reps',
       '["chest"]', '[]', '["Press it."]', 'unlicense', NULL, NULL, 0, ?, 1, ?, ?)`,
  )
    .bind(id, `matrix-${id}`, name, now(), now(), now())
    .run();
  return id;
}

/** The smallest PNG there is, as a catalog picture's bytes. */
export const TINY_PNG = Uint8Array.from(
  atob(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  ),
  (char) => char.charCodeAt(0),
);

/** A stored catalog picture of a new catalog exercise, with its object. */
export async function insertCatalogImage(): Promise<string> {
  const exerciseId = await insertCatalogExercise();
  const id = newId();
  const digest = await crypto.subtle.digest("SHA-256", TINY_PNG);
  const sha256 = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join(
    "",
  );
  await env.DB.prepare(
    `INSERT INTO catalog_exercise_images (id, exercise_id, source, source_id, sort, content_type, bytes,
       sha256, width, height, license, author, source_url, seen_at, created_at, updated_at)
     VALUES (?, ?, 'wger', ?, 0, 'image/png', ?, ?, NULL, NULL, 'cc-by-sa-4.0', NULL,
       'https://wger.de/media/exercise-images/matrix.png', ?, ?, ?)`,
  )
    .bind(id, exerciseId, `matrix-${id}`, TINY_PNG.byteLength, sha256, now(), now(), now())
    .run();
  await env.BLOBS.put(`catalog_exercise_images/${id}`, TINY_PNG);
  return id;
}

const now = () => new Date().toISOString();

/** Inserts a food straight into the database: private unless said otherwise. */
async function insertFood(ownerId: string, visibility: "private" | "household" = "private") {
  const id = newId();
  await env.DB.prepare(
    `INSERT INTO foods (id, owner_member_id, name, brand, barcode, source, source_id, visibility, basis_amount, basis_unit, basis_label, energy_kcal, protein_g, carbs_g, fat_g, nutrients, portions, notes, version, created_at, updated_at)
     VALUES (?, ?, 'Matrix oats', NULL, NULL, 'custom', NULL, ?, 100, 'g', NULL, 380, 13, 60, 7, '{}', '[]', NULL, 1, ?, ?)`,
  )
    .bind(id, ownerId, visibility, now(), now())
    .run();
  return id;
}

/** Inserts a meal of no items straight into the database: private unless said otherwise. */
async function insertMeal(ownerId: string, visibility: "private" | "household" = "private") {
  const id = newId();
  await env.DB.prepare(
    `INSERT INTO meals (id, owner_member_id, name, notes, visibility, items, version, created_at, updated_at)
     VALUES (?, ?, 'Matrix lunch', NULL, ?, '[]', 1, ?, ?)`,
  )
    .bind(id, ownerId, visibility, now(), now())
    .run();
  return id;
}

/** Inserts a custom meal type straight into the database. */
async function insertMealType(ownerId: string) {
  const id = newId();
  await env.DB.prepare(
    `INSERT INTO meal_types (id, member_id, name, system_key, default_time, sort, hidden, version, created_at, updated_at)
     VALUES (?, ?, 'Matrix meal', NULL, NULL, 9, 0, 1, ?, ?)`,
  )
    .bind(id, ownerId, now(), now())
    .run();
  return id;
}

/** A workout's row, as the phone sends it (T3.7). */
const workoutRow = (id: string, rev = 1) => ({
  id,
  rev,
  deletedAt: null,
  localDate: FIXTURE_DATE,
  startedAt: `${FIXTURE_DATE}T17:00:00.000Z`,
  endedAt: `${FIXTURE_DATE}T18:00:00.000Z`,
  name: "Matrix workout",
  kind: "strength" as const,
  routineId: null,
  result: null,
  note: null,
});

const workoutExerciseRow = (id: string, rev = 1) => ({
  id,
  rev,
  deletedAt: null,
  sort: 0,
  exerciseRef: `catalog:${MATRIX_CATALOG_ID}`,
  name: "Matrix squat",
  records: "weight_reps" as const,
  superset: null,
  note: null,
});

const workoutSetRow = (id: string, workoutExerciseId: string, rev = 1) => ({
  id,
  rev,
  deletedAt: null,
  workoutExerciseId,
  sort: 0,
  kind: "work" as const,
  weightKg: 100,
  reps: 5,
  durationS: null,
  distanceM: null,
  effort: null,
  doneAt: `${FIXTURE_DATE}T17:10:00.000Z`,
});

/** A catalog reference the matrix's workouts name: the catalog is nobody's, and is not checked. */
const MATRIX_CATALOG_ID = "019b0000-0000-7000-8000-000000000001";

/** Inserts a workout straight into the database at `rev` 1, as a phone's first write would leave it. */
async function insertWorkout(profileId: string): Promise<string> {
  const id = newId();
  await env.DB.prepare(
    `INSERT INTO workouts (id, member_id, local_date, started_at, ended_at, name, kind, routine_id, result,
       note, sets_done, volume_kg, duration_s, rev, deleted_at, import_job_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, NULL, 'Matrix workout', 'strength', NULL, NULL, NULL, 0, 0, NULL, 1, NULL, NULL, ?, ?)`,
  )
    .bind(id, profileId, FIXTURE_DATE, `${FIXTURE_DATE}T17:00:00.000Z`, now(), now())
    .run();
  return id;
}

/** Inserts an exercise into a new workout, at `rev` 1. */
async function insertWorkoutExercise(profileId: string): Promise<string> {
  const workoutId = await insertWorkout(profileId);
  const id = newId();
  await env.DB.prepare(
    `INSERT INTO workout_exercises (id, member_id, workout_id, sort, exercise_ref, name, records, superset,
       note, rev, deleted_at, created_at, updated_at)
     VALUES (?, ?, ?, 0, ?, 'Matrix squat', 'weight_reps', NULL, NULL, 1, NULL, ?, ?)`,
  )
    .bind(id, profileId, workoutId, `catalog:${MATRIX_CATALOG_ID}`, now(), now())
    .run();
  return id;
}

/** Inserts a done set into a new workout's exercise, at `rev` 1. */
async function insertWorkoutSet(profileId: string): Promise<string> {
  const exerciseId = await insertWorkoutExercise(profileId);
  const { workoutId } = (await parentOf("workout_exercises", exerciseId)) as { workoutId: string };
  const id = newId();
  await env.DB.prepare(
    `INSERT INTO workout_sets (id, member_id, workout_id, workout_exercise_id, exercise_ref, local_date, sort,
       kind, weight_kg, reps, duration_s, distance_m, effort, done_at, rev, deleted_at, import_job_id,
       created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, 'work', 100, 5, NULL, NULL, NULL, ?, 1, NULL, NULL, ?, ?)`,
  )
    .bind(
      id,
      profileId,
      workoutId,
      exerciseId,
      `catalog:${MATRIX_CATALOG_ID}`,
      FIXTURE_DATE,
      `${FIXTURE_DATE}T17:10:00.000Z`,
      now(),
      now(),
    )
    .run();
  return id;
}

/** A seeded row's workout, and a set's exercise, as stored. */
async function parentOf(
  table: "workout_exercises" | "workout_sets",
  id: string,
): Promise<{ workoutId: string; workoutExerciseId?: string } | null> {
  const row = await env.DB.prepare(
    table === "workout_sets"
      ? "SELECT workout_id AS workoutId, workout_exercise_id AS workoutExerciseId FROM workout_sets WHERE id = ?"
      : "SELECT workout_id AS workoutId FROM workout_exercises WHERE id = ?",
  )
    .bind(id)
    .first<{ workoutId: string; workoutExerciseId?: string }>();
  return row ?? null;
}

/** Sends a workout's one write and expects it taken. */
async function sendWorkout(scope: Scope, body: Parameters<typeof putWorkout>[1]): Promise<void> {
  expect(await putWorkout(scope, body, new Date())).toHaveProperty("workout");
}

/** Each weight seeded on a day of its own: a member has one weight a day. */
let weightDay = 0;
let sleepDay = 0;
let photoDay = 0;
let photoSeedDay = 0;

const FOOD_BODY = {
  name: "Matrix rice",
  brand: null,
  barcode: null,
  basis: { amount: 100, unit: "g" as const },
  nutrients: { energy: 130, protein: 2.7, carbs: 28, fat: 0.3 },
  portions: [],
  note: null,
  visibility: "household" as const,
};

/** The content of every asset the matrix makes: small, since R2 is not what it tests. */
const ASSET_CONTENT = new TextEncoder().encode("a matrix track");

async function sha256Of(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Inserts a member's own exercise straight into the database: private unless said otherwise (T3.6). */
async function insertExercise(ownerId: string, visibility: "private" | "household" = "private") {
  const id = newId();
  await env.DB.prepare(
    `INSERT INTO exercises (id, member_id, visibility, name, category, equipment, records, primary_muscles, secondary_muscles, instructions, archived, version, created_at, updated_at)
     VALUES (?, ?, ?, 'Matrix press', 'strength', 'dumbbell', 'weight_reps', '["chest"]', '[]', '', 0, 1, ?, ?)`,
  )
    .bind(id, ownerId, visibility, now(), now())
    .run();
  return id;
}

/** The exercise reference of a settings row, read straight from the database. */
async function settingsRef(id: string): Promise<string> {
  const row = await env.DB.prepare("SELECT exercise_ref FROM exercise_settings WHERE id = ?")
    .bind(id)
    .first<{ exercise_ref: string }>();
  // A row that is not there: a reference nobody has settings for.
  return row?.exercise_ref ?? `catalog:${newId()}`;
}

const EXERCISE_BODY = {
  name: "Matrix row",
  visibility: "household" as const,
  category: "strength" as const,
  equipment: "barbell" as const,
  records: "weight_reps" as const,
  primaryMuscles: ["lats" as const],
  secondaryMuscles: [],
  instructions: "",
};

const SETTINGS_BODY = { starred: true, restSeconds: 90, stepKg: null, records: null, note: null };

const EMPTY_WEEK = Object.fromEntries(WEEKDAYS.map((day) => [day, null])) as Record<
  (typeof WEEKDAYS)[number],
  null
>;

const SHOE_BODY = {
  name: "Matrix pair",
  startedOn: FIXTURE_DATE,
  retiredOn: null,
  startDistanceM: 0,
  targetDistanceM: null,
  usual: null,
};

/** A phone's subscription (T3.32): Apple's push service, invented keys of the right size. */
const PUSH_BODY = {
  endpoint: "https://web.push.apple.com/matrix",
  keys: { p256dh: `B${"A".repeat(86)}`, auth: "A".repeat(22) },
  device: "iPhone",
};

/** An alert a minute from now (T3.32). */
const alertBody = () => ({
  dueAt: new Date(Date.now() + 60_000).toISOString(),
  kind: "rest" as const,
});

export const CASES = {
  user: SYSTEM,
  session: SYSTEM,
  account: SYSTEM,
  verification: SYSTEM,
  passkey: SYSTEM,
  two_factor: SYSTEM,
  rate_limit: SYSTEM,
  members: SYSTEM,
  invitations: SYSTEM,
  password_resets: SYSTEM,
  idempotency_keys: SYSTEM,
  install_settings: SYSTEM,

  // Updating an asset is storing its content: the one change its row takes.
  assets: {
    async seed(profileId) {
      const id = newId();
      const now = new Date().toISOString();
      await env.DB.prepare(
        `INSERT INTO assets (id, member_id, kind, content_type, bytes, sha256, status, version, created_at, updated_at)
         VALUES (?, ?, 'track', NULL, ?, ?, 'pending', 1, ?, ?)`,
      )
        .bind(id, profileId, ASSET_CONTENT.length, await sha256Of(ASSET_CONTENT), now, now)
        .run();
      return id;
    },
    list: (scope) => listAssets(scope),
    get: (scope, id) => getAsset(scope, id),
    async create(scope, id) {
      const result = await createAsset(scope, {
        id,
        kind: "track",
        bytes: ASSET_CONTENT.length,
        sha256: await sha256Of(ASSET_CONTENT),
      });
      expect(result).toHaveProperty("created");
    },
    async update(scope, id) {
      const body = new Response(ASSET_CONTENT).body;
      const asset = await storeAssetContent(scope, id, body, ASSET_CONTENT.length);
      expect(asset?.status).toBe("stored");
    },
    async remove(scope, id) {
      const removeObject = await deleteAsset(scope, id);
      await removeObject();
    },
  },

  water_entries: {
    async seed(profileId, createdBy) {
      const id = newId();
      const now = new Date().toISOString();
      await env.DB.prepare(
        `INSERT INTO water_entries (id, member_id, local_date, amount_ml, container_id, logged_at, created_by_member_id, version, created_at, updated_at)
         VALUES (?, ?, ?, 250, NULL, ?, ?, 1, ?, ?)`,
      )
        .bind(id, profileId, FIXTURE_DATE, now, createdBy, now, now)
        .run();
      return id;
    },
    list: (scope) => listWaterEntries(scope, FIXTURE_DATE),
    get: (scope, id) => getWaterEntry(scope, id),
    async create(scope, id) {
      const result = await createWaterEntry(scope, { id, localDate: FIXTURE_DATE, amountMl: 330 });
      expect(result).toHaveProperty("created");
    },
    async update(scope, id) {
      const result = await updateWaterEntry(scope, id, 1, { amountMl: 500 });
      expect(result).toHaveProperty("updated");
    },
    remove: (scope, id) => deleteWaterEntry(scope, id),
  },

  water_containers: {
    async seed(profileId) {
      const id = newId();
      await env.DB.prepare(
        `INSERT INTO water_containers (id, member_id, name, volume_ml, hydration_factor, sort, version, created_at, updated_at)
         VALUES (?, ?, 'Bottle', 500, 1, 0, 1, ?, ?)`,
      )
        .bind(id, profileId, now(), now())
        .run();
      return id;
    },
    list: (scope) => listWaterContainers(scope),
    get: (scope, id) => getWaterContainer(scope, id),
    async create(scope, id) {
      const result = await createWaterContainer(scope, {
        id,
        name: "Mug",
        volumeMl: 300,
        hydrationFactor: 1,
        sort: 1,
      });
      expect(result).toHaveProperty("created");
    },
    async update(scope, id) {
      const result = await updateWaterContainer(scope, id, { version: 1, volumeMl: 750 });
      expect(result).toHaveProperty("updated");
    },
    remove: (scope, id) => deleteWaterContainer(scope, id),
  },

  custom_nutrients: {
    async seed(profileId) {
      const id = newId();
      await env.DB.prepare(
        `INSERT INTO custom_nutrients (id, member_id, name, unit, sort, version, created_at, updated_at)
         VALUES (?, ?, 'Choline', 'mg', 0, 1, ?, ?)`,
      )
        .bind(id, profileId, now(), now())
        .run();
      return id;
    },
    list: (scope) => listCustomNutrients(scope),
    get: (scope, id) => getCustomNutrient(scope, id),
    async create(scope, id) {
      const result = await createCustomNutrient(scope, {
        id,
        name: "Taurine",
        unit: "mg",
        sort: 1,
      });
      expect(result).toHaveProperty("created");
    },
    async update(scope, id) {
      expect(
        await updateCustomNutrient(scope, id, { version: 1, name: "Inositol" }),
      ).toHaveProperty("updated");
    },
    remove: (scope, id) => deleteCustomNutrient(scope, id),
  },

  goal_sets: {
    async seed(profileId) {
      const id = newId();
      await env.DB.prepare(
        `INSERT INTO goal_sets (id, member_id, effective_from, for_date, energy_kcal, macro_mode, protein, carbs, fat, nutrients, water_ml, preset_id, version, created_at, updated_at)
         VALUES (?, ?, ?, NULL, 2000, 'grams', 120, 220, 70, '[]', 2000, NULL, 1, ?, ?)`,
      )
        .bind(id, profileId, FIXTURE_DATE, now(), now())
        .run();
      return id;
    },
    list: (scope) => listGoalSets(scope),
    get: (scope, id) => getGoalSet(scope, id),
    async create(scope, id) {
      const result = await putGoal(scope, {
        id,
        effectiveFrom: FIXTURE_DATE,
        presetId: null,
        values: NEW_MEMBER_GOAL,
      });
      expect(result).toHaveProperty("created");
    },
    async update(scope, id) {
      const result = await putGoal(scope, {
        id,
        version: 1,
        effectiveFrom: FIXTURE_DATE,
        presetId: null,
        values: { ...NEW_MEMBER_GOAL, waterMl: 2500 },
      });
      expect(result).toHaveProperty("updated");
    },
    remove: (scope, id) => deleteGoalSet(scope, id),
  },

  goal_presets: {
    async seed(profileId) {
      const id = newId();
      await env.DB.prepare(
        `INSERT INTO goal_presets (id, member_id, preset_id, effective_from, name, energy_kcal, macro_mode, protein, carbs, fat, nutrients, water_ml, deleted, version, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'Rest day', NULL, 'percent', 20, 50, 30, '[]', NULL, 0, 1, ?, ?)`,
      )
        .bind(id, profileId, newId(), FIXTURE_DATE, now(), now())
        .run();
      return id;
    },
    // The case's ID is a version's row; a preset's own `id` is shared by its versions.
    list: async (scope) =>
      (await listPresetRows(scope)).map((row) => ({ ...row, id: row.versionId })),
    get: async (scope, id) => {
      const row = await getPresetRow(scope, id);
      return row ? { ...row, id: row.versionId } : null;
    },
    async create(scope, id) {
      const result = await putPreset(scope, newId(), {
        versionId: id,
        effectiveFrom: FIXTURE_DATE,
        name: "Training day",
        values: NEW_MEMBER_GOAL,
      });
      expect(result).toHaveProperty("created");
    },
    async update(scope, id) {
      expect(await updatePresetRow(scope, id, 1, "Long run")).not.toBeNull();
    },
    remove: (scope, id) => removePresetRow(scope, id),
  },

  weekly_goal_plans: {
    async seed(profileId) {
      const id = newId();
      const days = JSON.stringify(Object.fromEntries(WEEKDAYS.map((day) => [day, null])));
      await env.DB.prepare(
        `INSERT INTO weekly_goal_plans (id, member_id, effective_from, start_date, days, active, version, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 1, 1, ?, ?)`,
      )
        .bind(id, profileId, FIXTURE_DATE, FIXTURE_DATE, days, now(), now())
        .run();
      return id;
    },
    list: (scope) => listPlans(scope),
    get: (scope, id) => getPlan(scope, id),
    async create(scope, id) {
      const result = await putPlan(scope, {
        id,
        effectiveFrom: FIXTURE_DATE,
        startDate: FIXTURE_DATE,
        days: Object.fromEntries(WEEKDAYS.map((day) => [day, null])) as WeekDays,
        active: true,
      });
      expect(result).toHaveProperty("created");
    },
    async update(scope, id) {
      const result = await putPlan(scope, {
        id,
        version: 1,
        effectiveFrom: FIXTURE_DATE,
        startDate: FIXTURE_DATE,
        days: Object.fromEntries(WEEKDAYS.map((day) => [day, null])) as WeekDays,
        active: false,
      });
      expect(result).toHaveProperty("updated");
    },
    remove: (scope, id) => deletePlan(scope, id),
  },

  calculation_settings: {
    async seed(profileId) {
      const id = newId();
      await env.DB.prepare(
        `INSERT INTO calculation_settings (id, member_id, effective_from, settings, version, created_at, updated_at)
         VALUES (?, ?, ?, ?, 1, ?, ?)`,
      )
        .bind(
          id,
          profileId,
          FIXTURE_DATE,
          JSON.stringify(DEFAULT_CALCULATION_SETTINGS),
          now(),
          now(),
        )
        .run();
      return id;
    },
    list: (scope) => listCalculations(scope),
    get: (scope, id) => getCalculation(scope, id),
    async create(scope, id) {
      const result = await putCalculation(scope, {
        id,
        effectiveFrom: FIXTURE_DATE,
        settings: DEFAULT_CALCULATION_SETTINGS,
      });
      expect(result).toHaveProperty("created");
    },
    async update(scope, id) {
      const result = await putCalculation(scope, {
        id,
        version: 1,
        effectiveFrom: FIXTURE_DATE,
        settings: { ...DEFAULT_CALCULATION_SETTINGS, activity: "active" },
      });
      expect(result).toHaveProperty("updated");
    },
    remove: (scope, id) => deleteCalculation(scope, id),
  },

  profiles: {
    async seed(profileId) {
      const id = newId();
      await env.DB.prepare(
        `INSERT INTO profiles (id, member_id, effective_from, birth_date, sex, height_cm, goal_weight_kg, version, created_at, updated_at)
         VALUES (?, ?, ?, '1985-03-14', 'female', 170, NULL, 1, ?, ?)`,
      )
        .bind(id, profileId, FIXTURE_DATE, now(), now())
        .run();
      return id;
    },
    list: (scope) => listProfiles(scope),
    get: (scope, id) => getProfile(scope, id),
    async create(scope, id) {
      const result = await putProfile(scope, {
        id,
        effectiveFrom: FIXTURE_DATE,
        birthDate: null,
        sex: null,
        heightCm: 180,
        goalWeightKg: null,
      });
      expect(result).toHaveProperty("created");
    },
    async update(scope, id) {
      const result = await putProfile(scope, {
        id,
        version: 1,
        effectiveFrom: FIXTURE_DATE,
        birthDate: null,
        sex: null,
        heightCm: 181,
        goalWeightKg: 70,
      });
      expect(result).toHaveProperty("updated");
    },
    remove: (scope, id) => deleteProfile(scope, id),
  },

  member_settings: {
    async seed(profileId) {
      const id = newId();
      await env.DB.prepare(
        `INSERT INTO member_settings (id, member_id, settings, version, created_at, updated_at) VALUES (?, ?, ?, 1, ?, ?)`,
      )
        .bind(id, profileId, JSON.stringify(DEFAULT_SETTINGS), now(), now())
        .run();
      return id;
    },
    list: (scope) => listSettingsRows(scope),
    get: (scope, id) => getSettingsRow(scope, id),
    async create(scope, id) {
      expect(await insertSettings(scope, id, DEFAULT_SETTINGS)).not.toBeNull();
    },
    async update(scope, id) {
      const metric = {
        ...DEFAULT_SETTINGS,
        units: { ...DEFAULT_SETTINGS.units, energy: "kj" as const },
      };
      expect(await updateSettingsRow(scope, id, 1, metric)).not.toBeNull();
    },
    remove: (scope, id) => deleteSettingsRow(scope, id),
  },

  weight_entries: {
    async seed(profileId) {
      const id = newId();
      weightDay += 1;
      await env.DB.prepare(
        `INSERT INTO weight_entries (id, member_id, local_date, weight_kg, logged_at, version, created_at, updated_at)
         VALUES (?, ?, ?, 80, ?, 1, ?, ?)`,
      )
        .bind(id, profileId, addDays(FIXTURE_DATE, -weightDay), now(), now(), now())
        .run();
      return id;
    },
    list: (scope) => listWeightEntries(scope, "2000-01-01", "2100-01-01"),
    get: (scope, id) => getWeightEntry(scope, id),
    async create(scope, id) {
      weightDay += 1;
      // In the past: nothing in Check-in is logged ahead (T2.5).
      const day = addDays(FIXTURE_DATE, -(1000 + weightDay));
      expect(await saveWeightEntry(scope, { id, localDate: day, weightKg: 81 })).toHaveProperty(
        "created",
      );
    },
    async update(scope, id) {
      expect(await updateWeightEntry(scope, id, 1, 79.5)).toHaveProperty("updated");
    },
    remove: (scope, id) => deleteWeightEntry(scope, id),
  },

  // A private food by default; `household` seeds one the household reads.
  foods: {
    seed: (profileId) => insertFood(profileId),
    list: (scope) => listFoods(scope),
    get: (scope, id) => getFood(scope, id),
    async create(scope, id) {
      const result = await createFood(scope, {
        id,
        ...FOOD_BODY,
        source: "custom",
        sourceId: null,
      });
      expect(result).toHaveProperty("created");
    },
    async update(scope, id) {
      const result = await updateFood(scope, id, {
        version: 1,
        ...FOOD_BODY,
        name: "Matrix rice, boiled",
      });
      expect(result).toHaveProperty("updated");
    },
    remove: (scope, id) => deleteFood(scope, id),
    household: {
      seedShared: (profileId) => insertFood(profileId, "household"),
      read: (scope, id) => getFood(scope, id),
    },
  },
  foods_fts: INDEX,

  // Starring a food is made and unmade, never changed.
  favorites: {
    async seed(profileId) {
      const foodId = await insertFood(profileId);
      const id = newId();
      await env.DB.prepare(
        "INSERT INTO favorites (id, member_id, food_id, created_at) VALUES (?, ?, ?, ?)",
      )
        .bind(id, profileId, foodId, now())
        .run();
      return id;
    },
    list: (scope) => listFavourites(scope),
    get: (scope, id) => getFavourite(scope, id),
    async create(scope, id) {
      const foodId = await insertFood(scope.profileId);
      expect(await starFood(scope, foodId, id)).toBe(true);
    },
    remove: (scope, id) => removeFavourite(scope, id),
  },

  // A meal holds a food the member can see; the household reads it unless it is private (T1.11).
  meals: {
    seed: (profileId) => insertMeal(profileId),
    list: (scope) => listMeals(scope),
    get: (scope, id) => getMeal(scope, id),
    async create(scope, id) {
      const foodId = await insertFood(scope.profileId);
      const result = await createMeal(scope, {
        id,
        name: "Matrix supper",
        note: null,
        visibility: "household",
        items: [
          { id: newId(), kind: "food", foodId, quantity: 50, measure: { kind: "unit", unit: "g" } },
        ],
      });
      expect(result).toHaveProperty("created");
    },
    async update(scope, id) {
      const result = await updateMeal(scope, id, {
        version: 1,
        name: "Matrix lunch, bigger",
        note: null,
        visibility: "private",
        items: [],
      });
      expect(result).toHaveProperty("updated");
    },
    remove: (scope, id) => deleteMeal(scope, id),
    household: {
      seedShared: (profileId) => insertMeal(profileId, "household"),
      read: (scope, id) => getMeal(scope, id),
    },
  },

  // Starring a meal is made and unmade, never changed.
  meal_favorites: {
    async seed(profileId) {
      const mealId = await insertMeal(profileId);
      const id = newId();
      await env.DB.prepare(
        "INSERT INTO meal_favorites (id, member_id, meal_id, created_at) VALUES (?, ?, ?, ?)",
      )
        .bind(id, profileId, mealId, now())
        .run();
      return id;
    },
    list: (scope) => listMealFavourites(scope),
    get: (scope, id) => getMealFavourite(scope, id),
    async create(scope, id) {
      const mealId = await insertMeal(scope.profileId);
      expect(await starMeal(scope, mealId, id)).toBe(true);
    },
    remove: (scope, id) => removeMealFavourite(scope, id),
  },

  meal_types: {
    seed: (profileId) => insertMealType(profileId),
    list: (scope) => listMealTypes(scope),
    get: (scope, id) => getMealType(scope, id),
    async create(scope, id) {
      const result = await createMealType(scope, {
        id,
        name: "Second breakfast",
        defaultTime: null,
        sort: 10,
      });
      expect(result).toHaveProperty("created");
    },
    async update(scope, id) {
      expect(await updateMealType(scope, id, { version: 1, name: "Elevenses" })).toHaveProperty(
        "updated",
      );
    },
    async remove(scope, id) {
      await deleteMealType(scope, id, {});
    },
  },

  diary_entries: {
    async seed(profileId) {
      const mealTypeId = await insertMealType(profileId);
      const id = newId();
      const snapshot = JSON.stringify({
        basis: { amount: 100, unit: "g" },
        nutrients: { energy: 380, protein: 13 },
        portions: [],
      });
      await env.DB.prepare(
        `INSERT INTO diary_entries (id, member_id, local_date, meal_type_id, sort, food_id, portion_id, meal_log_id, quantity, unit_label, factor, name, brand, basis, energy_kcal, protein_g, carbs_g, fat_g, note, logged_at, version, created_at, updated_at)
         VALUES (?, ?, ?, ?, 0, NULL, NULL, NULL, 60, 'g', 0.6, 'Matrix oats', NULL, ?, 228, 7.8, NULL, NULL, NULL, ?, 1, ?, ?)`,
      )
        .bind(id, profileId, FIXTURE_DATE, mealTypeId, snapshot, now(), now(), now())
        .run();
      return id;
    },
    list: (scope) => listDiaryEntries(scope, FIXTURE_DATE),
    get: (scope, id) => getDiaryEntry(scope, id),
    async create(scope, id) {
      const [foodId, mealTypeId] = await Promise.all([
        insertFood(scope.profileId),
        insertMealType(scope.profileId),
      ]);
      const result = await createDiaryEntry(scope, {
        id,
        localDate: FIXTURE_DATE,
        mealTypeId,
        foodId,
        quantity: 50,
        measure: { kind: "unit", unit: "g" },
        note: null,
      });
      expect(result).toHaveProperty("created");
    },
    async update(scope, id) {
      expect(await updateDiaryEntry(scope, id, { version: 1, quantity: 90 })).toHaveProperty(
        "updated",
      );
    },
    remove: (scope, id) => deleteDiaryEntry(scope, id),
  },

  // T2.3. A job is changed only by its runner and by cancelling; only a
  // finished job is deleted, so removing one cancels it first.
  jobs: {
    async seed(profileId) {
      const id = newId();
      // An import (T2.14), so the import routes, which read only imports, reach it too.
      const input = JSON.stringify({
        fileId: newId(),
        kind: "weight",
        fileName: "weights.csv",
        timeZone: "UTC",
      });
      await env.DB.prepare(
        `INSERT INTO jobs (id, member_id, kind, status, stage, input, work, result, error_code, error_message, attempts, finished_at, version, created_at, updated_at)
         VALUES (?, ?, 'import_csv', 'queued', 'scan', ?, '{"cursor":null,"steps":0,"data":null}', NULL, NULL, NULL, 0, NULL, 1, ?, ?)`,
      )
        .bind(id, profileId, input, now(), now())
        .run();
      return id;
    },
    list: (scope) => listJobs(scope),
    get: (scope, id) => getJob(scope, id),
    async create(scope, id) {
      const result = await createJob(scope, { id, kind: "export", stage: "write", input: null });
      expect(result).toHaveProperty("created");
    },
    async update(scope, id) {
      expect((await cancelJob(scope, id))?.status).toBe("cancelled");
    },
    async remove(scope, id) {
      await cancelJob(scope, id);
      await deleteJob(scope, id);
    },
  },

  // T2.5. A member's own categories and readings. Readings here are of a kind
  // taken several times a day, so any number stand on one day.
  measurement_categories: {
    async seed(profileId) {
      const id = newId();
      await env.DB.prepare(
        `INSERT INTO measurement_categories (id, member_id, name, unit, value_type, per_day, sort, archived, version, created_at, updated_at)
         VALUES (?, ?, 'Matrix grip', 'kg', 'number', 'one', 0, 0, 1, ?, ?)`,
      )
        .bind(id, profileId, now(), now())
        .run();
      return id;
    },
    list: (scope) => listCategories(scope),
    get: (scope, id) => getCategory(scope, id),
    async create(scope, id) {
      const result = await createCategory(scope, {
        id,
        name: "Matrix reach",
        unit: "cm",
        valueType: "number",
        perDay: "many",
        sort: 1,
      });
      expect(result).toHaveProperty("created");
    },
    async update(scope, id) {
      expect(await updateCategory(scope, id, { version: 1, archived: true })).toHaveProperty(
        "updated",
      );
    },
    remove: (scope, id) => deleteCategory(scope, id),
  },

  measurements: {
    async seed(profileId) {
      const id = newId();
      await env.DB.prepare(
        `INSERT INTO measurements (id, member_id, local_date, local_time, kind, value, value2, text, method, note, once_key, import_job_id, version, created_at, updated_at)
         VALUES (?, ?, ?, '07:30', 'restingHeartRate', 60, NULL, NULL, NULL, NULL, NULL, NULL, 1, ?, ?)`,
      )
        .bind(id, profileId, FIXTURE_DATE, now(), now())
        .run();
      return id;
    },
    list: (scope) => listMeasurements(scope, "restingHeartRate", "2000-01-01", "2100-01-01"),
    get: (scope, id) => getMeasurement(scope, id),
    async create(scope, id) {
      const result = await createMeasurement(scope, {
        id,
        localDate: FIXTURE_DATE,
        localTime: "08:00",
        kind: "restingHeartRate",
        value: 62,
        value2: null,
        text: null,
        method: null,
        note: null,
      });
      expect(result).toHaveProperty("created");
    },
    async update(scope, id) {
      const result = await updateMeasurement(scope, id, {
        version: 1,
        values: { value: 58, value2: null, text: null, method: null },
      });
      expect(result).toHaveProperty("updated");
    },
    remove: (scope, id) => deleteMeasurement(scope, id),
  },

  // T2.6. A member's own fasts, mood, mindfulness and sleep. The fasts here
  // are ended, since one is open at a time; each sleep session is on a day of
  // its own, since a day holds ten.
  fasts: {
    async seed(profileId) {
      const id = newId();
      await env.DB.prepare(
        `INSERT INTO fasts (id, member_id, local_date, started_at, ended_at, target_hours, note, import_job_id, version, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 16, NULL, NULL, 1, ?, ?)`,
      )
        .bind(
          id,
          profileId,
          FIXTURE_DATE,
          `${FIXTURE_DATE}T20:00:00.000Z`,
          `${addDays(FIXTURE_DATE, 1)}T12:00:00.000Z`,
          now(),
          now(),
        )
        .run();
      return id;
    },
    list: (scope) => listFasts(scope, "2000-01-01", "2100-01-01"),
    get: (scope, id) => getFast(scope, id),
    async create(scope, id) {
      const result = await createFast(scope, {
        id,
        localDate: FIXTURE_DATE,
        startedAt: `${FIXTURE_DATE}T19:00:00.000Z`,
        endedAt: `${addDays(FIXTURE_DATE, 1)}T11:00:00.000Z`,
        targetHours: 16,
        note: null,
      });
      expect(result).toHaveProperty("created");
    },
    async update(scope, id) {
      expect(await updateFast(scope, id, { version: 1, note: "Matrix" })).toHaveProperty("updated");
    },
    remove: (scope, id) => deleteFast(scope, id),
  },

  mood_entries: {
    async seed(profileId) {
      const id = newId();
      await env.DB.prepare(
        `INSERT INTO mood_entries (id, member_id, local_date, local_time, mood, energy, tags, note, import_job_id, version, created_at, updated_at)
         VALUES (?, ?, ?, '09:00', 4, 3, '["Work"]', NULL, NULL, 1, ?, ?)`,
      )
        .bind(id, profileId, FIXTURE_DATE, now(), now())
        .run();
      return id;
    },
    list: (scope) => listMoodEntries(scope, "2000-01-01", "2100-01-01"),
    get: (scope, id) => getMoodEntry(scope, id),
    async create(scope, id) {
      const result = await createMoodEntry(scope, {
        id,
        localDate: FIXTURE_DATE,
        localTime: "12:00",
        mood: 3,
        energy: null,
        tags: [],
        note: null,
      });
      expect(result).toHaveProperty("created");
    },
    async update(scope, id) {
      expect(await updateMoodEntry(scope, id, { version: 1, mood: 5 })).toHaveProperty("updated");
    },
    remove: (scope, id) => deleteMoodEntry(scope, id),
  },

  mindful_sessions: {
    async seed(profileId) {
      const id = newId();
      await env.DB.prepare(
        `INSERT INTO mindful_sessions (id, member_id, local_date, local_time, minutes, kind, note, import_job_id, version, created_at, updated_at)
         VALUES (?, ?, ?, '07:00', 10, 'meditation', NULL, NULL, 1, ?, ?)`,
      )
        .bind(id, profileId, FIXTURE_DATE, now(), now())
        .run();
      return id;
    },
    list: (scope) => listMindfulSessions(scope, "2000-01-01", "2100-01-01"),
    get: (scope, id) => getMindfulSession(scope, id),
    async create(scope, id) {
      const result = await createMindfulSession(scope, {
        id,
        localDate: FIXTURE_DATE,
        localTime: "21:00",
        minutes: 15,
        kind: "breathing",
        note: null,
      });
      expect(result).toHaveProperty("created");
    },
    async update(scope, id) {
      expect(await updateMindfulSession(scope, id, { version: 1, minutes: 20 })).toHaveProperty(
        "updated",
      );
    },
    remove: (scope, id) => deleteMindfulSession(scope, id),
  },

  sleep_sessions: {
    async seed(profileId) {
      const id = newId();
      await env.DB.prepare(
        `INSERT INTO sleep_sessions (id, member_id, local_date, started_at, ended_at, asleep_minutes, awake_minutes, light_minutes, deep_minutes, rem_minutes, stages, note, import_job_id, version, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 1, ?, ?)`,
      )
        .bind(
          id,
          profileId,
          FIXTURE_DATE,
          `${addDays(FIXTURE_DATE, -1)}T23:00:00.000Z`,
          `${FIXTURE_DATE}T07:00:00.000Z`,
          now(),
          now(),
        )
        .run();
      return id;
    },
    list: (scope) => listSleepSessions(scope, "2000-01-01", "2100-01-01"),
    get: (scope, id) => getSleepSession(scope, id),
    async create(scope, id) {
      sleepDay += 1;
      const day = addDays(FIXTURE_DATE, -sleepDay);
      const result = await createSleepSession(scope, {
        id,
        localDate: day,
        startedAt: `${addDays(day, -1)}T22:30:00.000Z`,
        endedAt: `${day}T06:30:00.000Z`,
        asleepMinutes: null,
        awakeMinutes: null,
        lightMinutes: null,
        deepMinutes: null,
        remMinutes: null,
        stages: null,
        note: null,
      });
      expect(result).toHaveProperty("created");
    },
    async update(scope, id) {
      expect(await updateSleepSession(scope, id, { version: 1, note: "Matrix" })).toHaveProperty(
        "updated",
      );
    },
    remove: (scope, id) => deleteSleepSession(scope, id),
  },

  // T2.7. A member's own progress photos, each showing a photo asset of the
  // member's. Made and removed only: there is no update. Each photo made here
  // is on a day of its own, since a pose holds one photo a day.
  progress_photos: {
    async seed(profileId) {
      const assetId = newId();
      await env.DB.prepare(
        `INSERT INTO assets (id, member_id, kind, content_type, bytes, sha256, status, version, created_at, updated_at)
         VALUES (?, ?, 'photo', 'image/jpeg', ?, ?, 'stored', 1, ?, ?)`,
      )
        .bind(assetId, profileId, SMALL_JPEG.length, await sha256Of(SMALL_JPEG), now(), now())
        .run();
      await env.BLOBS.put(`assets/${profileId}/${assetId}`, SMALL_JPEG);
      const id = newId();
      await env.DB.prepare(
        `INSERT INTO progress_photos (id, member_id, local_date, pose, asset_id, display_asset_id, thumb_asset_id, width, height, version, created_at, updated_at)
         VALUES (?, ?, ?, 'front', ?, NULL, NULL, NULL, NULL, 1, ?, ?)`,
      )
        .bind(id, profileId, addDays(FIXTURE_DATE, ++photoSeedDay), assetId, now(), now())
        .run();
      return id;
    },
    list: (scope) => listProgressPhotos(scope),
    get: (scope, id) => getProgressPhoto(scope, id),
    async create(scope, id) {
      const assetId = newId();
      await createAsset(scope, {
        id: assetId,
        kind: "photo",
        bytes: SMALL_JPEG.length,
        sha256: await sha256Of(SMALL_JPEG),
      });
      await storeAssetContent(scope, assetId, new Blob([SMALL_JPEG]).stream(), SMALL_JPEG.length);
      photoDay += 1;
      const result = await createProgressPhoto(scope, {
        id,
        localDate: addDays(FIXTURE_DATE, -photoDay),
        pose: "side",
        assetId,
      });
      expect(result).toHaveProperty("created");
    },
    async remove(scope, id) {
      await (await deleteProgressPhoto(scope, id))();
    },
  },
  // T3.6. A member's own exercises are the household library's, as foods
  // are. "Delete" in the app archives; the matrix's delete is the row's
  // removal, which no route reaches.
  exercises: {
    seed: (profileId) => insertExercise(profileId),
    list: (scope) => listExercises(scope),
    get: (scope, id) => getExercise(scope, id),
    async create(scope, id) {
      expect(await createExercise(scope, { id, ...EXERCISE_BODY })).toHaveProperty("created");
    },
    async update(scope, id) {
      const result = await updateExercise(scope, id, {
        version: 1,
        ...EXERCISE_BODY,
        archived: false,
      });
      expect(result).toHaveProperty("updated");
    },
    async remove(scope, id) {
      // Archiving changes nothing of a row the scope does not own, as removing does.
      await archiveExercise(scope, id);
      await removeExercise(scope, id);
    },
    household: {
      seedShared: (profileId) => insertExercise(profileId, "household"),
      read: (scope, id) => getExercise(scope, id),
    },
  },

  // A member's settings for an exercise, by its reference.
  exercise_settings: {
    async seed(profileId) {
      const id = newId();
      await env.DB.prepare(
        `INSERT INTO exercise_settings (id, member_id, exercise_ref, starred, rest_seconds, step_kg, records, note, version, created_at, updated_at)
         VALUES (?, ?, ?, 1, NULL, NULL, NULL, NULL, 1, ?, ?)`,
      )
        .bind(id, profileId, `catalog:${newId()}`, now(), now())
        .run();
      return id;
    },
    list: (scope) => exerciseSettingsRows(scope),
    get: (scope, id) => getExerciseSettingsRow(scope, id),
    async create(scope, id) {
      const result = await putExerciseSettings(
        scope,
        `catalog:${newId()}`,
        { version: null, ...SETTINGS_BODY },
        id,
      );
      expect(result).toHaveProperty("saved");
    },
    async update(scope, id) {
      const result = await putExerciseSettings(
        scope,
        await settingsRef(id),
        { version: 1, ...SETTINGS_BODY },
        newId(),
      );
      expect(result).toHaveProperty("saved");
    },
    async remove(scope, id) {
      await deleteExerciseSettings(scope, await settingsRef(id));
    },
  },

  routines: {
    async seed(profileId) {
      const id = newId();
      await env.DB.prepare(
        `INSERT INTO routines (id, member_id, name, note, items, timer, archived, version, created_at, updated_at)
         VALUES (?, ?, 'Matrix day A', NULL, '[]', NULL, 0, 1, ?, ?)`,
      )
        .bind(id, profileId, now(), now())
        .run();
      return id;
    },
    list: (scope) => listRoutines(scope),
    get: (scope, id) => getRoutine(scope, id),
    async create(scope, id) {
      const result = await createRoutine(scope, {
        id,
        name: "Matrix day B",
        note: null,
        items: [],
        timer: null,
      });
      expect(result).toHaveProperty("created");
    },
    async update(scope, id) {
      const result = await updateRoutine(scope, id, {
        version: 1,
        name: "Matrix day A, longer",
        note: null,
        items: [],
        timer: null,
        archived: false,
      });
      expect(result).toHaveProperty("updated");
    },
    remove: (scope, id) => deleteRoutine(scope, id),
  },

  catalog_exercises: {
    catalog: true,
    seed: () => insertCatalogExercise(),
    get: async (scope, id) =>
      (await scope.catalog(catalogExercises).where(eq(catalogExercises.id, id)))[0] ?? null,
  },
  catalog_exercise_images: {
    catalog: true,
    seed: () => insertCatalogImage(),
    get: async (scope, id) =>
      (await scope.catalog(catalogExerciseImages).where(eq(catalogExerciseImages.id, id)))[0] ??
      null,
  },

  training_plans: {
    async seed(profileId) {
      const id = newId();
      await env.DB.prepare(
        `INSERT INTO training_plans (id, member_id, name, weeks, starts_on, ends_on, version, created_at, updated_at)
         VALUES (?, ?, 'Matrix plan', ?, ?, NULL, 1, ?, ?)`,
      )
        .bind(id, profileId, JSON.stringify([EMPTY_WEEK]), FIXTURE_DATE, now(), now())
        .run();
      return id;
    },
    list: (scope) => listTrainingPlans(scope),
    get: (scope, id) => getTrainingPlan(scope, id),
    async create(scope, id) {
      const result = await createTrainingPlan(scope, {
        id,
        name: "Matrix plan",
        weeks: [EMPTY_WEEK],
        startsOn: FIXTURE_DATE,
        endsOn: null,
      });
      expect(result).toHaveProperty("created");
    },
    async update(scope, id) {
      const result = await updateTrainingPlan(scope, id, {
        version: 1,
        name: "Matrix plan, stopped",
        weeks: [EMPTY_WEEK],
        startsOn: FIXTURE_DATE,
        endsOn: FIXTURE_DATE,
      });
      expect(result).toHaveProperty("updated");
    },
    remove: (scope, id) => deleteTrainingPlan(scope, id),
  },
  // T3.7: a workout's three tables, synced by `rev` (Phase 3 plan §7.3).
  // A row is changed by sending it again with a higher `rev`, never by a
  // version; "deleting" in the app is a change too. `remove` here is the
  // matrix's own: no route removes a row outright.
  workouts: {
    seed: (profileId) => insertWorkout(profileId),
    list: (scope) => listWorkoutRows(scope),
    get: (scope, id) => getWorkoutRow(scope, id),
    create: (scope: Scope, id: string) =>
      sendWorkout(scope, { workout: workoutRow(id), exercises: [], sets: [] }),
    replace: (scope: Scope, id: string) =>
      sendWorkout(scope, { workout: workoutRow(id, 2), exercises: [], sets: [] }),
    remove: (scope, id) => removeWorkout(scope, id),
  },
  workout_exercises: {
    seed: (profileId) => insertWorkoutExercise(profileId),
    list: (scope) => listWorkoutExerciseRows(scope),
    get: (scope, id) => getWorkoutExerciseRow(scope, id),
    create: (scope: Scope, id: string) =>
      sendWorkout(scope, {
        workout: workoutRow(newId()),
        exercises: [workoutExerciseRow(id)],
        sets: [],
      }),
    async replace(scope: Scope, id: string) {
      const parent = await parentOf("workout_exercises", id);
      await sendWorkout(scope, {
        workout: workoutRow(parent?.workoutId ?? newId()),
        exercises: [workoutExerciseRow(id, 2)],
        sets: [],
      });
    },
    remove: (scope, id) => removeWorkoutExercise(scope, id),
  },
  workout_sets: {
    seed: (profileId) => insertWorkoutSet(profileId),
    list: (scope) => listWorkoutSetRows(scope),
    get: (scope, id) => getWorkoutSetRow(scope, id),
    async create(scope: Scope, id: string) {
      const exercise = newId();
      await sendWorkout(scope, {
        workout: workoutRow(newId()),
        exercises: [workoutExerciseRow(exercise)],
        sets: [workoutSetRow(id, exercise)],
      });
    },
    async replace(scope: Scope, id: string) {
      const parent = await parentOf("workout_sets", id);
      await sendWorkout(scope, {
        workout: workoutRow(parent?.workoutId ?? newId()),
        exercises: [],
        sets: [workoutSetRow(id, parent?.workoutExerciseId ?? newId(), 2)],
      });
    },
    remove: (scope, id) => removeWorkoutSet(scope, id),
  },

  // T3.17. A member's own activities, each seeded from a file with its
  // track's two copies stored, so the track's routes reach a real one.
  activities: {
    seed: (profileId) => insertFileActivity(profileId, FIXTURE_DATE),
    list: (scope) => listActivities(scope, addDays(FIXTURE_DATE, -30), FIXTURE_DATE),
    get: (scope, id) => getActivity(scope, id),
    async create(scope, id) {
      const result = await createTypedActivity(scope, {
        id,
        sport: "walk",
        localDate: FIXTURE_DATE,
        startedAt: `${FIXTURE_DATE}T12:00:00.000Z`,
        movingS: 1800,
        distanceM: null,
        name: null,
        avgHr: null,
        ascentM: null,
        energyKcal: null,
        shoeId: null,
        note: null,
      });
      expect(result).toHaveProperty("created");
    },
    async update(scope, id) {
      const result = await updateActivity(scope, id, {
        version: 1,
        sport: "run",
        localDate: FIXTURE_DATE,
        startedAt: `${FIXTURE_DATE}T07:00:00.000Z`,
        name: "Matrix run",
        shoeId: null,
        note: null,
        energyKcal: null,
      });
      expect(result).toHaveProperty("updated");
    },
    async remove(scope, id) {
      await (await deleteActivity(scope, id))();
    },
  },

  shoes: {
    async seed(profileId) {
      const id = newId();
      await env.DB.prepare(
        `INSERT INTO shoes (id, member_id, name, started_on, retired_on, start_distance_m, target_distance_m, usual, version, created_at, updated_at)
         VALUES (?, ?, 'Matrix pair', ?, NULL, 0, NULL, NULL, 1, ?, ?)`,
      )
        .bind(id, profileId, FIXTURE_DATE, now(), now())
        .run();
      return id;
    },
    list: (scope) => listShoes(scope),
    get: (scope, id) => getShoe(scope, id),
    async create(scope, id) {
      expect(await createShoe(scope, { id, ...SHOE_BODY })).toHaveProperty("created");
    },
    async update(scope, id) {
      expect(await updateShoe(scope, id, { version: 1, ...SHOE_BODY })).toHaveProperty("updated");
    },
    remove: (scope, id) => deleteShoe(scope, id),
  },

  // T3.18. A member's fitness test results, and their time on a run program.
  fitness_tests: {
    async seed(profileId) {
      const id = newId();
      await env.DB.prepare(
        `INSERT INTO fitness_tests (id, member_id, local_date, kind, value, activity_id, exercise_ref, note, version, created_at, updated_at)
         VALUES (?, ?, ?, 'push_ups', 20, NULL, NULL, NULL, 1, ?, ?)`,
      )
        .bind(id, profileId, FIXTURE_DATE, now(), now())
        .run();
      return id;
    },
    list: (scope) => listFitnessTests(scope, { kind: "push_ups" }),
    get: (scope, id) => getFitnessTest(scope, id),
    async create(scope, id) {
      const result = await createFitnessTest(scope, {
        id,
        kind: "push_ups",
        localDate: FIXTURE_DATE,
        value: 25,
        exerciseRef: null,
        note: null,
      });
      expect(result).toHaveProperty("created");
    },
    async update(scope, id) {
      const result = await updateFitnessTest(scope, id, {
        version: 1,
        localDate: FIXTURE_DATE,
        value: 30,
        exerciseRef: null,
        note: "Matrix",
      });
      expect(result).toHaveProperty("updated");
    },
    remove: (scope, id) => deleteFitnessTest(scope, id),
  },

  // One program in progress at a time: a seed stops the one in progress, as
  // a start that replaces it would, and a create replaces whatever is.
  program_enrolments: {
    async seed(profileId) {
      const id = newId();
      await env.DB.batch([
        env.DB.prepare(
          "UPDATE program_enrolments SET ended_on = ? WHERE member_id = ? AND ended_on IS NULL",
        ).bind(FIXTURE_DATE, profileId),
        env.DB.prepare(
          `INSERT INTO program_enrolments (id, member_id, program, starts_on, weekdays, done, ended_on, version, created_at, updated_at)
           VALUES (?, ?, 'first_5k', ?, '["monday","wednesday","friday"]', '{}', NULL, 1, ?, ?)`,
        ).bind(id, profileId, FIXTURE_DATE, now(), now()),
      ]);
      return id;
    },
    async list(scope) {
      const { current, earlier } = await listEnrolments(scope);
      return current === null ? earlier : [current, ...earlier];
    },
    get: (scope, id) => getEnrolment(scope, id),
    async create(scope, id) {
      const { current } = await listEnrolments(scope);
      const result = await startProgram(scope, {
        id,
        program: "steady_running",
        startsOn: FIXTURE_DATE,
        weekdays: ["tuesday", "thursday", "saturday"],
        firstWeek: 1,
        replaces:
          current === null
            ? null
            : { id: current.id, version: current.version, endedOn: FIXTURE_DATE },
      });
      expect(result).toHaveProperty("created");
    },
    async update(scope, id) {
      const result = await updateEnrolment(scope, id, {
        version: 1,
        weekdays: ["monday", "thursday", "saturday"],
      });
      expect(result).toHaveProperty("updated");
    },
    // A program is stopped, not removed, by a route; `removeEnrolment()` is
    // the matrix's own way to remove one, as `removeWorkout()` is.
    remove: (scope, id) => removeEnrolment(scope, id),
  },

  // T3.32. A member's phones that take alerts, and the alerts waiting for them.
  push_subscriptions: {
    async seed(profileId) {
      const id = newId();
      await env.DB.prepare(
        `INSERT INTO push_subscriptions (id, member_id, endpoint, p256dh, auth, device, version, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'Matrix phone', 1, ?, ?)`,
      )
        .bind(
          id,
          profileId,
          `https://web.push.apple.com/${id}`,
          PUSH_BODY.keys.p256dh,
          PUSH_BODY.keys.auth,
          now(),
          now(),
        )
        .run();
      return id;
    },
    list: (scope) => listPushSubscriptions(scope),
    get: async (scope, id) => (await listPushSubscriptions(scope)).find((s) => s.id === id) ?? null,
    async create(scope, id) {
      expect(await putPushSubscription(scope, id, PUSH_BODY)).toHaveProperty("created", true);
    },
    async update(scope, id) {
      expect(await putPushSubscription(scope, id, PUSH_BODY)).toHaveProperty("created", false);
    },
    remove: (scope, id) => deletePushSubscription(scope, id),
  },

  timer_alerts: {
    async seed(profileId) {
      const id = newId();
      await env.DB.prepare(
        `INSERT INTO timer_alerts (id, member_id, due_at, kind, version, created_at, updated_at)
         VALUES (?, ?, ?, 'timer', 1, ?, ?)`,
      )
        .bind(id, profileId, new Date(Date.now() + 120_000).toISOString(), now(), now())
        .run();
      return id;
    },
    list: (scope) => listTimerAlerts(scope),
    get: async (scope, id) => (await listTimerAlerts(scope)).find((a) => a.id === id) ?? null,
    async create(scope, id) {
      expect(await putTimerAlert(scope, id, alertBody(), new Date())).toHaveProperty("saved");
    },
    async update(scope, id) {
      expect(await putTimerAlert(scope, id, alertBody(), new Date())).toHaveProperty("saved");
    },
    remove: (scope, id) => deleteTimerAlert(scope, id),
  },
} as const satisfies Record<PolicyTable, TableCase | CatalogCase | typeof SYSTEM | typeof INDEX>;
