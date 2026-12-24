import {
  ActivitiesResponse,
  type Activity,
  ActivityResponse,
  addDays,
  type CreateTestRequest,
  decodeTrack,
  type FromActivity,
  LatestTestsResponse,
  type LocalDate,
  resultFromActivity,
  StoredTrack,
  type TestKind,
  TestResponse,
  TestsResponse,
  type UpdateTestRequest,
  wearsShoes,
} from "@fitnessflare/schema";
import { useQueries, useQuery } from "@tanstack/react-query";
import { api } from "./client";
import { keys } from "./queries";

/*
 * Fitness tests (T3.25, feature spec §69) on T3.18's routes. Results are
 * added and changed with a connection, and none is kept on the phone (the
 * plan's §9 keeps activities, shoes and the program, not tests).
 */

const base = (profileId: string) => `/profiles/${encodeURIComponent(profileId)}`;

/** Each test's latest result, for the list. */
export function useLatestTests(profileId: string) {
  return useQuery({
    queryKey: keys.latestTests(profileId),
    queryFn: ({ signal }) =>
      api(`${base(profileId)}/fitness-tests/latest`, { schema: LatestTestsResponse, signal }),
  });
}

/** One test's results, the newest first; a one-rep maximum's for one exercise. */
export function useTestResults(profileId: string, kind: TestKind, exerciseRef: string | null) {
  const search = new URLSearchParams({ kind });
  if (exerciseRef) search.set("exerciseRef", exerciseRef);
  return useQuery({
    queryKey: keys.testResults(profileId, kind, exerciseRef ?? ""),
    queryFn: ({ signal }) =>
      api(`${base(profileId)}/fitness-tests?${search}`, { schema: TestsResponse, signal }),
    enabled: kind !== "one_rep_max" || exerciseRef !== null,
  });
}

export function createTest(profileId: string, body: CreateTestRequest) {
  return api(`${base(profileId)}/fitness-tests`, { method: "POST", body, schema: TestResponse });
}

export function updateTest(profileId: string, id: string, body: UpdateTestRequest) {
  return api(`${base(profileId)}/fitness-tests/${encodeURIComponent(id)}`, {
    method: "PUT",
    body,
    schema: TestResponse,
  });
}

export function deleteTest(profileId: string, id: string) {
  return api(`${base(profileId)}/fitness-tests/${encodeURIComponent(id)}`, { method: "DELETE" });
}

/** How far back "Use an activity" looks: two of the longest ranges one request reads. */
export const TEST_ACTIVITY_DAYS = 62;

/** At most this many activities are offered, the latest first. */
export const TEST_ACTIVITIES_SHOWN = 12;

/**
 * The member's activities of the last `TEST_ACTIVITY_DAYS` days, each once,
 * in two requests (one reads at most 31 days). Shared by "Use an activity"
 * on a test and on a program's session.
 */
export async function recentActivities(
  profileId: string,
  today: LocalDate,
  signal?: AbortSignal,
): Promise<Activity[]> {
  const middle = addDays(today, -Math.floor(TEST_ACTIVITY_DAYS / 2));
  const ranges: [LocalDate, LocalDate][] = [
    [addDays(middle, 1), today],
    [addDays(today, -TEST_ACTIVITY_DAYS + 1), middle],
  ];
  const answers = await Promise.all(
    ranges.map(([from, to]) =>
      api(`${base(profileId)}/activities?from=${from}&to=${to}`, {
        schema: ActivitiesResponse,
        signal,
      }),
    ),
  );
  const byId = new Map(
    answers.flatMap((answer) => answer.activities).map((activity) => [activity.id, activity]),
  );
  return [...byId.values()];
}

/** An activity offered for a test, with the number it gives as the phone works it out. */
export type TestActivity = { activity: Activity; gives: FromActivity };

/**
 * The member's activities that could be the test (§69, "Use an activity"):
 * runs, walks and hikes for the running tests, any activity for the maximum
 * heart rate, the latest first, each with what it gives. For the 12-minute
 * run the number needs the track, so the display copy of each candidate's
 * is read; the server works the number out again from the whole track when
 * the result is saved.
 */
export function useTestActivities(
  profileId: string,
  kind: TestKind,
  today: LocalDate,
  enabled: boolean,
) {
  return useQuery({
    queryKey: keys.testActivities(profileId, kind, today),
    enabled,
    queryFn: async ({ signal }): Promise<TestActivity[]> => {
      const fits = (await recentActivities(profileId, today, signal))
        .filter((activity) => kind === "max_heart_rate" || wearsShoes(activity.sport))
        .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
        .slice(0, TEST_ACTIVITIES_SHOWN);
      return Promise.all(
        fits.map(async (activity) => {
          const track =
            kind === "twelve_minute_run" && activity.hasTrack && activity.distanceM !== null
              ? decodeTrack(
                  await api(
                    `${base(profileId)}/activities/${encodeURIComponent(activity.id)}/track`,
                    { schema: StoredTrack, signal },
                  ),
                )
              : null;
          return {
            activity,
            gives: resultFromActivity(kind, {
              sport: activity.sport,
              track,
              distanceM: activity.distanceM,
              movingS: activity.movingS,
              maxHr: activity.maxHr,
            }),
          };
        }),
      );
    },
  });
}

/**
 * The activities results were worked out from, by ID, for their names: a
 * result's answer names its activity by ID alone. One deleted since is
 * missing, as its results are.
 */
export function useResultActivities(profileId: string, ids: readonly string[]) {
  const answers = useQueries({
    queries: [...new Set(ids)].map((id) => ({
      queryKey: keys.activity(profileId, id),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        api(`${base(profileId)}/activities/${encodeURIComponent(id)}`, {
          schema: ActivityResponse,
          signal,
        }),
    })),
  });
  const found = new Map<string, Activity>();
  for (const answer of answers) {
    if (answer.data) found.set(answer.data.activity.id, answer.data.activity);
  }
  return found;
}
