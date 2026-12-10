import {
  type CheckInDayResponse,
  CreateMeasurementCategoryRequest,
  CreateMeasurementRequest,
  Id,
  LocalDate,
  type MeasurementCategoriesResponse,
  type MeasurementCategoryResponse,
  type MeasurementResponse,
  MeasurementsQuery,
  type MeasurementsResponse,
  SaveMeasurementDayRequest,
  UpdateMeasurementCategoryRequest,
  UpdateMeasurementRequest,
} from "@fitnessflare/schema";
import type { Context } from "hono";
import { Hono } from "hono";
import type { AppEnv } from "../auth/types";
import {
  checkInDay,
  countCategoryReadings,
  createCategory,
  createMeasurement,
  deleteCategory,
  deleteMeasurement,
  getCategory,
  listCategories,
  listMeasurements,
  type MeasurementRefusal,
  saveMeasurementDay,
  updateCategory,
  updateMeasurement,
} from "../data";
import { errorBody, jsonBody, notFound, queryParams } from "../http";
import { profileRoute } from "./profiles";

// Measurements and a day of Check-in (T2.5, Phase 2 plan §5 and §6.1, feature
// spec §22 and §29.2), each the member's own.

const REFUSALS: Record<MeasurementRefusal["refused"], { status: 409 | 422; message: string }> = {
  day_ahead: { status: 422, message: "That day has not come yet" },
  unknown_category: { status: 422, message: "That category is not one of yours" },
  category_archived: { status: 422, message: "That category is archived" },
  invalid_reading: { status: 422, message: "Check this reading" },
  estimate_not_offered: {
    status: 422,
    message: "A body fat estimate is for adults, with a birth date on the profile",
  },
  not_once_a_day: { status: 422, message: "The sheet saves kinds taken once a day" },
  day_full: { status: 422, message: "That day has as many readings of this as it can hold" },
  day_taken: { status: 409, message: "That day already has this reading" },
};

function refuse(c: Context, refusal: MeasurementRefusal) {
  const { status, message } = REFUSALS[refusal.refused];
  return c.json(errorBody(refusal.refused, message, refusal.issues), status);
}

/** `/api/v1/profiles/:profileId/measurement-categories`: the member's own things to measure. */
export const measurementCategoryRoutes = new Hono<AppEnv>()
  .get("/", profileRoute("measurement_categories", "read"), async (c) => {
    const body: MeasurementCategoriesResponse = {
      categories: await listCategories(c.get("scope")),
    };
    return c.json(body);
  })
  .post(
    "/",
    profileRoute("measurement_categories", "write"),
    jsonBody(CreateMeasurementCategoryRequest),
    async (c) => {
      const result = await createCategory(c.get("scope"), c.req.valid("json"));
      if ("tooMany" in result) {
        return c.json(errorBody("too_many", "You have as many categories as you can keep"), 422);
      }
      if ("idTaken" in result)
        return c.json(errorBody("id_taken", "That ID is already in use"), 409);
      const body: MeasurementCategoryResponse = {
        category: "created" in result ? result.created : result.existing,
      };
      return c.json(body, "created" in result ? 201 : 200);
    },
  )
  /** How many readings a category holds, asked before deleting it (feature spec §29.2). */
  .get("/:id/readings", profileRoute("measurement_categories", "read"), async (c) => {
    const id = c.req.param("id");
    if (!Id.safeParse(id).success) return notFound(c);
    const scope = c.get("scope");
    if ((await getCategory(scope, id)) === null) return notFound(c);
    return c.json({ count: await countCategoryReadings(scope, id) });
  })
  .patch(
    "/:id",
    profileRoute("measurement_categories", "write"),
    jsonBody(UpdateMeasurementCategoryRequest),
    async (c) => {
      const id = c.req.param("id");
      if (!Id.safeParse(id).success) return notFound(c);
      const result = await updateCategory(c.get("scope"), id, c.req.valid("json"));
      if (result === null) return notFound(c);
      if ("stale" in result) {
        const body: MeasurementCategoryResponse = { category: result.stale };
        return c.json(
          { ...errorBody("version_conflict", "This category was changed"), ...body },
          409,
        );
      }
      const body: MeasurementCategoryResponse = { category: result.updated };
      return c.json(body);
    },
  )
  .delete("/:id", profileRoute("measurement_categories", "write"), async (c) => {
    const id = c.req.param("id");
    if (Id.safeParse(id).success) await deleteCategory(c.get("scope"), id);
    return c.body(null, 204);
  });

/** `/api/v1/profiles/:profileId/measurements`: readings of every kind but weight. */
export const measurementRoutes = new Hono<AppEnv>()
  .get("/", profileRoute("measurements", "read"), queryParams(MeasurementsQuery), async (c) => {
    const { kind, from, to } = c.req.valid("query");
    const body: MeasurementsResponse = {
      measurements: await listMeasurements(c.get("scope"), kind, from, to),
    };
    return c.json(body);
  })
  .post(
    "/",
    profileRoute("measurements", "write"),
    jsonBody(CreateMeasurementRequest),
    async (c) => {
      const result = await createMeasurement(c.get("scope"), c.req.valid("json"));
      if ("refused" in result) return refuse(c, result);
      if ("idTaken" in result)
        return c.json(errorBody("id_taken", "That ID is already in use"), 409);
      const measurement =
        "created" in result
          ? result.created
          : "replaced" in result
            ? result.replaced
            : result.existing;
      const body: MeasurementResponse = { measurement };
      return c.json(body, "created" in result ? 201 : 200);
    },
  )
  .post(
    "/days/:date",
    profileRoute("measurements", "write"),
    jsonBody(SaveMeasurementDayRequest),
    async (c) => {
      const date = LocalDate.safeParse(c.req.param("date"));
      if (!date.success) return notFound(c);
      const key = c.req.header("Idempotency-Key");
      if (!key || key.length > 200) {
        return c.json(errorBody("idempotency_key_needed", "Send an Idempotency-Key"), 400);
      }
      const result = await saveMeasurementDay(c.get("scope"), date.data, c.req.valid("json"), key);
      if ("refused" in result) return refuse(c, result);
      if ("moved" in result) {
        const body: MeasurementsResponse = { measurements: result.moved };
        return c.json(
          { ...errorBody("version_conflict", "This day's readings were changed"), ...body },
          409,
        );
      }
      const body: MeasurementsResponse = { measurements: result.measurements };
      return c.json(body);
    },
  )
  .patch(
    "/:id",
    profileRoute("measurements", "write"),
    jsonBody(UpdateMeasurementRequest),
    async (c) => {
      const id = c.req.param("id");
      if (!Id.safeParse(id).success) return notFound(c);
      const result = await updateMeasurement(c.get("scope"), id, c.req.valid("json"));
      if (result === null) return notFound(c);
      if ("refused" in result) return refuse(c, result);
      if ("stale" in result) {
        const body: MeasurementResponse = { measurement: result.stale };
        return c.json(
          { ...errorBody("version_conflict", "This reading was changed"), ...body },
          409,
        );
      }
      const body: MeasurementResponse = { measurement: result.updated };
      return c.json(body);
    },
  )
  .delete("/:id", profileRoute("measurements", "write"), async (c) => {
    const id = c.req.param("id");
    if (Id.safeParse(id).success) await deleteMeasurement(c.get("scope"), id);
    return c.body(null, 204);
  });

/** `/api/v1/profiles/:profileId/check-in/:date`: everything Check-in shows for a day, in one answer. */
export const checkInRoutes = new Hono<AppEnv>().get(
  "/:date",
  profileRoute("measurements", "read"),
  async (c) => {
    const date = LocalDate.safeParse(c.req.param("date"));
    if (!date.success) return notFound(c);
    const body: CheckInDayResponse = await checkInDay(c.get("scope"), date.data);
    return c.json(body);
  },
);
