import { env } from "cloudflare:workers";
import { newId } from "@fitnessflare/schema";
import { beforeAll, describe, expect, it } from "vitest";
import * as data from "../../src/data";
import { appBindings, Forbidden, openProfile, type Scope } from "../../src/data";
import { type Cast, seedCast } from "../matrix/cast";

// T1.23 (issue #60): a repository function that writes refuses a read-only
// credential before it does anything else. Before, some answered first: a
// row already there, a key already answered, or nothing to remove. The
// middleware refuses every write route first; this holds the layer under it.

/** The data layer's exports that take a profile scope and write. */
const WRITERS = [
  "createAsset",
  "deleteAsset",
  "copyDay",
  "createDiaryEntry",
  "createMealType",
  "deleteDiaryEntry",
  "deleteMealType",
  "restoreDiaryEntries",
  "updateDiaryEntry",
  "updateMealType",
  "createFood",
  "removeFavourite",
  "starFood",
  "unstarFood",
  "updateFood",
  "deleteCalculation",
  "deleteDayGoal",
  "deleteGoalSet",
  "deletePlan",
  "deletePreset",
  "putCalculation",
  "putDayGoal",
  "putGoal",
  "putPlan",
  "putPreset",
  "removePresetRow",
  "updatePresetRow",
  "createMeal",
  "deleteFood",
  "deleteMeal",
  "logMeal",
  "removeMealFavourite",
  "starMeal",
  "unstarMeal",
  "updateMeal",
  "createCustomNutrient",
  "deleteCustomNutrient",
  "updateCustomNutrient",
  "deleteProfile",
  "deleteSettingsRow",
  "deleteWeightEntry",
  "putProfile",
  "putSettings",
  "saveWeightEntry",
  "updateSettingsRow",
  "updateWeightEntry",
  "createWaterContainer",
  "createWaterEntry",
  "deleteWaterContainer",
  "deleteWaterEntry",
  "updateWaterContainer",
  "updateWaterEntry",
  "sweepAssets",
  "cancelJob",
  "cancelStaleReviews",
  "claimJob",
  "createJob",
  "deleteJob",
  "endStage",
  "failJob",
  "failStuckJobs",
  "createCategory",
  "createMeasurement",
  "deleteCategory",
  "deleteMeasurement",
  "saveMeasurementDay",
  "updateCategory",
  "updateMeasurement",
  "createFast",
  "deleteFast",
  "updateFast",
  "createMoodEntry",
  "deleteMoodEntry",
  "updateMoodEntry",
  "createMindfulSession",
  "deleteMindfulSession",
  "updateMindfulSession",
  "createSleepSession",
  "deleteSleepSession",
  "updateSleepSession",
  "createProgressPhoto",
  "deleteProgressPhoto",
  "makePhotoCopies",
  "sweepUnplacedPhotos",
  "putWorkFile",
  "removeImportFiles",
  "removeExportAssets",
  "startExportObject",
  "resumeJob",
  "archiveExercise",
  "createExercise",
  "removeExercise",
  "updateExercise",
  "deleteExerciseSettings",
  "putExerciseSettings",
  "createRoutine",
  "deleteRoutine",
  "updateRoutine",
  "createTrainingPlan",
  "deleteTrainingPlan",
  "updateTrainingPlan",
  "putWorkout",
  "removeWorkout",
  "removeWorkoutExercise",
  "removeWorkoutSet",
  "createTypedActivity",
  "updateActivity",
  "deleteActivity",
  "putTrackCopy",
  "removeActivityFiles",
  "sweepActivityFiles",
  "saveFileActivity",
  "closeReview",
  "createShoe",
  "updateShoe",
  "deleteShoe",
  "putPushSubscription",
  "deletePushSubscription",
  "removeGoneSubscription",
  "putTimerAlert",
  "deleteTimerAlert",
  "claimTimerAlert",
  "sweepStaleAlerts",
  "zoneSecondsWrite",
  "createFitnessTest",
  "updateFitnessTest",
  "deleteFitnessTest",
  "startProgram",
  "updateEnrolment",
  "stopProgram",
  "markSession",
  "unmarkSession",
  "repeatProgramWeek",
  "moveProgramWeek",
  "sessionsOfActivity",
  "removeEnrolment",
] as const;

/** Writers that take a system or admin scope, which hold their own checks. */
const SYSTEM_WRITERS = new Set([
  "saveProviderSettings",
  "saveMapSettings",
  "saveWeatherOn",
  "createInvitation",
  "deleteOpenInvitation",
  "recordPasswordReset",
  "setOwnTimeZone",
  "updateMember",
  "forgetOldIdempotencyKeys",
  "removeObjectsOfFormerMembers",
  "removeStrayCatalogPictures",
  "saveSavedMapping",
  "deleteSavedMapping",
]);

const EXPORTS = new Map<string, unknown>(Object.entries(data));

const WRITING =
  /^(create|update|delete|put|star|unstar|log|copy|restore|save|remove|set|add|cancel|claim|end|fail|sweep|forget|make|archive)[A-Z]/;

let cast: Cast;
let scope: Scope;

beforeAll(async () => {
  cast = await seedCast("read-only");
  scope = await openProfile(appBindings(env).database, cast.readOnlyOwner.actor, "me");
});

describe("a read-only credential (T1.23)", () => {
  it("is refused by every writing function, before it reads anything", async () => {
    for (const name of WRITERS) {
      // Cast: each writer takes the scope first; what follows it is never read.
      const writer = EXPORTS.get(name) as (scope: Scope, ...rest: unknown[]) => unknown;
      const id = newId();
      await expect(
        Promise.resolve().then(() => writer(scope, id, id, id, id)),
        name,
      ).rejects.toBeInstanceOf(Forbidden);
    }
  });

  it("covers every writing function the data layer exports", () => {
    const exported = [...EXPORTS.keys()].filter((name) => WRITING.test(name));
    const listed = new Set<string>([...WRITERS, ...SYSTEM_WRITERS]);
    expect(exported.filter((name) => !listed.has(name))).toEqual([]);
  });
});
