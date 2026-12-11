import {
  addDays,
  CheckInDayResponse,
  type CreateMeasurementCategoryRequest,
  type CreateMeasurementRequest,
  type LocalDate,
  MeasurementCategoriesResponse,
  MeasurementCategoryResponse,
  MeasurementResponse,
  MeasurementsResponse,
  type SaveMeasurementDayRequest,
  type UpdateMeasurementCategoryRequest,
  type UpdateMeasurementRequest,
  WeightEntriesResponse,
  WeightEntryResponse,
} from "@fitnessflare/schema";
import { type QueryClient, queryOptions, useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { api } from "./client";
import { keys } from "./queries";
import { RECENT_DAYS } from "./today";

/*
 * What Check-in asks of the API and sends to it (T2.18): a day of Check-in,
 * weights, measurements and vitals, and the member's own categories. Every
 * path names the signed-in member's own profile, and every key begins with
 * their ID.
 */

const base = (profileId: string) => `/profiles/${encodeURIComponent(profileId)}`;

/** The first day a history reads from: every row the member has. */
const EARLIEST = "1900-01-01";

/** A day of Check-in: `GET /check-in/:date`, everything the card and the sheets show. */
export function checkInQuery(profileId: string, date: LocalDate) {
  return queryOptions({
    queryKey: keys.checkIn(profileId, date),
    queryFn: ({ signal }) =>
      api(`${base(profileId)}/check-in/${date}`, { schema: CheckInDayResponse, signal }),
  });
}

export function useCheckInDay(profileId: string, date: LocalDate, enabled = true) {
  return useQuery({ ...checkInQuery(profileId, date), enabled });
}

/** Check-in for the days before today, fetched ahead so they open with no connection (§20.1). */
export function prefetchRecentCheckIns(
  queryClient: QueryClient,
  profileId: string,
  today: LocalDate,
) {
  for (let back = 1; back <= RECENT_DAYS; back++) {
    void queryClient.prefetchQuery({
      ...checkInQuery(profileId, addDays(today, -back)),
      staleTime: 5 * 60_000,
    });
  }
}

/** Every weight to a day, the newest first: the weight history (§21). */
export function useWeights(profileId: string, to: LocalDate, enabled = true) {
  return useQuery({
    enabled,
    queryKey: keys.weights(profileId, to),
    queryFn: ({ signal }) =>
      api(`${base(profileId)}/weight-entries?from=${EARLIEST}&to=${to}`, {
        schema: WeightEntriesResponse,
        signal,
      }),
  });
}

/** One kind's readings to a day, the newest first: its history (§22.4, §23). */
export function useReadings(profileId: string, kind: string, to: LocalDate, enabled = true) {
  return useQuery({
    enabled,
    queryKey: keys.readings(profileId, kind, to),
    queryFn: ({ signal }) =>
      api(
        `${base(profileId)}/measurements?kind=${encodeURIComponent(kind)}&from=${EARLIEST}&to=${to}`,
        { schema: MeasurementsResponse, signal },
      ),
  });
}

export function updateWeight(profileId: string, id: string, version: number, weightKg: number) {
  return api(`${base(profileId)}/weight-entries/${id}`, {
    method: "PATCH",
    body: { version, weightKg },
    schema: WeightEntryResponse,
  });
}

export function deleteWeight(profileId: string, id: string) {
  return api(`${base(profileId)}/weight-entries/${id}`, { method: "DELETE" });
}

/** The measurements sheet's Save: every change on the day, together or not at all (§22.2). */
export function saveMeasurementDay(
  profileId: string,
  date: LocalDate,
  body: SaveMeasurementDayRequest,
  idempotencyKey: string,
) {
  return api(`${base(profileId)}/measurements/days/${date}`, {
    method: "POST",
    body,
    headers: { "Idempotency-Key": idempotencyKey },
    schema: MeasurementsResponse,
  });
}

/**
 * One reading with the client's ID: a vital, a reading of a category taken
 * several times a day, or Undo, which sends a deleted reading again.
 */
export function createMeasurement(
  profileId: string,
  body: z.input<typeof CreateMeasurementRequest>,
) {
  return api(`${base(profileId)}/measurements`, {
    method: "POST",
    body,
    schema: MeasurementResponse,
  });
}

export function updateMeasurement(profileId: string, id: string, body: UpdateMeasurementRequest) {
  return api(`${base(profileId)}/measurements/${id}`, {
    method: "PATCH",
    body,
    schema: MeasurementResponse,
  });
}

export function deleteMeasurement(profileId: string, id: string) {
  return api(`${base(profileId)}/measurements/${id}`, { method: "DELETE" });
}

/** The member's own categories, archived ones included, in their order. */
export function useCategories(profileId: string) {
  return useQuery({
    queryKey: keys.categories(profileId),
    queryFn: ({ signal }) =>
      api(`${base(profileId)}/measurement-categories`, {
        schema: MeasurementCategoriesResponse,
        signal,
      }),
  });
}

export function createCategory(profileId: string, body: CreateMeasurementCategoryRequest) {
  return api(`${base(profileId)}/measurement-categories`, {
    method: "POST",
    body,
    schema: MeasurementCategoryResponse,
  });
}

export function updateCategory(
  profileId: string,
  id: string,
  body: UpdateMeasurementCategoryRequest,
) {
  return api(`${base(profileId)}/measurement-categories/${id}`, {
    method: "PATCH",
    body,
    schema: MeasurementCategoryResponse,
  });
}

/** How many readings a category holds, asked before its delete question is drawn (§29.2). */
export function categoryReadings(profileId: string, id: string) {
  return api(`${base(profileId)}/measurement-categories/${id}/readings`, {
    schema: z.object({ count: z.number() }),
  });
}

export function deleteCategory(profileId: string, id: string) {
  return api(`${base(profileId)}/measurement-categories/${id}`, { method: "DELETE" });
}
