import { LIMITS } from "@fitnessflare/schema";
import { type QueryClient, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { lastSetsQuery } from "../../../api/training";
import type { PastEntry } from "./fromStore";

/*
 * What the phone holds of each exercise's past (T3.14): every `lastSets`
 * answer it was given, by Training opened with a connection (T3.8's
 * `keepTrainingOnPhone()`) or by a workout opened with one. The latest answer
 * for an exercise wins. A suggestion, "last time" and a record's mark are
 * worked out from it, so they are there with no connection (feature spec §45).
 */

/** Each exercise's latest entry among the answers the phone holds. */
export function heldPast(queryClient: QueryClient, profileId: string): Map<string, PastEntry> {
  const held = new Map<string, { entry: PastEntry; at: number }>();
  const queries = queryClient.getQueryCache().findAll({ queryKey: [profileId, "lastSets"] });
  for (const query of queries) {
    const data = query.state.data as { exercises?: PastEntry[] } | undefined;
    for (const entry of data?.exercises ?? []) {
      const was = held.get(entry.ref);
      if (!was || was.at <= query.state.dataUpdatedAt) {
        held.set(entry.ref, { entry, at: query.state.dataUpdatedAt });
      }
    }
  }
  return new Map([...held].map(([ref, { entry }]) => [ref, entry]));
}

/**
 * Asks for the past of these exercises with a connection, and answers what
 * the phone holds of each, the answer included once it comes.
 */
export function usePast(
  profileId: string,
  refs: readonly string[],
): (ref: string) => PastEntry | undefined {
  const queryClient = useQueryClient();
  const list = refs.join(",");
  const asked = useMemo(
    () => [...new Set(list === "" ? [] : list.split(","))].slice(0, LIMITS.lastSetsExercises),
    [list],
  );
  const answer = useQuery({ ...lastSetsQuery(profileId, asked), enabled: asked.length > 0 });
  // biome-ignore lint/correctness/useExhaustiveDependencies: read again when an answer arrives.
  const held = useMemo(
    () => heldPast(queryClient, profileId),
    [queryClient, profileId, answer.dataUpdatedAt],
  );
  return (ref) => held.get(ref);
}

/** Asks for the past of these exercises once, waiting at most `waitMs`; what the phone held otherwise. */
export async function fetchPast(
  queryClient: QueryClient,
  profileId: string,
  refs: readonly string[],
  waitMs: number,
): Promise<Map<string, PastEntry>> {
  const asked = [...new Set(refs)].slice(0, LIMITS.lastSetsExercises);
  if (asked.length > 0 && navigator.onLine) {
    await Promise.race([
      queryClient.fetchQuery(lastSetsQuery(profileId, asked)).catch(() => undefined),
      new Promise((resolve) => setTimeout(resolve, waitMs)),
    ]);
  }
  return heldPast(queryClient, profileId);
}
