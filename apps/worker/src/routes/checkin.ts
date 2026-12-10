import {
  CheckInRangeQuery,
  CreateFastRequest,
  CreateMindfulSessionRequest,
  CreateMoodEntryRequest,
  CreateSleepSessionRequest,
  type FastResponse,
  type FastsResponse,
  Id,
  type MindfulSessionResponse,
  type MindfulSessionsResponse,
  type MoodEntriesResponse,
  type MoodEntryResponse,
  type SleepSessionResponse,
  type SleepSessionsResponse,
  UpdateFastRequest,
  UpdateMindfulSessionRequest,
  UpdateMoodEntryRequest,
  UpdateSleepSessionRequest,
} from "@fitnessflare/schema";
import type { Context } from "hono";
import { Hono } from "hono";
import type { AppEnv } from "../auth/types";
import {
  type CheckInRefusal,
  createFast,
  createMindfulSession,
  createMoodEntry,
  createSleepSession,
  deleteFast,
  deleteMindfulSession,
  deleteMoodEntry,
  deleteSleepSession,
  listFasts,
  listMindfulSessions,
  listMoodEntries,
  listSleepSessions,
  updateFast,
  updateMindfulSession,
  updateMoodEntry,
  updateSleepSession,
} from "../data";
import { errorBody, jsonBody, notFound, queryParams } from "../http";
import { profileRoute } from "./profiles";

// Fasts, mood, mindfulness and sleep (T2.6, Phase 2 plan §6.3 to §6.5,
// feature spec §24 to §27), each the member's own. A create takes the
// client's ID and answers 201, or 200 for an ID sent again; a deleted row's ID
// sent again puts it back (Undo, feature spec §18.1).

const REFUSALS: Record<CheckInRefusal["refused"], { status: 422; message: string }> = {
  day_ahead: { status: 422, message: "That day has not come yet" },
  in_future: { status: 422, message: "That time has not come yet" },
  wrong_day: { status: 422, message: "That time is not on that day" },
  day_full: { status: 422, message: "That day has as many of these as it can hold" },
  fasting_not_offered: { status: 422, message: "Fasting opens when you turn 18" },
  invalid_fast: { status: 422, message: "Check this fast's times" },
  invalid_sleep: { status: 422, message: "Check this sleep's times" },
  empty_entry: {
    status: 422,
    message: "An entry needs a mood, an energy level, a tag or a note",
  },
};

function refuse(c: Context, refusal: CheckInRefusal) {
  const { status, message } = REFUSALS[refusal.refused];
  return c.json(errorBody(refusal.refused, message, refusal.issues), status);
}

const idTaken = (c: Context) => c.json(errorBody("id_taken", "That ID is already in use"), 409);

/** `/api/v1/profiles/:profileId/fasts`: one open at a time, not offered under 18. */
export const fastRoutes = new Hono<AppEnv>()
  .get("/", profileRoute("fasts", "read"), queryParams(CheckInRangeQuery), async (c) => {
    const { from, to } = c.req.valid("query");
    const body: FastsResponse = { fasts: await listFasts(c.get("scope"), from, to) };
    return c.json(body);
  })
  .post("/", profileRoute("fasts", "write"), jsonBody(CreateFastRequest), async (c) => {
    const result = await createFast(c.get("scope"), c.req.valid("json"));
    if ("refused" in result) return refuse(c, result);
    if ("idTaken" in result) return idTaken(c);
    if ("open" in result) {
      const body: FastResponse = { fast: result.open };
      return c.json({ ...errorBody("fast_open", "A fast is already under way"), ...body }, 409);
    }
    const body: FastResponse = { fast: "created" in result ? result.created : result.existing };
    return c.json(body, "created" in result ? 201 : 200);
  })
  .patch("/:id", profileRoute("fasts", "write"), jsonBody(UpdateFastRequest), async (c) => {
    const id = c.req.param("id");
    if (!Id.safeParse(id).success) return notFound(c);
    const result = await updateFast(c.get("scope"), id, c.req.valid("json"));
    if (result === null) return notFound(c);
    if ("refused" in result) return refuse(c, result);
    if ("open" in result) {
      const body: FastResponse = { fast: result.open };
      return c.json({ ...errorBody("fast_open", "A fast is already under way"), ...body }, 409);
    }
    if ("stale" in result) {
      const body: FastResponse = { fast: result.stale };
      return c.json({ ...errorBody("version_conflict", "This fast was changed"), ...body }, 409);
    }
    const body: FastResponse = { fast: result.updated };
    return c.json(body);
  })
  .delete("/:id", profileRoute("fasts", "write"), async (c) => {
    const id = c.req.param("id");
    if (Id.safeParse(id).success) await deleteFast(c.get("scope"), id);
    return c.body(null, 204);
  });

/** `/api/v1/profiles/:profileId/mood-entries`. */
export const moodRoutes = new Hono<AppEnv>()
  .get("/", profileRoute("mood_entries", "read"), queryParams(CheckInRangeQuery), async (c) => {
    const { from, to } = c.req.valid("query");
    const body: MoodEntriesResponse = {
      entries: await listMoodEntries(c.get("scope"), from, to),
    };
    return c.json(body);
  })
  .post("/", profileRoute("mood_entries", "write"), jsonBody(CreateMoodEntryRequest), async (c) => {
    const result = await createMoodEntry(c.get("scope"), c.req.valid("json"));
    if ("refused" in result) return refuse(c, result);
    if ("idTaken" in result) return idTaken(c);
    const body: MoodEntryResponse = {
      entry: "created" in result ? result.created : result.existing,
    };
    return c.json(body, "created" in result ? 201 : 200);
  })
  .patch(
    "/:id",
    profileRoute("mood_entries", "write"),
    jsonBody(UpdateMoodEntryRequest),
    async (c) => {
      const id = c.req.param("id");
      if (!Id.safeParse(id).success) return notFound(c);
      const result = await updateMoodEntry(c.get("scope"), id, c.req.valid("json"));
      if (result === null) return notFound(c);
      if ("refused" in result) return refuse(c, result);
      if ("stale" in result) {
        const body: MoodEntryResponse = { entry: result.stale };
        return c.json({ ...errorBody("version_conflict", "This entry was changed"), ...body }, 409);
      }
      const body: MoodEntryResponse = { entry: result.updated };
      return c.json(body);
    },
  )
  .delete("/:id", profileRoute("mood_entries", "write"), async (c) => {
    const id = c.req.param("id");
    if (Id.safeParse(id).success) await deleteMoodEntry(c.get("scope"), id);
    return c.body(null, 204);
  });

/** `/api/v1/profiles/:profileId/mindful-sessions`. */
export const mindfulRoutes = new Hono<AppEnv>()
  .get("/", profileRoute("mindful_sessions", "read"), queryParams(CheckInRangeQuery), async (c) => {
    const { from, to } = c.req.valid("query");
    const body: MindfulSessionsResponse = {
      sessions: await listMindfulSessions(c.get("scope"), from, to),
    };
    return c.json(body);
  })
  .post(
    "/",
    profileRoute("mindful_sessions", "write"),
    jsonBody(CreateMindfulSessionRequest),
    async (c) => {
      const result = await createMindfulSession(c.get("scope"), c.req.valid("json"));
      if ("refused" in result) return refuse(c, result);
      if ("idTaken" in result) return idTaken(c);
      const body: MindfulSessionResponse = {
        session: "created" in result ? result.created : result.existing,
      };
      return c.json(body, "created" in result ? 201 : 200);
    },
  )
  .patch(
    "/:id",
    profileRoute("mindful_sessions", "write"),
    jsonBody(UpdateMindfulSessionRequest),
    async (c) => {
      const id = c.req.param("id");
      if (!Id.safeParse(id).success) return notFound(c);
      const result = await updateMindfulSession(c.get("scope"), id, c.req.valid("json"));
      if (result === null) return notFound(c);
      if ("refused" in result) return refuse(c, result);
      if ("stale" in result) {
        const body: MindfulSessionResponse = { session: result.stale };
        return c.json(
          { ...errorBody("version_conflict", "This session was changed"), ...body },
          409,
        );
      }
      const body: MindfulSessionResponse = { session: result.updated };
      return c.json(body);
    },
  )
  .delete("/:id", profileRoute("mindful_sessions", "write"), async (c) => {
    const id = c.req.param("id");
    if (Id.safeParse(id).success) await deleteMindfulSession(c.get("scope"), id);
    return c.body(null, 204);
  });

/** `/api/v1/profiles/:profileId/sleep-sessions`: listed on the day the member woke. */
export const sleepRoutes = new Hono<AppEnv>()
  .get("/", profileRoute("sleep_sessions", "read"), queryParams(CheckInRangeQuery), async (c) => {
    const { from, to } = c.req.valid("query");
    const body: SleepSessionsResponse = {
      sessions: await listSleepSessions(c.get("scope"), from, to),
    };
    return c.json(body);
  })
  .post(
    "/",
    profileRoute("sleep_sessions", "write"),
    jsonBody(CreateSleepSessionRequest),
    async (c) => {
      const result = await createSleepSession(c.get("scope"), c.req.valid("json"));
      if ("refused" in result) return refuse(c, result);
      if ("idTaken" in result) return idTaken(c);
      const body: SleepSessionResponse = {
        session: "created" in result ? result.created : result.existing,
      };
      return c.json(body, "created" in result ? 201 : 200);
    },
  )
  .patch(
    "/:id",
    profileRoute("sleep_sessions", "write"),
    jsonBody(UpdateSleepSessionRequest),
    async (c) => {
      const id = c.req.param("id");
      if (!Id.safeParse(id).success) return notFound(c);
      const result = await updateSleepSession(c.get("scope"), id, c.req.valid("json"));
      if (result === null) return notFound(c);
      if ("refused" in result) return refuse(c, result);
      if ("stale" in result) {
        const body: SleepSessionResponse = { session: result.stale };
        return c.json(
          { ...errorBody("version_conflict", "This session was changed"), ...body },
          409,
        );
      }
      const body: SleepSessionResponse = { session: result.updated };
      return c.json(body);
    },
  )
  .delete("/:id", profileRoute("sleep_sessions", "write"), async (c) => {
    const id = c.req.param("id");
    if (Id.safeParse(id).success) await deleteSleepSession(c.get("scope"), id);
    return c.body(null, 204);
  });
