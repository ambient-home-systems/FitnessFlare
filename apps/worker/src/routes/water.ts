import {
  CreateWaterContainerRequest,
  CreateWaterEntryRequest,
  Id,
  UpdateWaterContainerRequest,
  UpdateWaterEntryRequest,
  type WaterContainerResponse,
  type WaterContainersResponse,
  WaterEntriesQuery,
  type WaterEntriesResponse,
  type WaterEntryResponse,
} from "@fitnessflare/schema";
import { Hono } from "hono";
import type { AppEnv } from "../auth/types";
import {
  createWaterContainer,
  createWaterEntry,
  deleteWaterContainer,
  deleteWaterEntry,
  listWaterContainers,
  listWaterEntries,
  updateWaterContainer,
  updateWaterEntry,
} from "../data";
import { errorBody, jsonBody, notFound, queryParams } from "../http";
import { profileRoute } from "./profiles";

/**
 * `/api/v1/profiles/:profileId/water-entries` (T0.8, T1.12). An entry is
 * logged as an amount or as one of a container; a container's share is
 * applied once, here, and stored.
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
      if ("noContainer" in result) {
        return c.json(errorBody("no_container", "That container is not yours"), 422);
      }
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

/** `/api/v1/profiles/:profileId/water-containers` (T1.12, feature spec §13.5). */
export const waterContainerRoutes = new Hono<AppEnv>()
  .get("/", profileRoute("water_containers", "read"), async (c) => {
    const body: WaterContainersResponse = {
      containers: await listWaterContainers(c.get("scope")),
    };
    return c.json(body);
  })
  .post(
    "/",
    profileRoute("water_containers", "write"),
    jsonBody(CreateWaterContainerRequest),
    async (c) => {
      const result = await createWaterContainer(c.get("scope"), c.req.valid("json"));
      if ("tooMany" in result) {
        return c.json(errorBody("too_many", "You have the most containers there can be"), 422);
      }
      if ("idTaken" in result) {
        return c.json(errorBody("id_taken", "That ID is already in use"), 409);
      }
      const body: WaterContainerResponse = {
        container: "created" in result ? result.created : result.existing,
      };
      return c.json(body, "created" in result ? 201 : 200);
    },
  )
  .patch(
    "/:id",
    profileRoute("water_containers", "write"),
    jsonBody(UpdateWaterContainerRequest),
    async (c) => {
      const id = c.req.param("id");
      if (!Id.safeParse(id).success) return notFound(c);
      const result = await updateWaterContainer(c.get("scope"), id, c.req.valid("json"));
      if (result === null) return notFound(c);
      if ("stale" in result) {
        const body: WaterContainerResponse = { container: result.stale };
        return c.json(
          { ...errorBody("version_conflict", "This container was changed"), ...body },
          409,
        );
      }
      const body: WaterContainerResponse = { container: result.updated };
      return c.json(body);
    },
  )
  .delete("/:id", profileRoute("water_containers", "write"), async (c) => {
    const id = c.req.param("id");
    if (Id.safeParse(id).success) await deleteWaterContainer(c.get("scope"), id);
    return c.body(null, 204);
  });
