import {
  AssetResponse,
  addDays,
  CheckInDayResponse,
  type CreateFastRequest,
  type CreateMeasurementCategoryRequest,
  type CreateMeasurementRequest,
  type CreateMindfulSessionRequest,
  type CreateMoodEntryRequest,
  type CreateProgressPhotoRequest,
  type CreateSleepSessionRequest,
  FastResponse,
  FastsResponse,
  type LocalDate,
  MeasurementCategoriesResponse,
  MeasurementCategoryResponse,
  MeasurementResponse,
  MeasurementsResponse,
  MindfulSessionResponse,
  MindfulSessionsResponse,
  MoodEntriesResponse,
  MoodEntryResponse,
  type PhotoSize,
  ProgressPhotoResponse,
  ProgressPhotosResponse,
  type SaveMeasurementDayRequest,
  SleepSessionResponse,
  SleepSessionsResponse,
  type UpdateFastRequest,
  type UpdateMeasurementCategoryRequest,
  type UpdateMeasurementRequest,
  type UpdateMindfulSessionRequest,
  type UpdateMoodEntryRequest,
  type UpdateSleepSessionRequest,
  WeightEntriesResponse,
  WeightEntryResponse,
} from "@fitnessflare/schema";
import { type QueryClient, queryOptions, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { z } from "zod";
import { api, upload } from "./client";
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
export const EARLIEST = "1900-01-01";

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

/**
 * Whether a day's Check-in may be edited from what the cache holds: once an
 * answer has arrived since the sheet opened, or when none is on its way (it
 * was fresh, or the phone has no connection). A stale answer drawn while its
 * fetch is under way could lack a weight or reading saved since, so a Save
 * from it would make a second row where it should change the first.
 */
export function freshForEditing(
  query: { dataUpdatedAt: number; fetchStatus: string },
  openedAt: number,
): boolean {
  return query.dataUpdatedAt >= openedAt || query.fetchStatus !== "fetching";
}

/** A day's Check-in for a sheet that edits it: nothing until `freshForEditing()`. */
export function useCheckInDayToEdit(profileId: string, date: LocalDate) {
  const [openedAt] = useState(() => Date.now());
  const day = useCheckInDay(profileId, date);
  return freshForEditing(day, openedAt) ? day.data : undefined;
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

// T2.19: fasting, mood, mindfulness, sleep and progress photos.

/** One of T2.19's lists between two days, both included, the newest first. */
function listQuery<T extends z.ZodType>(
  profileId: string,
  what: string,
  path: string,
  schema: T,
  from: LocalDate,
  to: LocalDate,
) {
  return queryOptions({
    queryKey: keys.checkInList(profileId, what, from, to),
    queryFn: ({ signal }): Promise<z.output<T>> =>
      api(`${base(profileId)}/${path}?from=${from}&to=${to}`, { schema, signal }),
  });
}

/** Every fast that started to a day, the newest first (§24.3). */
export function useFasts(profileId: string, to: LocalDate, enabled = true) {
  return useQuery({
    ...listQuery(profileId, "fasts", "fasts", FastsResponse, EARLIEST, to),
    enabled,
  });
}

/** Every mood entry to a day (§25). */
export function useMoodEntries(profileId: string, to: LocalDate, enabled = true) {
  return useQuery({
    ...listQuery(profileId, "mood", "mood-entries", MoodEntriesResponse, EARLIEST, to),
    enabled,
  });
}

/** Every mindfulness session to a day (§26.3). */
export function useMindfulSessions(profileId: string, to: LocalDate, enabled = true) {
  return useQuery({
    ...listQuery(profileId, "mindful", "mindful-sessions", MindfulSessionsResponse, EARLIEST, to),
    enabled,
  });
}

/** Sleep sessions that ended between two days (§27). */
export function useSleepSessions(
  profileId: string,
  from: LocalDate,
  to: LocalDate,
  enabled = true,
) {
  return useQuery({
    ...listQuery(profileId, "sleep", "sleep-sessions", SleepSessionsResponse, from, to),
    enabled,
  });
}

export function createFast(profileId: string, body: z.input<typeof CreateFastRequest>) {
  return api(`${base(profileId)}/fasts`, { method: "POST", body, schema: FastResponse });
}

export function updateFast(profileId: string, id: string, body: UpdateFastRequest) {
  return api(`${base(profileId)}/fasts/${id}`, { method: "PATCH", body, schema: FastResponse });
}

export function deleteFast(profileId: string, id: string) {
  return api(`${base(profileId)}/fasts/${id}`, { method: "DELETE" });
}

export function createMood(profileId: string, body: z.input<typeof CreateMoodEntryRequest>) {
  return api(`${base(profileId)}/mood-entries`, {
    method: "POST",
    body,
    schema: MoodEntryResponse,
  });
}

export function updateMood(profileId: string, id: string, body: UpdateMoodEntryRequest) {
  return api(`${base(profileId)}/mood-entries/${id}`, {
    method: "PATCH",
    body,
    schema: MoodEntryResponse,
  });
}

export function deleteMood(profileId: string, id: string) {
  return api(`${base(profileId)}/mood-entries/${id}`, { method: "DELETE" });
}

export function createMindful(
  profileId: string,
  body: z.input<typeof CreateMindfulSessionRequest>,
) {
  return api(`${base(profileId)}/mindful-sessions`, {
    method: "POST",
    body,
    schema: MindfulSessionResponse,
  });
}

export function updateMindful(profileId: string, id: string, body: UpdateMindfulSessionRequest) {
  return api(`${base(profileId)}/mindful-sessions/${id}`, {
    method: "PATCH",
    body,
    schema: MindfulSessionResponse,
  });
}

export function deleteMindful(profileId: string, id: string) {
  return api(`${base(profileId)}/mindful-sessions/${id}`, { method: "DELETE" });
}

export function createSleep(profileId: string, body: z.input<typeof CreateSleepSessionRequest>) {
  return api(`${base(profileId)}/sleep-sessions`, {
    method: "POST",
    body,
    schema: SleepSessionResponse,
  });
}

export function updateSleep(profileId: string, id: string, body: UpdateSleepSessionRequest) {
  return api(`${base(profileId)}/sleep-sessions/${id}`, {
    method: "PATCH",
    body,
    schema: SleepSessionResponse,
  });
}

export function deleteSleep(profileId: string, id: string) {
  return api(`${base(profileId)}/sleep-sessions/${id}`, { method: "DELETE" });
}

/**
 * Every progress photo, the newest day first (§28). Never kept on the
 * phone: its key's kind is not in `KEPT_KINDS`, and the service worker keeps
 * no API answer. Nothing is shown from a copy left in memory without a
 * connection either: the screens draw "Photos need a connection." instead.
 */
export function usePhotos(profileId: string, enabled = true) {
  return useQuery({
    enabled,
    queryKey: keys.photos(profileId),
    queryFn: ({ signal }) =>
      api(`${base(profileId)}/progress-photos`, { schema: ProgressPhotosResponse, signal }),
  });
}

/**
 * Where a photo's image is read from: the API's own address, sent with the
 * session's cookie and answered `private, no-cache`. The version names the
 * photo as it is, so a replaced one is never drawn from the browser's memory.
 */
export function photoSrc(
  profileId: string,
  photo: { id: string; version: number },
  size: PhotoSize,
): string {
  return `/api/v1${base(profileId)}/progress-photos/${photo.id}/image?size=${size}&v=${photo.version}`;
}

/** A file's SHA-256 in hex, as the asset's first step declares it. */
export async function sha256Of(file: Blob): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Sends a photo in the two steps of T0.9 (declare, then send its bytes),
 * then places it in a pose on a day, replacing the photo `replaces` names.
 * The IDs are made by the caller once per photo, so trying again after a
 * dropped answer makes one photo.
 */
export async function sendPhoto(
  profileId: string,
  input: {
    assetId: string;
    photoId: string;
    file: Blob;
    date: LocalDate;
    pose: CreateProgressPhotoRequest["pose"];
    replaces?: string;
    signal?: AbortSignal;
    onProgress?: (share: number) => void;
  },
) {
  const sha256 = await sha256Of(input.file);
  const { asset } = await api(`${base(profileId)}/assets`, {
    method: "POST",
    body: { id: input.assetId, kind: "photo", bytes: input.file.size, sha256 },
    schema: AssetResponse,
    signal: input.signal,
  });
  if (asset.status !== "stored") {
    await upload(`${base(profileId)}/assets/${input.assetId}/content`, input.file, {
      schema: AssetResponse,
      signal: input.signal,
      onProgress: input.onProgress,
    });
  }
  input.onProgress?.(1);
  const body: CreateProgressPhotoRequest = {
    id: input.photoId,
    localDate: input.date,
    pose: input.pose,
    assetId: input.assetId,
    ...(input.replaces ? { replaces: input.replaces } : {}),
  };
  return api(`${base(profileId)}/progress-photos`, {
    method: "POST",
    body,
    schema: ProgressPhotoResponse,
    signal: input.signal,
  });
}

export function deletePhoto(profileId: string, id: string) {
  return api(`${base(profileId)}/progress-photos/${id}`, { method: "DELETE" });
}
