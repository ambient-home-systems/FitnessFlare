import {
  CreateWaterEntryRequest,
  Id,
  UpdateWaterEntryRequest,
  WaterEntriesQuery,
  type WaterEntriesResponse,
  type WaterEntryResponse,
} from "@fitnessflare/schema";
import { Hono } from "hono";
import type { AppEnv } from "../auth/types";
import { createWaterEntry, deleteWaterEntry, listWaterEntries, updateWaterEntry } from "../data";
import { errorBody, jsonBody, notFound, queryParams } from "../http";
import { profileRoute } from "./profiles";

/**
 * `/api/v1/profiles/:profileId/water-entries` (T0.8). No screen yet: it is
 * here so that the permission matrix has a family-written table from the
 * start. Containers arrive with T1.12.
 */
export const waterRoutes = new Hono<AppEnv>()
  .get("/", profileRoute("water_entries", "read"), queryParams(WaterEntriesQuery), async (c) => {
    const { date } = c.req.valid("query");
    const body: WaterEntriesResponse = { entries: await listWaterEntries(c.get("scope"), date) };
    return c.json(body);
  })
  .post(
    "/",
    profileRoute("water_entries", "write"),
    jsonBody(CreateWaterEntryRequest),
    async (c) => {
      const result = await createWaterEntry(c.get("scope"), c.req.valid("json"));
      if ("idTaken" in result) {
        return c.json(errorBody("id_taken", "That ID is already in use"), 409);
      }
      if ("created" in result) {
        const body: WaterEntryResponse = { entry: result.created };
        return c.json(body, 201);
      }
      const body: WaterEntryResponse = { entry: result.existing };
      return c.json(body, 200);
    },
  )
  .patch(
    "/:id",
    profileRoute("water_entries", "write"),
    jsonBody(UpdateWaterEntryRequest),
    async (c) => {
      const id = c.req.param("id");
      if (!Id.safeParse(id).success) return notFound(c);
      const { version, localDate, amountMl } = c.req.valid("json");
      const result = await updateWaterEntry(c.get("scope"), id, version, { localDate, amountMl });
      if (result === null) return notFound(c);
      if ("stale" in result) {
        const body: WaterEntryResponse = { entry: result.stale };
        return c.json({ ...errorBody("version_conflict", "This entry was changed"), ...body }, 409);
      }
      const body: WaterEntryResponse = { entry: result.updated };
      return c.json(body);
    },
  )
  .delete("/:id", profileRoute("water_entries", "write"), async (c) => {
    const id = c.req.param("id");
    if (Id.safeParse(id).success) await deleteWaterEntry(c.get("scope"), id);
    return c.body(null, 204);
  });
