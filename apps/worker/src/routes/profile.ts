import {
  CreateWeightEntryRequest,
  Id,
  LocalDate,
  newId,
  type ProfileResponse,
  PutProfileRequest,
  PutSettingsRequest,
  type SettingsResponse,
  UpdateWeightEntryRequest,
  WeightEntriesQuery,
  type WeightEntriesResponse,
  type WeightEntryResponse,
} from "@fitnessflare/schema";
import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../auth/types";
import {
  deleteWeightEntry,
  getSettings,
  listWeightEntries,
  profileOn,
  putProfile,
  putSettings,
  saveWeightEntry,
  updateWeightEntry,
} from "../data";
import { errorBody, jsonBody, notFound, queryParams } from "../http";
import { profileRoute } from "./profiles";

// The member's profile, settings and weight (T1.7), each the member's own.

const DayQuery = z.object({ date: LocalDate }).strict();

/** `/api/v1/profiles/:profileId/profile`: the profile in force on the client's today, and saving it. */
export const profileRoutes = new Hono<AppEnv>()
  .get("/", profileRoute("profiles", "read"), queryParams(DayQuery), async (c) => {
    const body: ProfileResponse = {
      profile: await profileOn(c.get("scope"), c.req.valid("query").date),
    };
    return c.json(body);
  })
  .put("/", profileRoute("profiles", "write"), jsonBody(PutProfileRequest), async (c) => {
    const result = await putProfile(c.get("scope"), c.req.valid("json"));
    if (result === null) return notFound(c);
    if ("idTaken" in result) return c.json(errorBody("id_taken", "That ID is already in use"), 409);
    if ("stale" in result) {
      const body: ProfileResponse = { profile: result.stale };
      return c.json({ ...errorBody("version_conflict", "Your profile was changed"), ...body }, 409);
    }
    const profile =
      "created" in result ? result.created : "updated" in result ? result.updated : result.existing;
    const body: ProfileResponse = { profile };
    return c.json(body, "created" in result ? 201 : 200);
  });

/** `/api/v1/profiles/:profileId/settings`: the member's settings, checked against the shared schema. */
export const settingsRoutes = new Hono<AppEnv>()
  .get("/", profileRoute("member_settings", "read"), async (c) => {
    const { settings, version } = await getSettings(c.get("scope"));
    const body: SettingsResponse = { settings, version };
    return c.json(body);
  })
  .put("/", profileRoute("member_settings", "write"), jsonBody(PutSettingsRequest), async (c) => {
    const { version, settings } = c.req.valid("json");
    const result = await putSettings(c.get("scope"), version, settings, newId());
    if ("stale" in result) {
      const body: SettingsResponse = {
        settings: result.stale.settings,
        version: result.stale.version,
      };
      return c.json(
        { ...errorBody("version_conflict", "Your settings were changed"), ...body },
        409,
      );
    }
    const body: SettingsResponse = {
      settings: result.saved.settings,
      version: result.saved.version,
    };
    return c.json(body);
  });

/** `/api/v1/profiles/:profileId/weight-entries`: one weight a day; saving again replaces it. */
export const weightRoutes = new Hono<AppEnv>()
  .get("/", profileRoute("weight_entries", "read"), queryParams(WeightEntriesQuery), async (c) => {
    const { from, to } = c.req.valid("query");
    const body: WeightEntriesResponse = {
      entries: await listWeightEntries(c.get("scope"), from, to),
    };
    return c.json(body);
  })
  .post(
    "/",
    profileRoute("weight_entries", "write"),
    jsonBody(CreateWeightEntryRequest),
    async (c) => {
      const result = await saveWeightEntry(c.get("scope"), c.req.valid("json"));
      if ("ahead" in result) {
        return c.json(errorBody("day_ahead", "That day has not come yet"), 422);
      }
      if ("idTaken" in result)
        return c.json(errorBody("id_taken", "That ID is already in use"), 409);
      const body: WeightEntryResponse = {
        entry: "created" in result ? result.created : result.existing,
      };
      return c.json(body, "created" in result ? 201 : 200);
    },
  )
  .patch(
    "/:id",
    profileRoute("weight_entries", "write"),
    jsonBody(UpdateWeightEntryRequest),
    async (c) => {
      const id = c.req.param("id");
      if (!Id.safeParse(id).success) return notFound(c);
      const { version, weightKg } = c.req.valid("json");
      const result = await updateWeightEntry(c.get("scope"), id, version, weightKg);
      if (result === null) return notFound(c);
      if ("stale" in result) {
        const body: WeightEntryResponse = { entry: result.stale };
        return c.json(
          { ...errorBody("version_conflict", "This weight was changed"), ...body },
          409,
        );
      }
      const body: WeightEntryResponse = { entry: result.updated };
      return c.json(body);
    },
  )
  .delete("/:id", profileRoute("weight_entries", "write"), async (c) => {
    const id = c.req.param("id");
    if (Id.safeParse(id).success) await deleteWeightEntry(c.get("scope"), id);
    return c.body(null, 204);
  });
