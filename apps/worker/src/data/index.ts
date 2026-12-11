// What the rest of the Worker may import from data/. Nothing outside data/
// imports from data/core/ directly: the lint rule, the types and
// `pnpm check:data` all refuse it (implementation plan §4.6).
//
// Profile data is reached through repositories, and every repository function
// takes a scope that only `openProfile()` makes. System tables are reached
// through functions that take a `SystemScope` or an `AdminScope`;
// `pnpm check:data` lists the files allowed to make each.
//
// `authAdapter` is the sign-in library's way in: a lint rule refuses it
// anywhere but src/auth/.

export { authAdapter } from "./core/auth-adapter";
export { type AppBindings, appBindings } from "./core/bindings";
export type { Database } from "./core/database";
export {
  ContentMismatch,
  Forbidden,
  IdempotencyKeyReused,
  NotFound,
  RowMoved,
} from "./core/errors";
export {
  type ProviderSettingsSummary,
  providerSettingsSummary,
  readProviderSettings,
  saveProviderSettings,
} from "./core/install-settings";
export {
  activeMember,
  activeMemberIds,
  createInvitation,
  deleteOpenInvitation,
  getMember,
  isEmptyInstall,
  listMembers,
  listOpenInvitations,
  type MemberChanges,
  memberForSignIn,
  memberStatusForUser,
  type NewInvitation,
  openInvitationByTokenHash,
  recentPasswordResets,
  recordPasswordReset,
  type SignInIdentity,
  setOwnTimeZone,
  signInFactors,
  unenrolledUserId,
  updateMember,
} from "./core/members";
export type { PolicyTable, ProfileTable } from "./core/policy";
export {
  type CredentialLimit,
  OWN_PROFILE,
  openProfile,
  type Scope,
  type ScopeActor,
  type Write,
} from "./core/scope";
export {
  type AdminScope,
  adminScope,
  forgetOldIdempotencyKeys,
  removeObjectsOfFormerMembers,
  type SystemScope,
  systemScope,
} from "./core/system";
export {
  type AssetSweep,
  createAsset,
  deleteAsset,
  getAsset,
  getAssetContent,
  listAssets,
  STALE_PENDING_MS,
  storeAssetContent,
  sweepAssets,
  TEMPORARY_ASSET_KINDS,
  TEMPORARY_ASSET_MS,
} from "./repos/assets";
export type { CheckInRefusal } from "./repos/checkin";
export {
  copyDay,
  createDiaryEntry,
  createMealType,
  type Day,
  dayView,
  deleteDiaryEntry,
  deleteMealType,
  getDiaryEntry,
  getMealType,
  listDiaryEntries,
  listMealTypes,
  mealTypeEntryCount,
  restoreDiaryEntries,
  updateDiaryEntry,
  updateMealType,
} from "./repos/diary";
export {
  createFast,
  deleteFast,
  type FastOpen,
  getFast,
  listFasts,
  updateFast,
} from "./repos/fasts";
export {
  createFood,
  foodsByBarcode,
  ftsQuery,
  getFavourite,
  getFood,
  listFavourites,
  listFoods,
  recentFoods,
  removeFavourite,
  starFood,
  unstarFood,
  updateFood,
} from "./repos/foods";
export {
  calculationOn,
  dayGoalOn,
  deleteCalculation,
  deleteDayGoal,
  deleteGoalSet,
  deletePlan,
  deletePreset,
  type GoalRefusal,
  getCalculation,
  getGoalSet,
  getPlan,
  getPresetRow,
  listCalculations,
  listGoalSets,
  listPlans,
  listPresetRows,
  planOn,
  presetsOn,
  putCalculation,
  putDayGoal,
  putGoal,
  putPlan,
  putPreset,
  removePresetRow,
  updatePresetRow,
  usualGoalOn,
  withOwnNutrients,
} from "./repos/goals";
export {
  cancelJob,
  cancelStaleReviews,
  claimJob,
  createJob,
  deleteJob,
  endStage,
  failJob,
  failStuckJobs,
  getJob,
  type JobChange,
  type JobRun,
  type JobWork,
  listJobs,
  loadJobRun,
  type NewJob,
  STALE_REVIEW_MS,
  STUCK_JOB_MS,
} from "./repos/jobs";
export {
  createMeal,
  deleteFood,
  deleteMeal,
  getMeal,
  getMealFavourite,
  listMealFavourites,
  listMeals,
  logMeal,
  type MealWhose,
  mealsHoldingFood,
  recentMeals,
  removeMealFavourite,
  starMeal,
  unstarMeal,
  updateMeal,
} from "./repos/meals";
export {
  checkInDay,
  countCategoryReadings,
  createCategory,
  createMeasurement,
  deleteCategory,
  deleteMeasurement,
  getCategory,
  getMeasurement,
  listCategories,
  listMeasurements,
  type MeasurementRefusal,
  measurementsOn,
  saveMeasurementDay,
  updateCategory,
  updateMeasurement,
} from "./repos/measurements";
export {
  createMindfulSession,
  deleteMindfulSession,
  getMindfulSession,
  listMindfulSessions,
  updateMindfulSession,
} from "./repos/mindfulness";
export {
  createMoodEntry,
  deleteMoodEntry,
  getMoodEntry,
  listMoodEntries,
  updateMoodEntry,
} from "./repos/mood";
export {
  createCustomNutrient,
  deleteCustomNutrient,
  getCustomNutrient,
  listCustomNutrients,
  ownCustomKeys,
  updateCustomNutrient,
} from "./repos/nutrients";
export {
  type CopyMaker,
  createProgressPhoto,
  deleteProgressPhoto,
  getPhotoImage,
  getProgressPhoto,
  listProgressPhotos,
  makePhotoCopies,
  type PhotoCopy,
  type PhotoRefusal,
  sweepUnplacedPhotos,
} from "./repos/photos";
export {
  deleteProfile,
  deleteSettingsRow,
  deleteWeightEntry,
  getProfile,
  getSettings,
  getSettingsRow,
  getWeightEntry,
  insertSettings,
  listProfiles,
  listSettingsRows,
  listWeightEntries,
  profileOn,
  putProfile,
  putSettings,
  saveWeightEntry,
  updateSettingsRow,
  updateWeightEntry,
  weightOn,
} from "./repos/profile";
export {
  createSleepSession,
  deleteSleepSession,
  getSleepSession,
  listSleepSessions,
  updateSleepSession,
} from "./repos/sleep";
export {
  energyTrend,
  fastingTrend,
  firstTrendDay,
  measurementTrend,
  mindfulnessTrend,
  moodTrend,
  nutrientKnown,
  nutrientTrend,
  sleepTrend,
  TRANSFER_TABLES,
  transferRows,
  waterTrend,
  weightTrend,
} from "./repos/trends";
export {
  type CreateResult,
  createWaterContainer,
  createWaterEntry,
  deleteWaterContainer,
  deleteWaterEntry,
  getWaterContainer,
  getWaterEntry,
  listWaterContainers,
  listWaterEntries,
  type UpdateResult,
  updateWaterContainer,
  updateWaterEntry,
} from "./repos/water";
