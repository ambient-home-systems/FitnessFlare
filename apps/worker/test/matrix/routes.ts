import type { CatalogTable, ProfileTable } from "../../src/data";

// Every route the app registers, and who may call it (implementation plan
// §4.7). routes.test.ts fails if the app has a route this table lacks, or the
// other way round, so a new route is added here in the same pull request.
//
// - `public`: no sign-in.
// - `signedIn`: any member; 401 to someone not signed in.
// - `admin`: the owner and admins; 403 to any other member.
// - `profile`: under /profiles/:profileId/, with the table and access its
//   `profileRoute()` guard declares. The matrix works out every actor's
//   answer from the table's policy entry. A catalog table (T3.5) is only
//   read. `admin: true` adds `adminOnly` after the guard: in the member's own
//   profile, and only for the owner of the install and admins (the catalog
//   import, T3.5); the matrix's profile owner is a plain member, so is refused.
//
// A route outside /profiles/ that takes an ID from its path says `why`: an
// ID there names something other than the caller's own data, so a reviewer
// reads what it is (the T0.13 review, issue #21).

export type RouteRow = { readonly method: string; readonly path: string } & (
  | { readonly kind: "public" | "signedIn" | "admin"; readonly why?: string }
  | {
      readonly kind: "profile";
      readonly table: ProfileTable | CatalogTable;
      readonly access: "read" | "write";
      readonly admin?: true;
    }
);

const water = "/api/v1/profiles/:profileId/water-entries";
const assets = "/api/v1/profiles/:profileId/assets";
const p = "/api/v1/profiles/:profileId";

/** A profile route's row. */
const route = (
  method: string,
  path: string,
  table: ProfileTable | CatalogTable,
  access: "read" | "write",
): RouteRow => ({ method, path: `${p}${path}`, kind: "profile", table, access });

/** A profile route for the owner of the install and admins alone, in their own profile. */
const adminRoute = (
  method: string,
  path: string,
  table: ProfileTable | CatalogTable,
  access: "read" | "write",
): RouteRow => ({ method, path: `${p}${path}`, kind: "profile", table, access, admin: true });

export const ROUTES: readonly RouteRow[] = [
  { method: "GET", path: "/api/v1/health", kind: "public" },
  { method: "GET", path: "/api/v1/auth/*", kind: "public" },
  { method: "POST", path: "/api/v1/auth/*", kind: "public" },
  { method: "POST", path: "/api/v1/auth/sign-up/email", kind: "public" },
  { method: "POST", path: "/api/v1/invitations/lookup", kind: "public" },
  { method: "GET", path: "/api/v1/install", kind: "public" },

  { method: "GET", path: "/api/v1/me", kind: "signedIn" },
  { method: "PATCH", path: "/api/v1/me", kind: "signedIn" },
  // T1.9: looking a food up online. No profile data; a barcode names a product, not a person.
  { method: "GET", path: "/api/v1/providers/foods/search", kind: "signedIn" },
  {
    method: "GET",
    path: "/api/v1/providers/foods/barcode/:code",
    kind: "signedIn",
    why: "A product's barcode, looked up at a food provider; no profile data",
  },

  { method: "GET", path: "/api/v1/admin/members", kind: "admin" },
  {
    method: "PATCH",
    path: "/api/v1/admin/members/:id",
    kind: "admin",
    why: "A member's role or status, managed by the owner and admins; no profile data",
  },
  {
    method: "POST",
    path: "/api/v1/admin/members/:id/reset-link",
    kind: "admin",
    why: "A member's reset link, recorded and shown to the member (T0.13)",
  },
  { method: "GET", path: "/api/v1/admin/providers", kind: "admin" },
  { method: "PUT", path: "/api/v1/admin/providers", kind: "admin" },
  // T3.24: the map's switch and credit line.
  { method: "GET", path: "/api/v1/admin/map", kind: "admin" },
  { method: "PUT", path: "/api/v1/admin/map", kind: "admin" },
  { method: "GET", path: "/api/v1/admin/weather", kind: "admin" },
  { method: "PUT", path: "/api/v1/admin/weather", kind: "admin" },
  { method: "GET", path: "/api/v1/admin/invitations", kind: "admin" },
  // T2.14: the install's saved import mappings, header pairs and answers; no profile data.
  { method: "GET", path: "/api/v1/import-mappings", kind: "signedIn" },
  { method: "GET", path: "/api/v1/admin/import-mappings", kind: "admin" },
  {
    method: "PUT",
    path: "/api/v1/admin/import-mappings/:id",
    kind: "admin",
    why: "A saved import mapping of the install's; header pairs and answers, no profile data",
  },
  {
    method: "PATCH",
    path: "/api/v1/admin/import-mappings/:id",
    kind: "admin",
    why: "A saved import mapping of the install's; header pairs and answers, no profile data",
  },
  {
    method: "DELETE",
    path: "/api/v1/admin/import-mappings/:id",
    kind: "admin",
    why: "A saved import mapping of the install's; header pairs and answers, no profile data",
  },
  { method: "POST", path: "/api/v1/admin/invitations", kind: "admin" },
  {
    method: "DELETE",
    path: "/api/v1/admin/invitations/:id",
    kind: "admin",
    why: "An invitation the owner or an admin made; no profile data",
  },

  { method: "GET", path: water, kind: "profile", table: "water_entries", access: "read" },
  { method: "POST", path: water, kind: "profile", table: "water_entries", access: "write" },
  {
    method: "PATCH",
    path: `${water}/:id`,
    kind: "profile",
    table: "water_entries",
    access: "write",
  },
  {
    method: "DELETE",
    path: `${water}/:id`,
    kind: "profile",
    table: "water_entries",
    access: "write",
  },

  { method: "POST", path: assets, kind: "profile", table: "assets", access: "write" },
  {
    method: "PUT",
    path: `${assets}/:id/content`,
    kind: "profile",
    table: "assets",
    access: "write",
  },
  {
    method: "GET",
    path: `${assets}/:id/content`,
    kind: "profile",
    table: "assets",
    access: "read",
  },
  { method: "DELETE", path: `${assets}/:id`, kind: "profile", table: "assets", access: "write" },

  // T1.7
  route("GET", "/profile", "profiles", "read"),
  route("PUT", "/profile", "profiles", "write"),
  route("GET", "/settings", "member_settings", "read"),
  route("PUT", "/settings", "member_settings", "write"),
  route("GET", "/weight-entries", "weight_entries", "read"),
  route("POST", "/weight-entries", "weight_entries", "write"),
  route("PATCH", "/weight-entries/:id", "weight_entries", "write"),
  route("DELETE", "/weight-entries/:id", "weight_entries", "write"),

  // T1.8
  route("GET", "/foods", "foods", "read"),
  route("POST", "/foods", "foods", "write"),
  route("GET", "/foods/recent", "diary_entries", "read"),
  route("GET", "/foods/by-barcode/:code", "foods", "read"),
  route("GET", "/foods/:id", "foods", "read"),
  route("PUT", "/foods/:id", "foods", "write"),
  route("DELETE", "/foods/:id", "foods", "write"),
  route("PUT", "/favorites/:foodId", "favorites", "write"),
  route("DELETE", "/favorites/:foodId", "favorites", "write"),

  // T1.10
  route("GET", "/days/:date", "diary_entries", "read"),
  route("POST", "/days/:date/copy", "diary_entries", "write"),
  route("POST", "/diary-entries", "diary_entries", "write"),
  route("POST", "/diary-entries/restore", "diary_entries", "write"),
  route("PATCH", "/diary-entries/:id", "diary_entries", "write"),
  route("DELETE", "/diary-entries/:id", "diary_entries", "write"),
  route("GET", "/meal-types", "meal_types", "read"),
  route("POST", "/meal-types", "meal_types", "write"),
  route("GET", "/meal-types/:mealTypeId/entries", "diary_entries", "read"),
  route("PATCH", "/meal-types/:id", "meal_types", "write"),
  route("DELETE", "/meal-types/:id", "meal_types", "write"),

  // Meals (T1.11).
  // T3.6: own exercises, exercise settings, routines and plans.
  route("GET", "/exercises", "exercises", "read"),
  route("POST", "/exercises", "exercises", "write"),
  route("GET", "/exercises/:id", "exercises", "read"),
  route("PUT", "/exercises/:id", "exercises", "write"),
  route("DELETE", "/exercises/:id", "exercises", "write"),
  route("GET", "/exercise-settings", "exercise_settings", "read"),
  route("PUT", "/exercise-settings/:ref", "exercise_settings", "write"),
  route("DELETE", "/exercise-settings/:ref", "exercise_settings", "write"),
  route("GET", "/routines", "routines", "read"),
  route("POST", "/routines", "routines", "write"),
  route("GET", "/routines/:id", "routines", "read"),
  route("PUT", "/routines/:id", "routines", "write"),
  route("DELETE", "/routines/:id", "routines", "write"),
  route("GET", "/training-plans", "training_plans", "read"),
  route("POST", "/training-plans", "training_plans", "write"),
  route("GET", "/training-plans/on/:date", "training_plans", "read"),
  route("GET", "/training-plans/:id", "training_plans", "read"),
  route("PUT", "/training-plans/:id", "training_plans", "write"),
  route("DELETE", "/training-plans/:id", "training_plans", "write"),
  // T3.7: workouts, and an exercise's history and records.
  route("GET", "/workouts", "workouts", "read"),
  route("GET", "/workouts/:id", "workouts", "read"),
  route("PUT", "/workouts/:id", "workouts", "write"),
  route("GET", "/exercise-history", "workout_sets", "read"),
  route("GET", "/exercise-history/:ref", "workout_sets", "read"),
  route("GET", "/exercise-history/:ref/records", "workout_sets", "read"),
  // T3.17: activities, files read and reviewed, and shoes.
  route("GET", "/activities", "activities", "read"),
  route("POST", "/activities", "activities", "write"),
  route("GET", "/activities/:id", "activities", "read"),
  route("PUT", "/activities/:id", "activities", "write"),
  route("DELETE", "/activities/:id", "activities", "write"),
  route("GET", "/activities/:id/track", "activities", "read"),
  route("POST", "/activities/:id/zones", "activities", "write"),
  route("GET", "/activity-files", "jobs", "read"),
  route("POST", "/activity-files", "jobs", "write"),
  route("GET", "/activity-files/:fileId", "jobs", "read"),
  route("GET", "/activity-files/:fileId/track", "jobs", "read"),
  route("POST", "/activity-files/:fileId/save", "activities", "write"),
  route("POST", "/activity-files/:fileId/remove", "jobs", "write"),
  route("POST", "/activity-files/:fileId/retry", "jobs", "write"),
  route("GET", "/shoes", "shoes", "read"),
  route("POST", "/shoes", "shoes", "write"),
  route("GET", "/shoes/:id", "shoes", "read"),
  route("PUT", "/shoes/:id", "shoes", "write"),
  route("DELETE", "/shoes/:id", "shoes", "write"),
  route("GET", "/shoes/:id/activities", "shoes", "read"),
  // T3.18: fitness tests and run programs.
  route("GET", "/fitness-tests", "fitness_tests", "read"),
  route("GET", "/fitness-tests/latest", "fitness_tests", "read"),
  route("POST", "/fitness-tests", "fitness_tests", "write"),
  route("GET", "/fitness-tests/:id", "fitness_tests", "read"),
  route("PUT", "/fitness-tests/:id", "fitness_tests", "write"),
  route("DELETE", "/fitness-tests/:id", "fitness_tests", "write"),
  route("GET", "/program-enrolments", "program_enrolments", "read"),
  route("POST", "/program-enrolments", "program_enrolments", "write"),
  route("GET", "/program-enrolments/:id", "program_enrolments", "read"),
  route("PUT", "/program-enrolments/:id", "program_enrolments", "write"),
  route("POST", "/program-enrolments/:id/stop", "program_enrolments", "write"),
  route("POST", "/program-enrolments/:id/repeat-week", "program_enrolments", "write"),
  route("POST", "/program-enrolments/:id/move-week", "program_enrolments", "write"),
  route("PUT", "/program-enrolments/:id/sessions/:session", "program_enrolments", "write"),
  route("DELETE", "/program-enrolments/:id/sessions/:session", "program_enrolments", "write"),
  // T3.32: alerts on a locked phone.
  route("GET", "/push-subscriptions", "push_subscriptions", "read"),
  route("PUT", "/push-subscriptions/:id", "push_subscriptions", "write"),
  route("DELETE", "/push-subscriptions/:id", "push_subscriptions", "write"),
  route("PUT", "/timer-alerts/:id", "timer_alerts", "write"),
  route("DELETE", "/timer-alerts/:id", "timer_alerts", "write"),
  // T3.5: the exercise catalog, read by every member and written by no route;
  // the import, for the owner and admins, a job of their own.
  route("GET", "/catalog/exercises", "catalog_exercises", "read"),
  route("GET", "/catalog/exercises/:id", "catalog_exercises", "read"),
  route("GET", "/catalog/images/:imageId", "catalog_exercises", "read"),
  route("GET", "/catalog/sources", "catalog_exercises", "read"),
  // T3.24: the install's map tiles file, nobody's (the owner's named
  // exception), read by every member on the catalog kind's read right.
  route("GET", "/map", "catalog_exercise_images", "read"),
  route("GET", "/map/tiles", "catalog_exercise_images", "read"),
  adminRoute("GET", "/map/file", "catalog_exercise_images", "read"),
  route("GET", "/weather", "activities", "read"),
  route("GET", "/weather/forecast", "activities", "read"),
  adminRoute("GET", "/catalog/imports", "jobs", "read"),
  adminRoute("POST", "/catalog/imports", "jobs", "write"),
  adminRoute("GET", "/catalog/imports/:id", "jobs", "read"),
  adminRoute("POST", "/catalog/imports/:id/retry", "jobs", "write"),
  route("GET", "/meals", "meals", "read"),
  route("POST", "/meals", "meals", "write"),
  route("GET", "/meals/recent", "diary_entries", "read"),
  route("GET", "/meals/:id", "meals", "read"),
  route("PUT", "/meals/:id", "meals", "write"),
  route("DELETE", "/meals/:id", "meals", "write"),
  route("POST", "/meals/:id/log", "diary_entries", "write"),
  route("PUT", "/meal-favorites/:mealId", "meal_favorites", "write"),
  route("DELETE", "/meal-favorites/:mealId", "meal_favorites", "write"),

  // Goals (T1.14).
  route("GET", "/goal", "goal_sets", "read"),
  route("PUT", "/goal", "goal_sets", "write"),
  route("GET", "/day-goals/:date", "goal_sets", "read"),
  route("PUT", "/day-goals/:date", "goal_sets", "write"),
  route("DELETE", "/day-goals/:date", "goal_sets", "write"),
  route("GET", "/goal-presets", "goal_presets", "read"),
  route("PUT", "/goal-presets/:presetId", "goal_presets", "write"),
  route("DELETE", "/goal-presets/:presetId", "goal_presets", "write"),
  route("GET", "/weekly-plan", "weekly_goal_plans", "read"),
  route("PUT", "/weekly-plan", "weekly_goal_plans", "write"),
  route("GET", "/calculation-settings", "calculation_settings", "read"),
  route("PUT", "/calculation-settings", "calculation_settings", "write"),
  route("GET", "/custom-nutrients", "custom_nutrients", "read"),
  route("POST", "/custom-nutrients", "custom_nutrients", "write"),
  route("PATCH", "/custom-nutrients/:id", "custom_nutrients", "write"),
  route("DELETE", "/custom-nutrients/:id", "custom_nutrients", "write"),

  // Water containers (T1.12).
  route("GET", "/water-containers", "water_containers", "read"),
  route("POST", "/water-containers", "water_containers", "write"),
  route("PATCH", "/water-containers/:id", "water_containers", "write"),
  route("DELETE", "/water-containers/:id", "water_containers", "write"),

  // Jobs (T2.3): the member's own, to list, read and cancel.
  route("GET", "/jobs", "jobs", "read"),
  route("GET", "/jobs/:id", "jobs", "read"),
  route("POST", "/jobs/:id/cancel", "jobs", "write"),
  // T2.14: importing, an import job and its undo.
  route("GET", "/imports", "jobs", "read"),
  route("POST", "/imports", "jobs", "write"),
  route("GET", "/imports/:id", "jobs", "read"),
  route("POST", "/imports/:id/mapping", "jobs", "write"),
  route("POST", "/imports/:id/exercises", "jobs", "write"),
  route("POST", "/imports/:id/start", "jobs", "write"),
  route("POST", "/imports/:id/cancel", "jobs", "write"),
  route("POST", "/imports/:id/retry", "jobs", "write"),
  route("POST", "/imports/:id/undo", "jobs", "write"),
  route("GET", "/imports/:id/bad-rows", "jobs", "read"),
  // T2.17: the whole-profile export, a job of the member's own.
  route("GET", "/exports", "jobs", "read"),
  route("POST", "/exports", "jobs", "write"),
  route("GET", "/exports/:exportId", "jobs", "read"),
  route("GET", "/exports/:exportId/file", "jobs", "read"),
  route("DELETE", "/exports/:exportId", "jobs", "write"),

  route("GET", "/measurement-categories", "measurement_categories", "read"),
  route("POST", "/measurement-categories", "measurement_categories", "write"),
  route("GET", "/measurement-categories/:id/readings", "measurement_categories", "read"),
  route("PATCH", "/measurement-categories/:id", "measurement_categories", "write"),
  route("DELETE", "/measurement-categories/:id", "measurement_categories", "write"),
  route("GET", "/measurements", "measurements", "read"),
  route("POST", "/measurements", "measurements", "write"),
  route("POST", "/measurements/days/:date", "measurements", "write"),
  route("PATCH", "/measurements/:id", "measurements", "write"),
  route("DELETE", "/measurements/:id", "measurements", "write"),
  route("GET", "/check-in/:date", "measurements", "read"),

  route("GET", "/fasts", "fasts", "read"),
  route("POST", "/fasts", "fasts", "write"),
  route("PATCH", "/fasts/:id", "fasts", "write"),
  route("DELETE", "/fasts/:id", "fasts", "write"),
  route("GET", "/mood-entries", "mood_entries", "read"),
  route("POST", "/mood-entries", "mood_entries", "write"),
  route("PATCH", "/mood-entries/:id", "mood_entries", "write"),
  route("DELETE", "/mood-entries/:id", "mood_entries", "write"),
  route("GET", "/mindful-sessions", "mindful_sessions", "read"),
  route("POST", "/mindful-sessions", "mindful_sessions", "write"),
  route("PATCH", "/mindful-sessions/:id", "mindful_sessions", "write"),
  route("DELETE", "/mindful-sessions/:id", "mindful_sessions", "write"),
  route("GET", "/sleep-sessions", "sleep_sessions", "read"),
  route("POST", "/sleep-sessions", "sleep_sessions", "write"),
  route("PATCH", "/sleep-sessions/:id", "sleep_sessions", "write"),
  route("DELETE", "/sleep-sessions/:id", "sleep_sessions", "write"),
  route("GET", "/progress-photos", "progress_photos", "read"),
  route("POST", "/progress-photos", "progress_photos", "write"),
  route("GET", "/progress-photos/:id", "progress_photos", "read"),
  route("POST", "/progress-photos/:id/copies", "progress_photos", "write"),
  route("GET", "/progress-photos/:id/image", "progress_photos", "read"),
  route("DELETE", "/progress-photos/:id", "progress_photos", "write"),
  // T2.8: Trends, a route a section and its CSV download, each reading the member's own rows.
  route("GET", "/trends", "diary_entries", "read"),
  route("GET", "/trends/energy", "diary_entries", "read"),
  route("GET", "/trends/nutrients", "diary_entries", "read"),
  route("GET", "/trends/water", "water_entries", "read"),
  route("GET", "/trends/weight", "weight_entries", "read"),
  route("GET", "/trends/measurements", "measurements", "read"),
  route("GET", "/trends/sleep", "sleep_sessions", "read"),
  route("GET", "/trends/mood", "mood_entries", "read"),
  route("GET", "/trends/fasting", "fasts", "read"),
  route("GET", "/trends/mindfulness", "mindful_sessions", "read"),
  route("GET", "/trends/energy/csv", "diary_entries", "read"),
  route("GET", "/trends/nutrients/csv", "diary_entries", "read"),
  route("GET", "/trends/water/csv", "water_entries", "read"),
  route("GET", "/trends/weight/csv", "weight_entries", "read"),
  route("GET", "/trends/measurements/csv", "measurements", "read"),
  route("GET", "/trends/sleep/csv", "sleep_sessions", "read"),
  route("GET", "/trends/mood/csv", "mood_entries", "read"),
  route("GET", "/trends/fasting/csv", "fasts", "read"),
  route("GET", "/trends/mindfulness/csv", "mindful_sessions", "read"),
  route("GET", "/trends/training-days", "workouts", "read"),
  route("GET", "/trends/strength", "workouts", "read"),
  route("GET", "/trends/distance", "activities", "read"),
  route("GET", "/trends/zones", "activities", "read"),
  route("GET", "/trends/training-days/csv", "workouts", "read"),
  route("GET", "/trends/strength/csv", "workouts", "read"),
  route("GET", "/trends/distance/csv", "activities", "read"),
  route("GET", "/trends/zones/csv", "activities", "read"),
];
