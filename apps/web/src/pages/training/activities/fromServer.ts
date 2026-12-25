import {
  type Activity,
  type ActivityFile,
  type ActivityReview,
  type CreateShoeRequest,
  type CreateTypedActivityRequest,
  convert,
  distanceIn,
  type LocalDate,
  localDateIn,
  METRES_PER_FOOT,
  metresFrom,
  type ResolvedZones,
  type SaveActivityFileRequest,
  type Settings,
  type Shoe,
  type ShoeActivity,
  type ShoeSport,
  type Sport,
  type Track,
  type UpdateActivityRequest,
  wearsShoes,
} from "@fitnessflare/schema";
import type { Target } from "../../../ui/AppLink";
import { localOf, momentOf } from "../../check-in/format";
import { type WeatherUnits, weatherLine } from "../weather";
import { draftSeconds } from "./ActivityEditorScreen";
import { defaultName } from "./format";
import type { ReviewDraft } from "./ReviewScreen";
import { pastTarget } from "./ShoeScreens";
import type {
  ActivityDraft,
  ActivitySummary,
  ActivityUnits,
  ActivityView,
  PendingFile,
  ReviewView,
  ShoeChoice,
  ShoeDraft,
  ShoePair,
  TrackState,
  ZonesState,
} from "./types";

/*
 * The server's activities, files and shoes mapped to the shapes the screens
 * are given (T3.24), and the screens' drafts back to requests. Every number
 * stays in its stored unit until a draft, which holds what was typed in the
 * member's units.
 */

/** The units an activity screen shows, from the member's settings (§60.3). */
export function activityUnitsOf(settings: Settings): ActivityUnits {
  return { distance: settings.units.distance ?? "mi", energy: settings.units.energy };
}

/** A moment's local day and time in a zone: ["2026-11-30", "07:02"]. */
export function localParts(moment: string, timeZone: string): [LocalDate, string] {
  const local = localOf(moment, timeZone);
  return [local.slice(0, 10) as LocalDate, local.slice(11, 16)];
}

/**
 * A typed activity's first draft for a run program's session (feature spec
 * §70.2): a walk for Walking start and a run for the rest, on the day and at
 * the time the session's timer began, for as long as it ran; the distance is
 * the member's to add.
 */
export function sessionDraft(
  forSession: { program: string; startedAt: number; seconds: number },
  timeZone: string,
): ActivityDraft {
  const [date, startTime] = localParts(new Date(forSession.startedAt).toISOString(), timeZone);
  const total = Math.max(0, Math.round(forSession.seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return {
    sport: forSession.program === "walking_start" ? "walk" : "run",
    date,
    startTime,
    hours: hours > 0 ? String(hours) : "",
    minutes: String(minutes),
    seconds: seconds > 0 ? String(seconds) : "",
    distance: "",
    name: "",
    avgHr: "",
    climb: "",
    energy: "",
    shoesId: null,
    note: "",
  };
}

/** An activity's name, or the one it gets with none of its own: "Morning run" (Default). */
export function nameOf(
  activity: { name: string | null; sport: Sport; startedAt: string },
  timeZone: string,
): string {
  if (activity.name) return activity.name;
  const hour = Number(localParts(activity.startedAt, timeZone)[1].slice(0, 2));
  return defaultName(activity.sport, hour);
}

/** An activity as a list row (§62). */
export function summaryOf(
  activity: Activity | ShoeActivity,
  timeZone: string,
  link: Target,
): ActivitySummary {
  return {
    id: activity.id,
    name: nameOf(activity, timeZone),
    sport: activity.sport,
    date: activity.localDate,
    startedAt: activity.startedAt,
    distanceM: activity.distanceM,
    movingS: activity.movingS,
    link,
  };
}

/**
 * Where an activity's time in zones stands (§64, §67.3): kept, with whether
 * today's zones differ from the ones kept; or, with heart rate and none kept,
 * the offer once zones are set up or the line that sets them up. A typed
 * activity, and one with no heart rate, has none.
 */
export function zonesStateOf(
  activity: Activity,
  today: ResolvedZones | null,
  working: boolean,
  link: Target,
): ZonesState | null {
  if (activity.source === "typed" || activity.avgHr === null) return null;
  if (activity.zoneSeconds) {
    const changed =
      today?.ok === true && today.bounds.some((b, i) => b !== activity.zoneSeconds?.bounds[i]);
    return { kind: "kept", seconds: activity.zoneSeconds, changed, working };
  }
  if (!activity.hasTrack) return null;
  return today?.ok ? { kind: "offer", link } : { kind: "notSetUp", link };
}

/** An activity whole, as its screen draws it (§64). */
export function viewOf(
  activity: Activity,
  input: {
    timeZone: string;
    /** The member's units for the weather's line (§75.2). */
    weatherUnits: WeatherUnits;
    track: TrackState;
    zones: ZonesState | null;
    shoes: { name: string; link: Target } | null;
  },
): ActivityView {
  return {
    id: activity.id,
    name: nameOf(activity, input.timeZone),
    sport: activity.sport,
    source: activity.source,
    date: activity.localDate,
    startedAt: activity.startedAt,
    distanceM: activity.distanceM,
    movingS: activity.movingS,
    elapsedS: activity.elapsedS,
    ascentM: activity.ascentM,
    descentM: activity.descentM,
    avgHr: activity.avgHr,
    maxHr: activity.maxHr,
    avgCadence: activity.avgCadence,
    avgPower: activity.avgPower,
    energy: activity.energy,
    track: activity.hasTrack && activity.hasPlaces ? input.track : null,
    splits: activity.splits,
    laps: activity.laps,
    zones: input.zones,
    shoes: input.shoes,
    // Kept with the activity when it was added with weather on (T3.27, §75.2).
    weather: activity.weather ? weatherLine(activity.weather, input.weatherUnits) : null,
    // Programs and tests are T3.25's.
    session: null,
    test: null,
    offers: { test: false, session: false },
    note: activity.note,
  };
}

/** A file on its way to review, as the add sheet and History list it (§63.2). */
export function pendingOf(
  file: ActivityFile,
  links: { review: (id: string) => Target; activity: (id: string) => Target },
): PendingFile {
  const base = { id: file.id, name: file.fileName };
  switch (file.status) {
    case "reading":
      return { ...base, state: "reading" };
    case "review":
      return { ...base, state: "ready", link: links.review(file.id) };
    case "saved":
      return file.activityId
        ? { ...base, state: "duplicate", link: links.activity(file.activityId) }
        : { ...base, state: "failed", reason: "server" };
    default:
      return { ...base, state: "failed", reason: file.failure ?? "server" };
  }
}

/** The files still to review: those being read and those waiting. */
export function openFiles(files: readonly ActivityFile[] | undefined): ActivityFile[] {
  return (files ?? []).filter((file) => file.status === "reading" || file.status === "review");
}

/** What review shows of a file read (§63.3), with the usual pair filled in. */
export function reviewViewOf(
  fileName: string,
  review: ActivityReview,
  track: Track | null,
  timeZone: string,
): ReviewView {
  const [date, startTime] = localParts(review.startedAt, timeZone);
  return {
    fileName,
    track: review.hasPlaces ? track : null,
    sport: review.sport,
    sportUnknown: review.sport === "other",
    distanceM: review.distanceM,
    movingS: review.movingS,
    elapsedS: review.elapsedS,
    ascentM: review.ascentM,
    avgHr: review.avgHr,
    maxHr: review.maxHr,
    deviceKcal: review.deviceKcal,
    name: nameOf({ name: review.name, sport: review.sport, startedAt: review.startedAt }, timeZone),
    // The day the file says, in the member's zone now (it may have moved since it was read).
    date: review.localDate === date ? date : review.localDate,
    startTime,
    shoesId: review.shoeId,
    note: "",
    leftOut: review.dropped + review.cleared,
    thinnedKeep:
      review.thinnedFrom === null ? null : Math.max(2, Math.round(review.thinnedFrom / 100_000)),
    several: review.several,
    // Program sessions are T3.25's.
    session: null,
  };
}

const trimmedOrNull = (text: string) => {
  const trimmed = text.trim();
  return trimmed === "" ? null : trimmed;
};

/** Review's Save (§63.3): the day and start time back to a moment in the member's zone. */
export function saveRequestOf(draft: ReviewDraft, timeZone: string): SaveActivityFileRequest {
  return {
    sport: draft.sport,
    localDate: draft.date,
    startedAt: momentOf(`${draft.date}T${draft.startTime}`, timeZone),
    name: trimmedOrNull(draft.name),
    shoeId: wearsShoes(draft.sport) ? draft.shoesId : null,
    note: trimmedOrNull(draft.note),
  };
}

const number = (text: string): number | null => {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  const value = Number(trimmed.replace(",", "."));
  return Number.isFinite(value) ? value : null;
};

/** Up to two decimals, as a field shows a stored number: no trailing zeros. */
const typed = (value: number, decimals = 2) =>
  String(Math.round(value * 10 ** decimals) / 10 ** decimals);

/** An activity in the editor (§64 "Edit", §65), in the member's units. */
export function draftOfActivity(
  activity: Activity,
  timeZone: string,
  units: ActivityUnits,
): ActivityDraft {
  const [, startTime] = localParts(activity.startedAt, timeZone);
  const seconds = Math.round(activity.movingS);
  const climb =
    activity.ascentM === null
      ? ""
      : typed(units.distance === "mi" ? activity.ascentM / METRES_PER_FOOT : activity.ascentM, 0);
  return {
    sport: activity.sport,
    date: activity.localDate,
    startTime,
    hours: String(Math.floor(seconds / 3600)),
    minutes: String(Math.floor((seconds % 3600) / 60)),
    seconds: String(seconds % 60),
    distance:
      activity.distanceM === null ? "" : typed(distanceIn(activity.distanceM, units.distance)),
    name: activity.name ?? "",
    avgHr: activity.avgHr === null ? "" : String(Math.round(activity.avgHr)),
    climb,
    energy:
      activity.energySource === "typed" && activity.energyKcal !== null
        ? typed(convert(activity.energyKcal, "kcal", units.energy), 0)
        : "",
    shoesId: activity.shoeId,
    note: activity.note ?? "",
  };
}

/** A typed draft's numbers in their stored units (§65). */
function typedNumbers(draft: ActivityDraft, units: ActivityUnits) {
  const distance = number(draft.distance);
  const climb = number(draft.climb);
  const hr = number(draft.avgHr);
  return {
    movingS: draftSeconds(draft) ?? 0,
    distanceM: distance === null ? null : metresFrom(distance, units.distance),
    avgHr: hr === null ? null : Math.round(hr),
    ascentM: climb === null ? null : units.distance === "mi" ? climb * METRES_PER_FOOT : climb,
  };
}

function energyKcalOf(draft: ActivityDraft, units: ActivityUnits): number | null {
  const energy = number(draft.energy);
  return energy === null ? null : convert(energy, units.energy, "kcal");
}

/** A new typed activity (§65), with the phone's ID. */
export function typedRequestOf(
  draft: ActivityDraft,
  id: string,
  timeZone: string,
  units: ActivityUnits,
): CreateTypedActivityRequest {
  const sport = draft.sport ?? "other";
  return {
    id,
    sport,
    localDate: draft.date,
    startedAt: momentOf(`${draft.date}T${draft.startTime}`, timeZone),
    ...typedNumbers(draft, units),
    name: trimmedOrNull(draft.name),
    energyKcal: energyKcalOf(draft, units),
    shoeId: wearsShoes(sport) ? draft.shoesId : null,
    note: trimmedOrNull(draft.note),
  };
}

/** A change to an activity (§64 "Edit"): a file's numbers are not sent, a typed one's are. */
export function updateRequestOf(
  draft: ActivityDraft,
  activity: Activity,
  timeZone: string,
  units: ActivityUnits,
): UpdateActivityRequest {
  const sport = draft.sport ?? activity.sport;
  return {
    version: activity.version,
    sport,
    localDate: draft.date,
    startedAt: momentOf(`${draft.date}T${draft.startTime}`, timeZone),
    name: trimmedOrNull(draft.name),
    shoeId: wearsShoes(sport) ? draft.shoesId : null,
    note: trimmedOrNull(draft.note),
    energyKcal: energyKcalOf(draft, units),
    ...(activity.source === "typed" ? typedNumbers(draft, units) : {}),
  };
}

// Shoes (§68).

/** A pair as the shoes screens draw it. */
export function pairOf(shoe: Shoe, link: Target): ShoePair {
  return {
    id: shoe.id,
    name: shoe.name,
    distanceM: shoe.distanceM,
    startM: shoe.startDistanceM,
    targetM: shoe.targetDistanceM,
    firstUsed: shoe.startedOn,
    usualFor: shoe.usual,
    retired: shoe.retiredOn,
    activities: shoe.activities,
    link,
  };
}

/** Pairs a picker offers for a sport: those in use, each saying when it is past its target. */
export function shoeChoices(shoes: readonly Shoe[], unit: ActivityUnits["distance"]): ShoeChoice[] {
  return shoes
    .filter((shoe) => shoe.retiredOn === null)
    .map((shoe) => ({
      id: shoe.id,
      name: shoe.name,
      past: pastTarget({ distanceM: shoe.distanceM, targetM: shoe.targetDistanceM }, unit),
    }));
}

/** The other pair that is each sport's usual one, by name: the editor says a choice moves it. */
export function usualHeld(shoes: readonly Shoe[], except: string | null) {
  const held: Partial<Record<Sport, string>> = {};
  for (const shoe of shoes) {
    if (shoe.id !== except && shoe.usual && shoe.retiredOn === null) held[shoe.usual] = shoe.name;
  }
  return held;
}

/** A pair in its editor, in the member's unit. */
export function shoeDraftOf(
  shoe: Shoe | null,
  today: LocalDate,
  unit: ActivityUnits["distance"],
): ShoeDraft {
  if (!shoe) return { name: "", firstUsed: today, start: "0", target: "", usualFor: null };
  return {
    name: shoe.name,
    firstUsed: shoe.startedOn,
    start: typed(distanceIn(shoe.startDistanceM, unit), 1),
    target: shoe.targetDistanceM === null ? "" : typed(distanceIn(shoe.targetDistanceM, unit), 1),
    usualFor: shoe.usual,
  };
}

/** A pair's fields from its draft, in stored units; a retired pair keeps its day and is nobody's usual one. */
export function shoeFieldsOf(
  draft: ShoeDraft,
  unit: ActivityUnits["distance"],
  retiredOn: LocalDate | null,
): Omit<CreateShoeRequest, "id"> {
  const start = number(draft.start) ?? 0;
  const target = number(draft.target);
  return {
    name: draft.name.trim(),
    startedOn: draft.firstUsed,
    retiredOn,
    startDistanceM: metresFrom(start, unit),
    targetDistanceM: target === null ? null : metresFrom(target, unit),
    usual: retiredOn === null ? (draft.usualFor as ShoeSport | null) : null,
  };
}

/** Today in the member's zone, for the server's checks of a day ahead. */
export function todayIn(timeZone: string): LocalDate {
  return localDateIn(timeZone, new Date());
}
