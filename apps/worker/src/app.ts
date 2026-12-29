import type { HealthResponse } from "@fitnessflare/schema";
import { type Context, Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { authFor } from "./auth";
import {
  readOnlyReads,
  requireActor,
  sameOriginWrites,
  signInRateLimit,
  signUpNeedsInvitation,
} from "./auth/middleware";
import type { AppEnv } from "./auth/types";
import { ContentMismatch, Forbidden, IdempotencyKeyReused, NotFound } from "./data";
import { errorBody, noStore } from "./http";
import { activityFileRoutes, activityRoutes, shoeRoutes } from "./routes/activities";
import { adminRoutes } from "./routes/admin";
import { assetRoutes } from "./routes/assets";
import { catalogRoutes } from "./routes/catalog";
import { fastRoutes, mindfulRoutes, moodRoutes, sleepRoutes } from "./routes/checkin";
import { dayRoutes, diaryEntryRoutes, mealTypeRoutes } from "./routes/diary";
import { exportRoutes } from "./routes/exports";
import { fitnessTestRoutes, programRoutes } from "./routes/fitness";
import { favouriteRoutes, foodRoutes } from "./routes/foods";
import {
  calculationRoutes,
  customNutrientRoutes,
  dayGoalRoutes,
  goalRoutes,
  presetRoutes,
  weeklyPlanRoutes,
} from "./routes/goals";
import { importMappingRoutes, importRoutes } from "./routes/imports";
import { installRoutes } from "./routes/install";
import { invitationLookupRoutes } from "./routes/invitations";
import { jobRoutes } from "./routes/jobs";
import { mapRoutes } from "./routes/map";
import { meRoutes } from "./routes/me";
import { mealFavouriteRoutes, mealRoutes } from "./routes/meals";
import { checkInRoutes, measurementCategoryRoutes, measurementRoutes } from "./routes/measurements";
import { photoRoutes } from "./routes/photos";
import { profileRoutes, settingsRoutes, weightRoutes } from "./routes/profile";
import { openProfileScope } from "./routes/profiles";
import { providerRoutes } from "./routes/providers";
import { pushSubscriptionRoutes, timerAlertRoutes } from "./routes/push";
import {
  exerciseRoutes,
  exerciseSettingsRoutes,
  routineRoutes,
  trainingPlanRoutes,
} from "./routes/training";
import { trendRoutes } from "./routes/trends";
import { waterContainerRoutes, waterRoutes } from "./routes/water";
import { weatherRoutes } from "./routes/weather";
import { exerciseHistoryRoutes, workoutRoutes } from "./routes/workouts";

/**
 * Routes see the Worker's bindings without the D1 binding: `c.env.DB` does not
 * compile here. The database reaches routes only as `c.env.database`, a token
 * that functions in data/ accept (implementation plan §4.6). The actor is on
 * the context, set by `requireActor`.
 */
export type { AppEnv } from "./auth/types";

/**
 * Builds the Worker's app. Every route is mounted here, under `/api/v1`, and
 * the order of the middleware in front of them is fixed here too.
 *
 * Without a session: health; the sign-in library's own routes, behind the
 * rate limit and the same-origin check; the invitation lookup, behind the
 * rate limit; and whether the install is empty. Everything registered after `requireActor` has an actor on its
 * context, and its writes then pass the same-origin check (§4.5). Under
 * `/profiles/:profileId/` the profile is then opened, before any body is
 * parsed, so a profile the caller may not open is 404 whatever else is wrong.
 * Then a write with a read-only credential is refused, on every route, and
 * every route under a profile starts with `profileRoute()`.
 */
export function createApp() {
  const v1 = new Hono<AppEnv>()
    // No answer under /api/v1 is kept on the way (T1.23).
    .use(noStore)
    .get("/health", (c) => {
      const body: HealthResponse = { status: "ok" };
      return c.json(body);
    })
    .use("/auth/*", signInRateLimit, sameOriginWrites)
    // The sign-in library answers everything under /api/v1/auth itself. A
    // sign-up is checked first, or the library would say whether an address is a member's.
    .post("/auth/sign-up/email", signUpNeedsInvitation, signIn)
    .get("/auth/*", signIn)
    .post("/auth/*", signIn)
    .use("/invitations/*", signInRateLimit)
    .route("/invitations", invitationLookupRoutes)
    .route("/install", installRoutes)
    // Middleware covers the routes registered after it: everything below has an actor.
    .use(requireActor)
    .use(sameOriginWrites)
    // A profile the caller may not open answers 404 before anything else.
    .use("/profiles/:profileId/*", openProfileScope)
    // A read-only credential writes nothing, whichever route it reaches.
    .use(readOnlyReads)
    .route("/me", meRoutes)
    .route("/admin", adminRoutes)
    .route("/providers", providerRoutes)
    .route("/import-mappings", importMappingRoutes)
    .route("/profiles/:profileId/water-entries", waterRoutes)
    .route("/profiles/:profileId/water-containers", waterContainerRoutes)
    .route("/profiles/:profileId/goal", goalRoutes)
    .route("/profiles/:profileId/day-goals", dayGoalRoutes)
    .route("/profiles/:profileId/goal-presets", presetRoutes)
    .route("/profiles/:profileId/weekly-plan", weeklyPlanRoutes)
    .route("/profiles/:profileId/calculation-settings", calculationRoutes)
    .route("/profiles/:profileId/custom-nutrients", customNutrientRoutes)
    .route("/profiles/:profileId/assets", assetRoutes)
    .route("/profiles/:profileId/profile", profileRoutes)
    .route("/profiles/:profileId/settings", settingsRoutes)
    .route("/profiles/:profileId/weight-entries", weightRoutes)
    .route("/profiles/:profileId/foods", foodRoutes)
    .route("/profiles/:profileId/favorites", favouriteRoutes)
    .route("/profiles/:profileId/days", dayRoutes)
    .route("/profiles/:profileId/diary-entries", diaryEntryRoutes)
    .route("/profiles/:profileId/meal-types", mealTypeRoutes)
    .route("/profiles/:profileId/meals", mealRoutes)
    .route("/profiles/:profileId/meal-favorites", mealFavouriteRoutes)
    .route("/profiles/:profileId/jobs", jobRoutes)
    .route("/profiles/:profileId/imports", importRoutes)
    .route("/profiles/:profileId/exports", exportRoutes)
    .route("/profiles/:profileId/measurement-categories", measurementCategoryRoutes)
    .route("/profiles/:profileId/measurements", measurementRoutes)
    .route("/profiles/:profileId/check-in", checkInRoutes)
    .route("/profiles/:profileId/fasts", fastRoutes)
    .route("/profiles/:profileId/mood-entries", moodRoutes)
    .route("/profiles/:profileId/mindful-sessions", mindfulRoutes)
    .route("/profiles/:profileId/sleep-sessions", sleepRoutes)
    .route("/profiles/:profileId/progress-photos", photoRoutes)
    .route("/profiles/:profileId/trends", trendRoutes)
    .route("/profiles/:profileId/exercises", exerciseRoutes)
    .route("/profiles/:profileId/exercise-settings", exerciseSettingsRoutes)
    .route("/profiles/:profileId/routines", routineRoutes)
    .route("/profiles/:profileId/training-plans", trainingPlanRoutes)
    .route("/profiles/:profileId/workouts", workoutRoutes)
    .route("/profiles/:profileId/exercise-history", exerciseHistoryRoutes)
    .route("/profiles/:profileId/catalog", catalogRoutes)
    .route("/profiles/:profileId/activities", activityRoutes)
    .route("/profiles/:profileId/map", mapRoutes)
    .route("/profiles/:profileId/weather", weatherRoutes)
    .route("/profiles/:profileId/activity-files", activityFileRoutes)
    .route("/profiles/:profileId/shoes", shoeRoutes)
    .route("/profiles/:profileId/fitness-tests", fitnessTestRoutes)
    .route("/profiles/:profileId/program-enrolments", programRoutes)
    .route("/profiles/:profileId/push-subscriptions", pushSubscriptionRoutes)
    .route("/profiles/:profileId/timer-alerts", timerAlertRoutes);

  const app = new Hono<AppEnv>().route("/api/v1", v1);

  // Any other path under /api reaches the Worker (see run_worker_first in
  // wrangler.jsonc) and is answered here, never with the web app's page. Under
  // /api/v1 that is after the sign-in check: anonymous callers get 401.
  app.notFound((c) => c.json(errorBody("not_found", "Not found"), 404));

  app.onError((err, c) => {
    // A resource the caller may not see answers 404, never 403 (§3).
    if (err instanceof NotFound) return c.json(errorBody("not_found", "Not found"), 404);
    if (err instanceof Forbidden) return c.json(errorBody("forbidden", err.message), 403);
    if (err instanceof IdempotencyKeyReused) {
      return c.json(errorBody("idempotency_key_reused", err.message), 422);
    }
    if (err instanceof ContentMismatch) {
      return c.json(errorBody("content_mismatch", err.message), 422);
    }
    if (err instanceof HTTPException) {
      return c.json(errorBody("bad_request", err.message || "Bad request"), err.status);
    }
    console.error(err);
    return c.json(errorBody("internal_error", "Something went wrong"), 500);
  });

  return app;
}

export type AppType = ReturnType<typeof createApp>;

/** Hands a request to the sign-in library, built for this request. */
async function signIn(c: Context<AppEnv>): Promise<Response> {
  const library = authFor(c);
  if (library === null) {
    // Never run with a guessed address or secret. The deploy sets both.
    return c.json(errorBody("auth_not_configured", "Sign-in is not set up"), 503);
  }
  return library.auth.handler(c.req.raw);
}
