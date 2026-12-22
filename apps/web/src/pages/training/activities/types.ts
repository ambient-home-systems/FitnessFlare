import type {
  ActivityFileProblem,
  EnergySource,
  Lap,
  LocalDate,
  Splits,
  Sport,
  Track,
  ZoneSeconds,
} from "@fitnessflare/schema";
import type { Target } from "../../../ui/AppLink";

/*
 * The shapes the activity screens are given (feature spec §62 to §68). A
 * screen is handed one of these and fetches nothing: the mock harness feeds
 * them from fixtures, and the pages (T3.24) will feed them from the server
 * and the phone's saved copy. Every number is in its stored unit: metres,
 * seconds, beats a minute, kilocalories.
 */

/** The units an activity screen shows: distance (with climb), and energy (§60.3). */
export type ActivityUnits = { distance: "mi" | "km"; energy: "kcal" | "kj" };

/** An activity in a list: on Today's Training card and in History (§62). */
export type ActivitySummary = {
  id: string;
  name: string;
  sport: Sport;
  date: LocalDate;
  /** The moment it started, for ordering it among the day's workouts. */
  startedAt: string;
  distanceM: number | null;
  /** Moving time. */
  movingS: number;
  link: Target;
};

/** Why the phone refused a file before sending it (§63.1). */
export type FileRefusal = "type" | "empty" | "big" | "room";

/**
 * A file on its way to review (§60.1, §63.2): refused on the phone, being
 * sent, being read, ready, one already there, or one that could not be read.
 */
export type PendingFile = { id: string; name: string } & (
  | { state: "refused"; reason: FileRefusal; roomLeft?: number }
  | { state: "sending"; percent: number }
  | { state: "reading" }
  | { state: "ready"; link: Target }
  | { state: "duplicate"; link: Target }
  | { state: "failed"; reason: ActivityFileProblem | "server" }
);

/** A pair of shoes as a picker offers it (§68): past its target says so there too. */
export type ShoeChoice = { id: string; name: string; past: string | null };

/** A program session an activity may do (§63.3): "Week 3, session 2". */
export type SessionChoice = { label: string; ticked: boolean };

/** A file read and waiting for the member's Save (§63.3). */
export type ReviewView = {
  fileName: string;
  /** The display copy, or null for a file with no places. */
  track: Track | null;
  sport: Sport;
  /** The file did not say which sport: "Other" is chosen, and a line says why. */
  sportUnknown: boolean;
  distanceM: number | null;
  movingS: number;
  elapsedS: number;
  ascentM: number | null;
  avgHr: number | null;
  maxHr: number | null;
  /** Energy from the device, when it gave one. */
  deviceKcal: number | null;
  name: string;
  date: LocalDate;
  /** The local start time, "07:02". */
  startTime: string;
  /** The usual pair for the sport, filled in, or the member's pick. Null when none. */
  shoesId: string | null;
  note: string;
  /** Points left out because their place, time or heart rate could not be right. */
  leftOut: number;
  /** One point in this many was kept from a long recording; null when not thinned. */
  thinnedKeep: number | null;
  /** The file held several activities, read as one. */
  several: boolean;
  session: SessionChoice | null;
};

/** Where an activity's time in zones stands (§64, §67.3). */
export type ZonesState =
  | { kind: "kept"; seconds: ZoneSeconds; changed: boolean; working: boolean }
  | { kind: "notSetUp"; link: Target }
  | { kind: "offer"; link: Target };

/** An activity's track as its screen has it (§64, §66). */
export type TrackState =
  | { kind: "shown"; track: Track }
  | { kind: "loading" }
  | { kind: "failed" }
  | { kind: "offline" };

/** How the map under a track stands (§66.2). Null: the install has no map, so the line alone. */
export type MapState = "map" | "lineOnly" | "outside" | "failed" | null;

/** An activity, whole (§64). */
export type ActivityView = {
  id: string;
  name: string;
  sport: Sport;
  source: "file" | "typed";
  date: LocalDate;
  startedAt: string;
  distanceM: number | null;
  movingS: number;
  elapsedS: number;
  ascentM: number | null;
  descentM: number | null;
  avgHr: number | null;
  maxHr: number | null;
  avgCadence: number | null;
  avgPower: number | null;
  energy: { kcal: number; source: EnergySource } | null;
  /** Null for a typed activity and one with no places; then no track and no charts are drawn. */
  track: TrackState | null;
  splits: Splits | null;
  laps: Lap[];
  /** Null when there is no heart rate to sort. */
  zones: ZonesState | null;
  shoes: { name: string; link: Target } | null;
  /** One line, already worded, when the install has weather on (§75.2). */
  weather: string | null;
  session: { name: string; link: Target } | null;
  test: { name: string; link: Target } | null;
  /** "Use as a test result" and "Use for a program session", where either fits. */
  offers: { test: boolean; session: boolean };
  note: string | null;
};

/** What the activity screen has open. */
export type ActivitySheet = "delete" | null;

/** A typed activity, or what can be changed of one from a file (§64, §65), as the editor holds it. */
export type ActivityDraft = {
  sport: Sport | null;
  date: LocalDate;
  startTime: string;
  hours: string;
  minutes: string;
  seconds: string;
  /** In the member's unit, as typed. */
  distance: string;
  name: string;
  avgHr: string;
  /** In feet or metres, by the member's unit, as typed. */
  climb: string;
  /** In the member's energy unit, as typed; empty means the estimate or the device's figure. */
  energy: string;
  shoesId: string | null;
  note: string;
};

/** A pair of shoes (§68). */
export type ShoePair = {
  id: string;
  name: string;
  /** Its starting distance plus every activity's that names it. */
  distanceM: number;
  startM: number;
  targetM: number | null;
  firstUsed: LocalDate;
  usualFor: Sport | null;
  retired: LocalDate | null;
  /** How many activities name it. */
  activities: number;
  link: Target;
};

export type ShoeDraft = {
  name: string;
  firstUsed: LocalDate;
  /** In the member's unit, as typed. */
  start: string;
  target: string;
  usualFor: Sport | null;
};

/** What a member has that zones can use (§67.1). */
export type ZonesHave = {
  birthDate: LocalDate | null;
  /** The latest measured maximum from a fitness test, with its day. */
  testedMax: { beats: number; date: LocalDate } | null;
  /** The latest resting heart rate from Check-in, with its day. */
  restingFromCheckIn: { beats: number; date: LocalDate } | null;
};

/** The install's map file, as Map under More shows it (§66.2). */
export type MapFile = {
  sizeBytes: number;
  /** The area it covers, in words. */
  area: string;
  /** Its outline, as [west, south, east, north] in degrees. */
  bounds: [number, number, number, number];
  credit: string;
};
