import {
  addDays,
  CopyDayResponse,
  DayResponse,
  DiaryEntriesResponse,
  type DiaryEntry,
  DiaryEntryResponse,
  type LocalDate,
  RecentFoodsResponse,
  type RestoreDiaryEntry,
  SettingsResponse,
  type UpdateDiaryEntryRequest,
  WaterEntryResponse,
} from "@fitnessflare/schema";
import { type QueryClient, queryOptions, useQuery } from "@tanstack/react-query";
import { api } from "./client";
import { keys } from "./queries";

/*
 * What Today asks of the API and sends to it (T1.15). Every path names the
 * signed-in member's own profile by ID, and every key begins with it.
 */

const base = (profileId: string) => `/profiles/${encodeURIComponent(profileId)}`;

/** The day view's query: `GET /days/:date`. */
export function dayQuery(profileId: string, date: LocalDate) {
  return queryOptions({
    queryKey: keys.day(profileId, date),
    queryFn: ({ signal }) =>
      api(`${base(profileId)}/days/${date}`, { schema: DayResponse, signal }),
  });
}

/** The day view: `GET /days/:date`. */
export function useDay(profileId: string, date: LocalDate, enabled = true) {
  return useQuery({ ...dayQuery(profileId, date), enabled });
}

/** How many days before today are fetched ahead, so that they open with no connection (T1.21). */
export const RECENT_DAYS = 6;

/**
 * Fetches the days before `today` that the phone has no fresh copy of, so
 * the saved cache holds them for reading offline. A day fetched in the last
 * few minutes is not asked for again.
 */
export function prefetchRecentDays(queryClient: QueryClient, profileId: string, today: LocalDate) {
  for (let back = 1; back <= RECENT_DAYS; back++) {
    void queryClient.prefetchQuery({
      ...dayQuery(profileId, addDays(today, -back)),
      staleTime: 5 * 60_000,
    });
  }
}

/** The member's settings: units, what Today shows, directions. */
export function useSettings(profileId: string, enabled = true) {
  return useQuery({
    queryKey: keys.settings(profileId),
    enabled,
    queryFn: ({ signal }) =>
      api(`${base(profileId)}/settings`, { schema: SettingsResponse, signal }),
  });
}

/** Foods logged in the 30 days to `today`, each with the amount last logged: the coach's suggestions. */
export function useRecentFoods(profileId: string, today: LocalDate) {
  return useQuery({
    queryKey: keys.recentFoods(profileId, today),
    queryFn: ({ signal }) =>
      api(`${base(profileId)}/foods/recent?today=${today}`, {
        schema: RecentFoodsResponse,
        signal,
      }),
  });
}

export function updateEntry(profileId: string, id: string, body: UpdateDiaryEntryRequest) {
  return api(`${base(profileId)}/diary-entries/${id}`, {
    method: "PATCH",
    body,
    schema: DiaryEntryResponse,
  });
}

export function deleteEntry(profileId: string, id: string) {
  return api(`${base(profileId)}/diary-entries/${id}`, { method: "DELETE" });
}

/** What Undo sends back for an entry: the entry as the day view gave it. */
export function restorable(entry: DiaryEntry): RestoreDiaryEntry {
  return {
    id: entry.id,
    localDate: entry.localDate,
    mealTypeId: entry.mealTypeId,
    sort: entry.sort,
    foodId: entry.foodId,
    mealLogId: entry.mealLogId,
    meal: entry.meal,
    name: entry.name,
    brand: entry.brand,
    quantity: entry.quantity,
    measure: entry.measure,
    snapshot: entry.snapshot,
    note: entry.note,
    loggedAt: entry.loggedAt,
  };
}

/** Undo after a delete: the entries go back as they were. Safe to send twice. */
export function restoreEntries(profileId: string, entries: DiaryEntry[]) {
  return api(`${base(profileId)}/diary-entries/restore`, {
    method: "POST",
    body: { entries: entries.map(restorable) },
    schema: DiaryEntriesResponse,
  });
}

/** Logs water with the client's ID: a container's (its share applied once), or an amount. */
export function addWater(
  profileId: string,
  body: { id: string; localDate: LocalDate; amountMl?: number; containerId?: string | null },
) {
  return api(`${base(profileId)}/water-entries`, {
    method: "POST",
    body,
    schema: WaterEntryResponse,
  });
}

export function changeWater(profileId: string, id: string, version: number, amountMl: number) {
  return api(`${base(profileId)}/water-entries/${id}`, {
    method: "PATCH",
    body: { version, amountMl },
    schema: WaterEntryResponse,
  });
}

export function deleteWater(profileId: string, id: string) {
  return api(`${base(profileId)}/water-entries/${id}`, { method: "DELETE" });
}

/** Copies another day's meals to `date`. The key is made once per sheet, so sending twice copies once. */
export function copyDay(
  profileId: string,
  date: LocalDate,
  body: { from: LocalDate; mealTypeIds: string[] },
  idempotencyKey: string,
) {
  return api(`${base(profileId)}/days/${date}/copy`, {
    method: "POST",
    body,
    headers: { "Idempotency-Key": idempotencyKey },
    schema: CopyDayResponse,
  });
}
