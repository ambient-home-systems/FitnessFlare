import {
  type CreateActivityTestRequest,
  CreateTestRequest,
  type EnrolmentResponse,
  type EnrolmentsResponse,
  Id,
  type LatestTestsResponse,
  MarkSessionRequest,
  MoveWeekRequest,
  type ProgramEnrolment,
  type ProgramInProgressBody,
  RepeatWeekRequest,
  resultFromActivity,
  SessionParam,
  StartProgramRequest,
  StopProgramRequest,
  type TestActivity,
  type TestResponse,
  TestsQuery,
  type TestsResponse,
  type Track,
  trackFromJson,
  UnmarkSessionQuery,
  UpdateEnrolmentRequest,
  UpdateTestRequest,
} from "@fitnessflare/schema";
import { type Context, Hono } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { gunzipText } from "../activityFiles";
import type { AppEnv } from "../auth/types";
import {
  activityTrackBytes,
  createFitnessTest,
  deleteFitnessTest,
  getActivity,
  getEnrolment,
  getFitnessTest,
  latestFitnessTests,
  listEnrolments,
  listFitnessTests,
  markSession,
  moveProgramWeek,
  type ProgramRefusal,
  repeatProgramWeek,
  type Scope,
  startProgram,
  stopProgram,
  type TestRefusal,
  unmarkSession,
  updateEnrolment,
  updateFitnessTest,
} from "../data";
import { errorBody, jsonBody, notFound, queryParams } from "../http";
import { profileRoute } from "./profiles";

// Fitness tests and run programs (T3.18, Phase 3 plan §9.6 and §9.7, feature
// spec §69 and §70), the member's alone, written with a connection.

const TEST_REFUSALS: Record<
  TestRefusal["refused"],
  { status: ContentfulStatusCode; message: string }
> = {
  day_ahead: { status: 422, message: "That day has not come yet" },
  invalid_result: { status: 422, message: "Check this number" },
  too_many: { status: 422, message: "This test has the most results there can be" },
  from_activity: {
    status: 422,
    message: "A result from an activity keeps the activity's day and number",
  },
};

const PROGRAM_REFUSALS: Record<
  ProgramRefusal["refused"],
  { status: ContentfulStatusCode; message: string }
> = {
  day_ahead: { status: 422, message: "That day has not come yet" },
  ended: { status: 409, message: "This program was stopped" },
  no_session: { status: 404, message: "Not found" },
  not_next: { status: 409, message: "The sessions before this one come first" },
  no_week: { status: 422, message: "This program has no such week to go to" },
  no_activity: { status: 422, message: "That activity is not one of yours" },
  activity_sport: { status: 422, message: "Only a run, a walk or a hike can do a session" },
  activity_used: { status: 409, message: "That activity already does another session" },
};

const refused = <R extends { refused: string }>(
  c: Context<AppEnv>,
  table: Record<string, { status: ContentfulStatusCode; message: string }>,
  refusal: R,
) => {
  const { status, message } = table[refusal.refused] ?? { status: 422, message: "Refused" };
  return c.json(errorBody(refusal.refused, message), status);
};

const idTaken = (c: Context<AppEnv>) =>
  c.json(errorBody("id_taken", "That ID is already in use"), 409);

/** Why an activity gives a test no result, as an error code (the shared `TestMiss`). */
const MISS_MESSAGES: Record<string, string> = {
  sport: "Only a run, a walk or a hike gives this test a result",
  too_short: "This activity is shorter than the test needs",
  not_five_km: "This activity is not 5 km",
  no_distance: "This activity has no distance to read",
  no_heart_rate: "This activity has no heart rate",
  not_from_activity: "This test comes from no activity",
};

/**
 * What an activity gives a test (feature spec §69), worked out here from its
 * summary and, for the running tests, its stored track. Null when the scope
 * cannot see the activity.
 */
async function fromActivity(
  scope: Scope,
  input: CreateActivityTestRequest,
): Promise<{ ok: true; value: number; localDate: string } | { ok: false; why: string } | null> {
  const activity = await getActivity(scope, input.activityId);
  if (activity === null) return null;
  let track: Track | null = null;
  if (input.kind !== "max_heart_rate" && activity.hasTrack) {
    const stored = await activityTrackBytes(scope, activity.id);
    if (stored !== null) track = trackFromJson(await gunzipText(stored.gzip));
  }
  const given: TestActivity = {
    sport: activity.sport,
    track,
    distanceM: activity.distanceM,
    movingS: activity.movingS,
    maxHr: activity.maxHr,
  };
  const result = resultFromActivity(input.kind, given);
  return result.ok
    ? { ok: true, value: result.value, localDate: activity.localDate }
    : { ok: false, why: result.why };
}

/** `/api/v1/profiles/:profileId/fitness-tests` */
export const fitnessTestRoutes = new Hono<AppEnv>()
  .get("/", profileRoute("fitness_tests", "read"), queryParams(TestsQuery), async (c) => {
    const body: TestsResponse = {
      results: await listFitnessTests(c.get("scope"), c.req.valid("query")),
    };
    return c.json(body);
  })
  .get("/latest", profileRoute("fitness_tests", "read"), async (c) => {
    const body: LatestTestsResponse = { latest: await latestFitnessTests(c.get("scope")) };
    return c.json(body);
  })
  .post("/", profileRoute("fitness_tests", "write"), jsonBody(CreateTestRequest), async (c) => {
    const scope = c.get("scope");
    const input = c.req.valid("json");
    let result: Awaited<ReturnType<typeof createFitnessTest>>;
    if ("activityId" in input) {
      const same = await getFitnessTest(scope, input.id);
      if (same) {
        const body: TestResponse = { result: same };
        return c.json(body);
      }
      const worked = await fromActivity(scope, input);
      if (worked === null) {
        return c.json(errorBody("no_activity", "That activity is not one of yours"), 422);
      }
      if (!worked.ok) {
        return c.json(errorBody(worked.why, MISS_MESSAGES[worked.why] ?? "No result"), 422);
      }
      result = await createFitnessTest(scope, { ...input, ...worked });
    } else {
      result = await createFitnessTest(scope, input);
    }
    if ("refused" in result) return refused(c, TEST_REFUSALS, result);
    if ("idTaken" in result) return idTaken(c);
    const body: TestResponse = { result: "created" in result ? result.created : result.existing };
    return c.json(body, "created" in result ? 201 : 200);
  })
  .get("/:id", profileRoute("fitness_tests", "read"), async (c) => {
    const id = c.req.param("id");
    const result = Id.safeParse(id).success ? await getFitnessTest(c.get("scope"), id) : null;
    if (result === null) return notFound(c);
    const body: TestResponse = { result };
    return c.json(body);
  })
  .put("/:id", profileRoute("fitness_tests", "write"), jsonBody(UpdateTestRequest), async (c) => {
    const id = c.req.param("id");
    if (!Id.safeParse(id).success) return notFound(c);
    const result = await updateFitnessTest(c.get("scope"), id, c.req.valid("json"));
    if (result === null) return notFound(c);
    if ("refused" in result) return refused(c, TEST_REFUSALS, result);
    if ("stale" in result) {
      const body: TestResponse = { result: result.stale };
      return c.json({ ...errorBody("version_conflict", "This result was changed"), ...body }, 409);
    }
    const body: TestResponse = { result: result.updated };
    return c.json(body);
  })
  .delete("/:id", profileRoute("fitness_tests", "write"), async (c) => {
    const id = c.req.param("id");
    if (Id.safeParse(id).success) await deleteFitnessTest(c.get("scope"), id);
    return c.body(null, 204);
  });

/** An enrolment's answer after a change, or what refused it. */
function changed(c: Context<AppEnv>, result: Awaited<ReturnType<typeof markSession>>) {
  if (result === null) return notFound(c);
  if ("refused" in result) return refused(c, PROGRAM_REFUSALS, result);
  if ("stale" in result) {
    const body: EnrolmentResponse = { enrolment: result.stale };
    return c.json({ ...errorBody("version_conflict", "This program was changed"), ...body }, 409);
  }
  const body: EnrolmentResponse = { enrolment: result.updated };
  return c.json(body);
}

const validId = (c: Context<AppEnv>) => Id.safeParse(c.req.param("id")).success;
const validSession = (c: Context<AppEnv>) => SessionParam.safeParse(c.req.param("session")).success;

/** `/api/v1/profiles/:profileId/program-enrolments` */
export const programRoutes = new Hono<AppEnv>()
  .get("/", profileRoute("program_enrolments", "read"), async (c) => {
    const body: EnrolmentsResponse = await listEnrolments(c.get("scope"));
    return c.json(body);
  })
  .post(
    "/",
    profileRoute("program_enrolments", "write"),
    jsonBody(StartProgramRequest),
    async (c) => {
      const result = await startProgram(c.get("scope"), c.req.valid("json"));
      if ("refused" in result) return refused(c, PROGRAM_REFUSALS, result);
      if ("inProgress" in result) {
        const body: ProgramInProgressBody = { current: result.inProgress };
        return c.json(
          { ...errorBody("program_in_progress", "Another program is in progress"), ...body },
          409,
        );
      }
      if ("idTaken" in result) return idTaken(c);
      const enrolment: ProgramEnrolment = "created" in result ? result.created : result.existing;
      const body: EnrolmentResponse = { enrolment };
      return c.json(body, "created" in result ? 201 : 200);
    },
  )
  .get("/:id", profileRoute("program_enrolments", "read"), async (c) => {
    const id = c.req.param("id");
    const enrolment = validId(c) ? await getEnrolment(c.get("scope"), id) : null;
    if (enrolment === null) return notFound(c);
    const body: EnrolmentResponse = { enrolment };
    return c.json(body);
  })
  .put(
    "/:id",
    profileRoute("program_enrolments", "write"),
    jsonBody(UpdateEnrolmentRequest),
    async (c) => {
      if (!validId(c)) return notFound(c);
      return changed(
        c,
        await updateEnrolment(c.get("scope"), c.req.param("id"), c.req.valid("json")),
      );
    },
  )
  .post(
    "/:id/stop",
    profileRoute("program_enrolments", "write"),
    jsonBody(StopProgramRequest),
    async (c) => {
      if (!validId(c)) return notFound(c);
      return changed(c, await stopProgram(c.get("scope"), c.req.param("id"), c.req.valid("json")));
    },
  )
  .post(
    "/:id/repeat-week",
    profileRoute("program_enrolments", "write"),
    jsonBody(RepeatWeekRequest),
    async (c) => {
      if (!validId(c)) return notFound(c);
      const { version } = c.req.valid("json");
      return changed(c, await repeatProgramWeek(c.get("scope"), c.req.param("id"), version));
    },
  )
  .post(
    "/:id/move-week",
    profileRoute("program_enrolments", "write"),
    jsonBody(MoveWeekRequest),
    async (c) => {
      if (!validId(c)) return notFound(c);
      return changed(
        c,
        await moveProgramWeek(c.get("scope"), c.req.param("id"), c.req.valid("json")),
      );
    },
  )
  .put(
    "/:id/sessions/:session",
    profileRoute("program_enrolments", "write"),
    jsonBody(MarkSessionRequest),
    async (c) => {
      if (!validId(c) || !validSession(c)) return notFound(c);
      return changed(
        c,
        await markSession(
          c.get("scope"),
          c.req.param("id"),
          c.req.param("session"),
          c.req.valid("json"),
        ),
      );
    },
  )
  .delete(
    "/:id/sessions/:session",
    profileRoute("program_enrolments", "write"),
    queryParams(UnmarkSessionQuery),
    async (c) => {
      if (!validId(c) || !validSession(c)) return notFound(c);
      const { version } = c.req.valid("query");
      return changed(
        c,
        await unmarkSession(c.get("scope"), c.req.param("id"), c.req.param("session"), version),
      );
    },
  );
