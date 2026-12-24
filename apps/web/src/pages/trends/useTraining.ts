import {
  type LocalDate,
  type Settings,
  type Sport,
  type TrainingTrendSection,
  trainingSettingsOf,
} from "@fitnessflare/schema";
import {
  type TrainingTrendAnswer,
  type TrainingTrendAsk,
  useTrainingTrend,
} from "../../api/trends";
import { localOf } from "../check-in/format";
import { defaultName } from "../training/activities/format";
import type { DistanceRow, TrainingSections, TrainingTrendsView, ZoneDay } from "./trainingTypes";
import type { Loadable, Rows } from "./types";

/*
 * Training's four Trends sections on real data (T3.25, feature spec §72),
 * from T3.19's routes: a row a day, or an activity a row for Distance, in
 * stored units, each with the range before when Compare is on. The server
 * says which exercise and sport it read, so a pick remembered from another
 * range falls back rather than failing.
 */

type Part<T> = { data?: T; isError: boolean };

/** An activity of the sport read, named by the app where it has no name of its own: "Morning run". */
export function distanceRowOf(
  row: TrainingTrendAnswer<"distance">["rows"][number],
  sport: Sport,
  timeZone: string,
): DistanceRow {
  return {
    id: row.id,
    date: row.date,
    name: row.name ?? defaultName(sport, Number(localOf(row.startedAt, timeZone).slice(11, 13))),
    metres: row.metres,
    seconds: row.seconds,
    avgHr: row.avgHr,
  };
}

/** A day's time in zones, as the screen's five and below. */
export function zoneDayOf(day: TrainingTrendAnswer<"zones">["days"][number]): ZoneDay {
  const [a = 0, b = 0, c = 0, d = 0, e = 0] = day.seconds;
  return { date: day.date, seconds: [a, b, c, d, e], below: day.below };
}

function rows<A, T>(
  now: Part<A>,
  earlier: Part<A> | null,
  map: (answer: A) => T[],
): Loadable<Rows<T>> {
  if (now.data === undefined) return now.isError || earlier?.isError ? "failed" : "loading";
  if (earlier?.isError) return "failed";
  return {
    days: map(now.data),
    before: earlier ? (earlier.data === undefined ? null : map(earlier.data)) : null,
  };
}

/** Each section, and the range before it with Compare on. */
function useSection<S extends TrainingTrendSection>(
  profileId: string,
  section: S,
  ask: TrainingTrendAsk | null,
  before: TrainingTrendAsk | null,
  enabled: boolean,
) {
  const empty = { from: "" as LocalDate, to: "" as LocalDate };
  const now = useTrainingTrend(profileId, section, ask ?? empty, enabled && ask !== null);
  const earlier = useTrainingTrend(
    profileId,
    section,
    before ?? empty,
    enabled && ask !== null && before !== null,
  );
  return { now, earlier: before ? earlier : null };
}

export function useTrainingTrends(input: {
  profileId: string;
  timeZone: string;
  settings: Settings;
  dates: { from: LocalDate; to: LocalDate } | null;
  earlier: { from: LocalDate; to: LocalDate } | null;
  sport: string | undefined;
  exercise: string | undefined;
  /** The member's tab is Training: the four come first (§72, Default). */
  first: boolean;
  enabled: boolean;
  /** One section alone, for its table: the others are not asked for. */
  only?: TrainingTrendSection;
}) {
  const { profileId, dates, earlier } = input;
  const on = (section: TrainingTrendSection) =>
    input.enabled && (input.only === undefined || input.only === section);
  const days = useSection(profileId, "trainingDays", dates, earlier, on("trainingDays"));
  const strengthAsk = dates ? { ...dates, exercise: input.exercise } : null;
  const strength = useSection(profileId, "strength", strengthAsk, null, on("strength"));
  // The range before is asked for the exercise the server read for this range.
  const readExercise = strength.now.data?.exercise ?? undefined;
  const strengthBefore = useTrainingTrend(
    profileId,
    "strength",
    {
      from: earlier?.from ?? ("" as LocalDate),
      to: earlier?.to ?? ("" as LocalDate),
      exercise: readExercise,
    },
    on("strength") && earlier !== null && strength.now.data !== undefined,
  );
  const distanceAsk = dates ? { ...dates, sport: input.sport } : null;
  const distance = useSection(profileId, "distance", distanceAsk, null, on("distance"));
  const readSport = distance.now.data?.sport ?? undefined;
  const distanceBefore = useTrainingTrend(
    profileId,
    "distance",
    {
      from: earlier?.from ?? ("" as LocalDate),
      to: earlier?.to ?? ("" as LocalDate),
      sport: readSport,
    },
    on("distance") && earlier !== null && distance.now.data !== undefined,
  );
  const zones = useSection(profileId, "zones", dates, earlier, on("zones"));

  const strengthEarlier = earlier ? strengthBefore : null;
  const distanceEarlier = earlier ? distanceBefore : null;
  const sportRead = distance.now.data?.sport ?? null;

  const sections: TrainingSections = {
    trainingDays: rows(days.now, days.earlier, (a) => a.days),
    strength: rows(strength.now, strengthEarlier, (a) => a.days),
    distance: rows(distance.now, distanceEarlier, (a) =>
      a.sport === null
        ? []
        : a.rows.map((row) => distanceRowOf(row, a.sport as Sport, input.timeZone)),
    ),
    zones: rows(zones.now, zones.earlier, (a) => a.days.map(zoneDayOf)),
  };
  const exercises = strength.now.data?.exercises ?? [];
  const view: TrainingTrendsView = {
    sections,
    first: input.first,
    sport:
      sportRead === null || !distance.now.data
        ? null
        : { options: distance.now.data.sports, picked: sportRead },
    exercise:
      strength.now.data?.exercise && exercises.length > 0
        ? { options: exercises, picked: strength.now.data.exercise }
        : null,
    distanceUnit: input.settings.units.distance ?? "mi",
    liftUnit: trainingSettingsOf(input.settings).weightUnit,
  };

  const parts = {
    trainingDays: [days.now, days.earlier],
    strength: [strength.now, strengthEarlier],
    distance: [distance.now, distanceEarlier],
    zones: [zones.now, zones.earlier],
  } as const;
  const comparing = (part: { isPending: boolean; isError: boolean } | null) =>
    part?.isPending === true && !part.isError;
  return {
    view,
    changing: Object.values(parts).some(
      ([now, before]) => now.isPlaceholderData || comparing(before),
    ),
    retry: (section: TrainingTrendSection) => {
      for (const part of parts[section]) if (part?.isError) void part.refetch();
    },
  };
}
