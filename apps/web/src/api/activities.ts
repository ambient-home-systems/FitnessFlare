import {
  ActivitiesResponse,
  ActivityFileResponse,
  ActivityFilesResponse,
  ActivityResponse,
  AssetResponse,
  addDays,
  type CreateShoeRequest,
  type CreateTypedActivityRequest,
  JobResponse,
  LatestTestsResponse,
  type LocalDate,
  MapFileResponse,
  MapSettingsResponse,
  MeasurementsResponse,
  MemberMapResponse,
  type PutMapSettingsRequest,
  type SaveActivityFileRequest,
  ShoeActivitiesResponse,
  ShoeResponse,
  ShoesResponse,
  type Track,
  trackFromJson,
  type UpdateActivityRequest,
  type UpdateShoeRequest,
} from "@fitnessflare/schema";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { sha256Of } from "./checkIn";
import { ApiError, api, UnreachableError, upload } from "./client";
import { keys } from "./queries";

/*
 * Activities, files read and waiting for review, shoes, zones' inputs and the
 * map (T3.24; feature spec §62 to §68). Every path names the signed-in
 * member's own profile and every key begins with their ID. The phone keeps
 * seven days of summaries, an activity opened and shoes (`KEPT_KINDS`); a
 * track is fetched when its screen is open and is never kept, nor is a file
 * waiting for review or the map.
 */

const base = (profileId: string) => `/profiles/${encodeURIComponent(profileId)}`;

/** The days of activities the phone keeps: today and the six before (the plan's §9). */
export const KEPT_ACTIVITY_DAYS = 7;

/** While a file is being read, it is asked about again this often. */
export const FILE_POLL_MS = 2000;

/** The activities of a range of days, at most `LIMITS.workoutRangeDays`. */
export function activitiesQuery(profileId: string, from: LocalDate, to: LocalDate) {
  return queryOptions({
    queryKey: keys.activities(profileId, from, to),
    queryFn: ({ signal }) =>
      api(
        `${base(profileId)}/activities?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
        { schema: ActivitiesResponse, signal },
      ),
  });
}

/** The phone's seven days of activities, to `today`. */
export function recentActivitiesQuery(profileId: string, today: LocalDate) {
  return activitiesQuery(profileId, addDays(today, -(KEPT_ACTIVITY_DAYS - 1)), today);
}

export function useRecentActivities(profileId: string, today: LocalDate) {
  return useQuery(recentActivitiesQuery(profileId, today));
}

/** Asks for something that may no longer be there: null when the server says it is not (404). */
async function orGone<T>(request: Promise<T>): Promise<T | null> {
  try {
    return await request;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

/** One activity whole, but its track; null when there is no such one. */
export function activityQuery(profileId: string, id: string) {
  return queryOptions({
    queryKey: keys.activity(profileId, id),
    queryFn: ({ signal }) =>
      orGone(
        api(`${base(profileId)}/activities/${encodeURIComponent(id)}`, {
          schema: ActivityResponse,
          signal,
        }),
      ),
  });
}

export function useActivity(profileId: string, id: string) {
  return useQuery(activityQuery(profileId, id));
}

/**
 * A stored track's display copy, read as the server sends it: JSON the
 * browser has already opened from gzip. Fetched straight, not through
 * `api()`, since it is this project's own format, not one of the API's
 * schemas; it is never kept on the phone.
 */
async function fetchTrack(path: string, signal?: AbortSignal): Promise<Track> {
  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, { signal });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new UnreachableError(error);
  }
  if (!response.ok)
    throw new ApiError(response.status, "track", "The track could not be read", [], null);
  return trackFromJson(await response.text());
}

export function useActivityTrack(profileId: string, id: string, enabled: boolean) {
  return useQuery({
    enabled,
    queryKey: keys.activityTrack(profileId, id),
    queryFn: ({ signal }) =>
      fetchTrack(`${base(profileId)}/activities/${encodeURIComponent(id)}/track`, signal),
    staleTime: Number.POSITIVE_INFINITY,
    retry: 1,
  });
}

export function createTypedActivity(profileId: string, body: CreateTypedActivityRequest) {
  return api(`${base(profileId)}/activities`, {
    method: "POST",
    body,
    schema: ActivityResponse,
  });
}

export function updateActivity(profileId: string, id: string, body: UpdateActivityRequest) {
  return api(`${base(profileId)}/activities/${encodeURIComponent(id)}`, {
    method: "PUT",
    body,
    schema: ActivityResponse,
  });
}

export function deleteActivity(profileId: string, id: string) {
  return api(`${base(profileId)}/activities/${encodeURIComponent(id)}`, { method: "DELETE" });
}

/** "Work out again with today's zones" (§67.3): a job with the phone's ID. */
export function zonesAgain(profileId: string, activityId: string, jobId: string) {
  return api(`${base(profileId)}/activities/${encodeURIComponent(activityId)}/zones`, {
    method: "POST",
    body: { id: jobId },
    schema: JobResponse,
  });
}

// Files, read and waiting for review (§63).

/** The member's files not yet done with: being read, waiting, or failed and not removed. */
export function useActivityFiles(profileId: string, enabled = true) {
  return useQuery({
    enabled,
    queryKey: keys.activityFiles(profileId),
    queryFn: ({ signal }) =>
      api(`${base(profileId)}/activity-files`, { schema: ActivityFilesResponse, signal }),
    // While one is being read, asked again until it is ready.
    refetchInterval: (query) =>
      query.state.data?.files.some((file) => file.status === "reading") ? FILE_POLL_MS : false,
  });
}

export function useActivityFile(profileId: string, id: string) {
  return useQuery({
    queryKey: keys.activityFile(profileId, id),
    queryFn: ({ signal }) =>
      orGone(
        api(`${base(profileId)}/activity-files/${encodeURIComponent(id)}`, {
          schema: ActivityFileResponse,
          signal,
        }),
      ),
    refetchInterval: (query) =>
      query.state.data?.file.status === "reading" ? FILE_POLL_MS : false,
  });
}

/** A file's track as review draws it: its display copy. */
export function useActivityFileTrack(profileId: string, id: string, enabled: boolean) {
  return useQuery({
    enabled,
    queryKey: keys.activityFileTrack(profileId, id),
    queryFn: ({ signal }) =>
      fetchTrack(`${base(profileId)}/activity-files/${encodeURIComponent(id)}/track`, signal),
    staleTime: Number.POSITIVE_INFINITY,
    retry: 1,
  });
}

/**
 * Sends a file in the two steps of T0.9 (declare it, then send its bytes,
 * with how far it has got), then asks for it to be read. The IDs are made
 * by the caller once per file, so trying again after a dropped answer reads
 * it once. A 409 `same_file` names the activity or the file it already is.
 */
export async function sendActivityFile(
  profileId: string,
  input: {
    assetId: string;
    fileId: string;
    file: Blob;
    fileName: string;
    signal?: AbortSignal;
    onProgress?: (share: number) => void;
  },
) {
  const sha256 = await sha256Of(input.file);
  const { asset } = await api(`${base(profileId)}/assets`, {
    method: "POST",
    body: { id: input.assetId, kind: "activity_file", bytes: input.file.size, sha256 },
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
  return api(`${base(profileId)}/activity-files`, {
    method: "POST",
    body: { id: input.fileId, assetId: input.assetId, fileName: input.fileName },
    schema: ActivityFileResponse,
    signal: input.signal,
  });
}

export function saveActivityFile(profileId: string, id: string, body: SaveActivityFileRequest) {
  return api(`${base(profileId)}/activity-files/${encodeURIComponent(id)}/save`, {
    method: "POST",
    body,
    schema: ActivityResponse,
  });
}

export function removeActivityFile(profileId: string, id: string) {
  return api(`${base(profileId)}/activity-files/${encodeURIComponent(id)}/remove`, {
    method: "POST",
  });
}

export function retryActivityFile(profileId: string, id: string) {
  return api(`${base(profileId)}/activity-files/${encodeURIComponent(id)}/retry`, {
    method: "POST",
    schema: ActivityFileResponse,
  });
}

// Shoes (§68).

export function shoesQuery(profileId: string) {
  return queryOptions({
    queryKey: keys.shoes(profileId),
    queryFn: ({ signal }) => api(`${base(profileId)}/shoes`, { schema: ShoesResponse, signal }),
  });
}

export function useShoes(profileId: string) {
  return useQuery(shoesQuery(profileId));
}

/** A pair's activities, the newest first: the first page. */
export function useShoeActivities(profileId: string, id: string) {
  return useQuery({
    queryKey: keys.shoeActivities(profileId, id),
    queryFn: ({ signal }) =>
      api(`${base(profileId)}/shoes/${encodeURIComponent(id)}/activities`, {
        schema: ShoeActivitiesResponse,
        signal,
      }),
  });
}

export function createShoe(profileId: string, body: CreateShoeRequest) {
  return api(`${base(profileId)}/shoes`, { method: "POST", body, schema: ShoeResponse });
}

export function updateShoe(profileId: string, id: string, body: UpdateShoeRequest) {
  return api(`${base(profileId)}/shoes/${encodeURIComponent(id)}`, {
    method: "PUT",
    body,
    schema: ShoeResponse,
  });
}

export function deleteShoe(profileId: string, id: string) {
  return api(`${base(profileId)}/shoes/${encodeURIComponent(id)}`, { method: "DELETE" });
}

// What zones use (§67.1): the latest tested maximum and resting heart rate.

export function useLatestTests(profileId: string) {
  return useQuery({
    queryKey: keys.latestTests(profileId),
    queryFn: ({ signal }) =>
      api(`${base(profileId)}/fitness-tests/latest`, { schema: LatestTestsResponse, signal }),
  });
}

/** How far back the latest resting heart rate is looked for. */
const RESTING_DAYS = 365;

export function useLatestRestingHeartRate(profileId: string, today: LocalDate) {
  return useQuery({
    queryKey: keys.restingHeartRate(profileId, today),
    queryFn: async ({ signal }) => {
      const from = addDays(today, -RESTING_DAYS);
      const { measurements } = await api(
        `${base(profileId)}/measurements?kind=restingHeartRate&from=${from}&to=${today}`,
        { schema: MeasurementsResponse, signal },
      );
      const latest = [...measurements]
        .filter((m) => m.value !== null)
        .sort((a, b) =>
          a.localDate === b.localDate
            ? (a.localTime ?? "") < (b.localTime ?? "")
              ? 1
              : -1
            : a.localDate < b.localDate
              ? 1
              : -1,
        )[0];
      return latest ? { beats: latest.value as number, date: latest.localDate } : null;
    },
  });
}

// The map (§66.2).

export function useMap(profileId: string) {
  return useQuery({
    queryKey: keys.map(profileId),
    queryFn: ({ signal }) => api(`${base(profileId)}/map`, { schema: MemberMapResponse, signal }),
    staleTime: 60 * 60 * 1000,
  });
}

/** The tiles file's address, which the map's reader asks for a range at a time. */
export function mapTilesUrl(profileId: string): string {
  return `/api/v1${base(profileId)}/map/tiles`;
}

export function useMapFile(profileId: string) {
  return useQuery({
    queryKey: keys.mapFile(profileId),
    queryFn: ({ signal }) =>
      api(`${base(profileId)}/map/file`, { schema: MapFileResponse, signal }),
  });
}

export function useMapSettings(profileId: string) {
  return useQuery({
    queryKey: keys.mapSettings(profileId),
    queryFn: ({ signal }) => api("/admin/map", { schema: MapSettingsResponse, signal }),
  });
}

export function putMapSettings(body: PutMapSettingsRequest) {
  return api("/admin/map", { method: "PUT", body, schema: MapSettingsResponse });
}
