import {
  Id,
  InstallResponse,
  InvitationLookupResponse,
  type MeResponse,
  MeResponse as MeSchema,
} from "@fitnessflare/schema";
import { QueryClient, useQuery } from "@tanstack/react-query";
import { ApiError, api, SignedOutError } from "./client";
import { MAX_AGE_MS } from "./persist";

/**
 * The cache of what the API has said (TanStack Query). One per app; signing in
 * and signing out clear it, so one person's data is never shown to the next
 * (implementation plan §10).
 */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Asking again is for a dropped connection, never for a refusal.
        retry: (failures, error) =>
          failures < 2 && !(error instanceof SignedOutError) && !(error instanceof ApiError),
        staleTime: 30_000,
        // As long as the copy saved on the phone is used (T1.21): a query
        // dropped from memory sooner would be dropped from that copy too.
        gcTime: MAX_AGE_MS,
        refetchOnWindowFocus: true,
      },
    },
  });
}

/**
 * Query keys. Anything about a member's own data begins with their profile ID
 * (their member ID), so data could never be read back under another person's
 * key. `me` is who is signed in, and the two before sign-in belong to nobody.
 */
export const keys = {
  me: ["me"] as const,
  install: ["install"] as const,
  invitation: (token: string) => ["invitation", token] as const,
  passkeys: (profileId: string) => [profileId, "passkeys"] as const,
  day: (profileId: string, date: string) => [profileId, "day", date] as const,
  settings: (profileId: string) => [profileId, "settings"] as const,
  recentFoods: (profileId: string, today: string) => [profileId, "recentFoods", today] as const,
  recentMeals: (profileId: string, today: string) => [profileId, "recentMeals", today] as const,
  mealTypes: (profileId: string) => [profileId, "mealTypes"] as const,
  foods: (profileId: string, whose: string) => [profileId, "foods", whose] as const,
  foodSearch: (profileId: string, q: string) => [profileId, "foodSearch", q] as const,
  meals: (profileId: string, whose: string) => [profileId, "meals", whose] as const,
  food: (profileId: string, id: string) => [profileId, "food", id] as const,
  meal: (profileId: string, id: string) => [profileId, "meal", id] as const,
  customNutrients: (profileId: string) => [profileId, "customNutrients"] as const,
  containers: (profileId: string) => [profileId, "containers"] as const,
  presets: (profileId: string, date: string) => [profileId, "presets", date] as const,
  plan: (profileId: string, date: string) => [profileId, "plan", date] as const,
  calculation: (profileId: string, date: string) => [profileId, "calculation", date] as const,
  profile: (profileId: string, date: string) => [profileId, "profile", date] as const,
  /** A day of Check-in (T2.18): kept on the phone, as Today's day is. */
  checkIn: (profileId: string, date: string) => [profileId, "checkIn", date] as const,
  /** Every weight to a day, the newest first: the weight history. */
  weights: (profileId: string, to: string) => [profileId, "weights", to] as const,
  /** One kind's readings to a day: a history. */
  readings: (profileId: string, kind: string, to: string) =>
    [profileId, "readings", kind, to] as const,
  categories: (profileId: string) => [profileId, "categories"] as const,
  /**
   * T2.19's lists between two days: fasts, mood entries, mindfulness and
   * sleep sessions. Histories, fetched with a connection; not kept.
   */
  checkInList: (profileId: string, what: string, from: string, to: string) =>
    [profileId, "checkInList", what, from, to] as const,
  /** Progress photos (T2.19): never kept on the phone (feature spec §28). */
  photos: (profileId: string) => [profileId, "photos"] as const,
  /** Trends (T2.20): a section over a range, and what it picks. Never kept on the phone (the plan's §7.2). */
  trend: (profileId: string, section: string, from: string, to: string, picked: string) =>
    [profileId, "trend", section, from, to, picked] as const,
  /** The member's first day with anything logged, where Trends' "All" starts. Not kept. */
  trendsStart: (profileId: string) => [profileId, "trendsStart"] as const,
  /** Importing (T2.21): the member's imports and one import. Never kept: importing needs a connection. */
  imports: (profileId: string) => [profileId, "imports"] as const,
  import: (profileId: string, id: string) => [profileId, "import", id] as const,
  /** The member's export (T2.17): where it stands. Never kept: the export needs a connection. */
  export: (profileId: string) => [profileId, "export"] as const,
  /** The household's saved mappings, read by any member and kept under their ID like the rest. */
  savedMappings: (profileId: string) => [profileId, "savedMappings"] as const,
  latestWeight: (profileId: string, date: string) => [profileId, "latestWeight", date] as const,
  usualGoal: (profileId: string, date: string) => [profileId, "usualGoal", date] as const,
  dayGoal: (profileId: string, date: string) => [profileId, "dayGoal", date] as const,
  /*
   * Training (T3.8): what a workout needs with no connection, every one kept
   * on the phone (the plan's §7.2). The catalog is everyone's, but is kept
   * under the member's ID like the rest.
   */
  catalog: (profileId: string) => [profileId, "catalog"] as const,
  exercises: (profileId: string) => [profileId, "exercises"] as const,
  exerciseSettings: (profileId: string) => [profileId, "exerciseSettings"] as const,
  routines: (profileId: string) => [profileId, "routines"] as const,
  trainingPlans: (profileId: string) => [profileId, "trainingPlans"] as const,
  /** The workouts of a range of days: the phone keeps the last seven. */
  workouts: (profileId: string, from: string, to: string) =>
    [profileId, "workouts", from, to] as const,
  /**
   * One exercise whole (T3.13): a catalog one with its instructions and
   * pictures' credits, or an own one. Kept once opened (feature spec §41.2).
   */
  catalogExercise: (profileId: string, id: string) => [profileId, "catalogExercise", id] as const,
  exercise: (profileId: string, id: string) => [profileId, "exercise", id] as const,
  /** Where the catalog's sources stand, for Credits and Exercise library. Not kept. */
  catalogSources: (profileId: string) => [profileId, "catalogSources"] as const,
  /** The catalog import the owner or an admin last ran. Not kept: it needs a connection. */
  catalogImports: (profileId: string) => [profileId, "catalogImports"] as const,
  /** The last workouts and bests of a set of exercises, by their references in order. */
  lastSets: (profileId: string, refs: string) => [profileId, "lastSets", refs] as const,
  /** An exercise's records and its latest workouts, on its screen (§47, §41.2). Not kept. */
  exerciseRecords: (profileId: string, ref: string) => [profileId, "exerciseRecords", ref] as const,
  exerciseHistory: (profileId: string, ref: string) => [profileId, "exerciseHistory", ref] as const,
  /*
   * Activities, shoes and zones (T3.24, the plan's §9): the phone keeps the
   * last seven days of activity summaries, an activity opened (its summary,
   * splits and laps, never its track), and shoes. A track, a file waiting for
   * review and the map are never kept.
   */
  activities: (profileId: string, from: string, to: string) =>
    [profileId, "activities", from, to] as const,
  activity: (profileId: string, id: string) => [profileId, "activity", id] as const,
  activityTrack: (profileId: string, id: string) => [profileId, "activityTrack", id] as const,
  activityFiles: (profileId: string) => [profileId, "activityFiles"] as const,
  activityFile: (profileId: string, id: string) => [profileId, "activityFile", id] as const,
  activityFileTrack: (profileId: string, id: string) =>
    [profileId, "activityFileTrack", id] as const,
  shoes: (profileId: string) => [profileId, "shoes"] as const,
  shoeActivities: (profileId: string, id: string) => [profileId, "shoeActivities", id] as const,
  latestTests: (profileId: string) => [profileId, "latestTests"] as const,
  restingHeartRate: (profileId: string, to: string) => [profileId, "restingHeartRate", to] as const,
  /** The install's map, as members use it; and the file and settings, for Map under More. None is kept. */
  map: (profileId: string) => [profileId, "map"] as const,
  mapFile: (profileId: string) => [profileId, "mapFile"] as const,
  mapSettings: (profileId: string) => [profileId, "mapSettings"] as const,
  /**
   * Weather (T3.27): whether the install has it on, its switch for Weather
   * under More, and a session's forecast. None is kept: the forecast needs a
   * connection, and the switch's row is drawn only when it is known.
   */
  weather: (profileId: string) => [profileId, "weather"] as const,
  pushSubscriptions: (profileId: string) => [profileId, "pushSubscriptions"] as const,
  weatherSettings: (profileId: string) => [profileId, "weatherSettings"] as const,
  forecast: (profileId: string) => [profileId, "forecast"] as const,
  /**
   * Fitness tests (T3.25): each test's latest, one test's results, and the
   * activities offered for a test. None is kept: results need a connection.
   */
  testResults: (profileId: string, kind: string, exerciseRef: string) =>
    [profileId, "testResults", kind, exerciseRef] as const,
  testActivities: (profileId: string, kind: string, today: string) =>
    [profileId, "testActivities", kind, today] as const,
  /*
   * Run programs (T3.25): the program in progress and earlier ones, kept on
   * the phone so Today's session and its timer need no connection (§70.4);
   * and the activities that could do a session, not kept.
   */
  programs: (profileId: string) => [profileId, "programs"] as const,
  sessionActivities: (profileId: string, today: string) =>
    [profileId, "sessionActivities", today] as const,
  /** An online search reads no profile data, but is kept under the member's ID like the rest. */
  providerSearch: (profileId: string, provider: string, q: string) =>
    [profileId, "providerSearch", provider, q] as const,
};

/**
 * Marks the member's answers stale after a write, so each is asked for
 * again. A fetch still on its way is stopped first: one that began before
 * the write (such as one that waited for the connection to come back, T1.21)
 * would otherwise land after it and be taken as fresh. `keep` chooses which
 * of the member's keys are refreshed.
 */
export async function refreshAfterWrite(
  queryClient: QueryClient,
  profileId: string,
  keep: (key: readonly unknown[]) => boolean = () => true,
): Promise<void> {
  const filters = {
    queryKey: [profileId],
    predicate: (query: { queryKey: readonly unknown[] }) => keep(query.queryKey),
  };
  await queryClient.cancelQueries(filters);
  await queryClient.invalidateQueries(filters);
}

export function fetchMe(): Promise<MeResponse> {
  return api("/me", { schema: MeSchema });
}

/** Who is signed in: `GET /api/v1/me`. The first request after signing up also makes the member. */
export function useMe() {
  return useQuery({ queryKey: keys.me, queryFn: fetchMe });
}

/**
 * Removes every answer kept under another member's ID (T1.23, issue #63):
 * when a second tab signed someone else in, this tab's cache still holds the
 * earlier member's answers, which no screen draws but which would otherwise
 * stay in memory. Keys that are not a member's (`me`, `install`) are kept.
 */
export function forgetOtherMembers(client: QueryClient, memberId: string): void {
  client.removeQueries({
    predicate: (query) => {
      const [first] = query.queryKey;
      return typeof first === "string" && Id.safeParse(first).success && first !== memberId;
    },
  });
}

/** Whether nobody has signed up yet: `GET /api/v1/install`. */
export function useInstall(enabled = true) {
  return useQuery({
    queryKey: keys.install,
    enabled,
    queryFn: () => api("/install", { schema: InstallResponse }),
    staleTime: 0,
  });
}

/** The open invitation a link's token names, or null when it names none (404). */
export function useInvitation(token: string | null) {
  return useQuery({
    queryKey: keys.invitation(token ?? ""),
    enabled: token !== null,
    queryFn: async () => {
      try {
        // In the body, never the path, so the token stays out of request logs.
        return await api("/invitations/lookup", {
          method: "POST",
          body: { token: token ?? "" },
          schema: InvitationLookupResponse,
        });
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    },
  });
}
