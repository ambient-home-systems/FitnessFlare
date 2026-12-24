import { addDays, type LocalDate } from "@fitnessflare/schema";
import { type ReactNode, useState } from "react";
import { MoreScreen } from "../pages/account/MoreScreen";
import { TodayScreen, todayTitle } from "../pages/today/TodayScreen";
import { ActivityEditorScreen } from "../pages/training/activities/ActivityEditorScreen";
import { ActivityScreen } from "../pages/training/activities/ActivityScreen";
import { AddActivitySheet } from "../pages/training/activities/AddActivitySheet";
import { MapSettingsScreen } from "../pages/training/activities/MapSettingsScreen";
import { ReviewScreen } from "../pages/training/activities/ReviewScreen";
import {
  pastTarget,
  ShoeEditorScreen,
  ShoeScreen,
  ShoesScreen,
} from "../pages/training/activities/ShoeScreens";
import { TrackCard } from "../pages/training/activities/TrackCard";
import { samplesOf } from "../pages/training/activities/trackGeometry";
import type {
  ActivityDraft,
  ActivityView,
  MapState,
  PendingFile,
  ReviewView,
  ShoeChoice,
  ShoePair,
  ZonesHave,
} from "../pages/training/activities/types";
import { ZonesScreen } from "../pages/training/activities/ZonesScreen";
import { WorkoutHistoryScreen } from "../pages/training/workout/HistoryScreen";
import { TrainingCard, type TrainingDay } from "../pages/training/workout/TrainingCard";
import { AppShell } from "../shell/AppShell";
import { strings } from "../strings";
import { activityMockNotes } from "../strings/mockActivities";
import type { Target } from "../ui/AppLink";
import { Card } from "../ui/Card";
import {
  FIFTY_PAIRS,
  FILES,
  FLAT_RUN,
  HISTORY_ACTIVITIES,
  KM_UNITS,
  MAP_FILE,
  MOCK_NOW,
  MOCK_TODAY,
  MOCK_ZONE,
  MORNING_RUN,
  PAIRS,
  PAUSED_RUN,
  REVIEW,
  RIDE_VIEW,
  RUN_VIEW,
  SHORT_WALK,
  SUMMARIES,
  SWIM_VIEW,
  TREADMILL_VIEW,
  TYPED_NO_DISTANCE,
  TYPED_VIEW,
  UNITS,
  WALK,
  WALK_VIEW,
  ZONE_SETTINGS,
} from "./activities";
import { me, shellLinks } from "./data";
import { MORE_LINKS, NOTHING, TODAY_ACTIONS, TRENDS, todayLinks, useScene } from "./MockCheckIn";
import { MockControls } from "./MockControls";
import { MOCK_DAYS } from "./today";
import { FINISHED, HISTORY, UNITS as WORKOUT_UNITS } from "./workout";

/*
 * T3.21's mock screens: activities on Today and in History (feature spec
 * §62), adding one from a file and review (§63), an activity (§64), a typed
 * one (§65), the track (§66), heart-rate zones (§67), shoes (§68), and Map
 * under More (§66.2). The clock is the mock's fixed now: 12:40 on Monday
 * 30 November.
 */

const a = strings.activities;

const TODAY_PATH = "/mock/training/activities/today";
const HISTORY_PATH = "/mock/training/activities/history";
const ADD_PATH = "/mock/training/activities/add";
const REVIEW_PATH = "/mock/training/activities/review";
const ACTIVITY_PATH = "/mock/training/activities/activity";
const TRACK_PATH = "/mock/training/activities/track";
const EDITOR_PATH = "/mock/training/activities/editor";
const ZONES_PATH = "/mock/training/zones";
const SHOES_PATH = "/mock/training/shoes";
const SHOE_PATH = "/mock/training/shoes/pair";
const MAP_PATH = "/mock/more/map";

const TRAINING_BACK = { label: strings.training.place.title, target: { to: "/mock/training" } };
const HISTORY_BACK = { label: strings.workout.history.title, target: { to: HISTORY_PATH } };
const SETTINGS_BACK = {
  label: strings.training.place.rows.settings,
  target: { to: "/mock/training/settings" },
};
const SHOES_BACK = { label: a.shoes.title, target: { to: SHOES_PATH } };
const MORE_BACK = {
  label: strings.more.title,
  target: { to: "/mock/training/placement", search: { scene: "a-more" } },
};

/** A screen of this half in the shell, under More in the placement the owner chose, with a back link. */
function Frame({
  scene,
  title,
  back = TRAINING_BACK,
  offline = false,
  children,
}: {
  scene: string;
  title: string;
  back?: { label: string; target: Target } | null;
  offline?: boolean;
  children: ReactNode;
}) {
  return (
    <AppShell
      key={scene}
      place="more"
      title={title}
      back={back ?? undefined}
      me={{ name: me.member.displayName }}
      links={{ ...shellLinks({}), today: { to: TODAY_PATH } }}
      trends={TRENDS}
      offline={offline}
    >
      {children}
    </AppShell>
  );
}

// Activities on Today (§62).

const SESSION_LINK: Target = { to: "/mock/training/programs" };

function activityDay(scene: string): TrainingDay {
  const base: TrainingDay = {
    date: MOCK_TODAY,
    today: MOCK_TODAY,
    planned: null,
    open: null,
    workouts: [],
    activities: [],
  };
  const session = (fields: Partial<NonNullable<TrainingDay["session"]>> = {}) => ({
    program: activityMockNotes.program,
    week: 3,
    session: 2,
    minutes: 31,
    done: false,
    doneBy: null,
    link: SESSION_LINK,
    ...fields,
  });
  switch (scene) {
    case "run-and-workout":
      return {
        ...base,
        workouts: [{ ...FINISHED.upper, startedAt: "2026-11-30T17:00:00Z" }],
        activities: [SUMMARIES.run],
      };
    case "typed-walk":
      return { ...base, activities: [{ ...SUMMARIES.typedNoDistance, date: MOCK_TODAY }] };
    case "reading":
      return {
        ...base,
        activities: [SUMMARIES.run],
        toReview: { count: 1, reading: true, link: { to: ADD_PATH, search: { scene: "sending" } } },
      };
    case "to-review":
      return {
        ...base,
        toReview: {
          count: 2,
          reading: false,
          link: { to: HISTORY_PATH, search: { scene: "to-review" } },
        },
      };
    case "session-due":
      return { ...base, session: session() };
    case "session-waiting":
      return { ...base, session: session({ week: 2, session: 3, minutes: 29 }) };
    case "session-done":
      return {
        ...base,
        activities: [SUMMARIES.run],
        session: session({ done: true, doneBy: SUMMARIES.run.name }),
      };
    case "past-day":
      return {
        ...base,
        date: addDays(MOCK_TODAY, -5) as LocalDate,
        activities: [{ ...SUMMARIES.ride, date: addDays(MOCK_TODAY, -5) as LocalDate }],
      };
    default:
      return { ...base, activities: [SUMMARIES.run] };
  }
}

export function MockActivityToday() {
  const { scene } = useScene("activityToday", TODAY_PATH);
  const day = activityDay(scene);
  const offline = scene === "offline";
  return (
    <AppShell
      key={scene}
      place="today"
      title={todayTitle(day.date, MOCK_TODAY)}
      me={{ name: me.member.displayName }}
      links={{ ...shellLinks({}), today: { to: TODAY_PATH } }}
      trends={TRENDS}
      offline={offline}
    >
      <TodayScreen
        day={day.date === MOCK_TODAY ? MOCK_DAYS.midday : MOCK_DAYS.past}
        offline={offline}
        sheet={null}
        undo={null}
        links={todayLinks({ to: "/mock/goals" })}
        actions={TODAY_ACTIONS}
        training={
          <TrainingCard
            day={day}
            now={MOCK_NOW}
            links={{ training: { to: HISTORY_PATH } }}
            onStart={NOTHING}
            onAdd={NOTHING}
            onRetry={NOTHING}
            distanceUnit={UNITS.distance}
            onAddActivity={NOTHING}
            activityOffline={offline}
          />
        }
      />
      <MockControls screen="activityToday" scene={scene} path={TODAY_PATH} />
    </AppShell>
  );
}

// History (§62).

const TO_REVIEW: PendingFile[] = [
  FILES.ready as PendingFile,
  FILES.ready2 as PendingFile,
  FILES.reading as PendingFile,
];

export function MockActivityHistory() {
  const { scene } = useScene("activityHistory", HISTORY_PATH);
  return (
    <Frame scene={scene} title={strings.workout.history.title}>
      <WorkoutHistoryScreen
        workouts={HISTORY}
        older="more"
        units={WORKOUT_UNITS}
        onAdd={NOTHING}
        onRetry={NOTHING}
        activities={scene === "no-activities" ? [] : HISTORY_ACTIVITIES}
        toReview={scene === "to-review" ? TO_REVIEW : []}
        expired={scene === "expired"}
        onAddActivity={NOTHING}
        firstFilter={
          scene === "workouts"
            ? "workouts"
            : scene === "activities" || scene === "no-activities"
              ? "activities"
              : "all"
        }
      />
      <MockControls screen="activityHistory" scene={scene} path={HISTORY_PATH} />
    </Frame>
  );
}

// Adding one (§63.1, §63.2).

function addFiles(scene: string): PendingFile[] {
  const f = FILES as Record<string, PendingFile>;
  const pick = (...keys: string[]) => keys.map((key) => f[key] as PendingFile);
  switch (scene) {
    case "refused":
      return pick("type", "empty", "big", "room");
    case "sending":
      return pick("sending");
    case "reading-three":
      return pick("sending", "reading", "reading2");
    case "ready":
      return pick("ready", "ready2");
    case "duplicate":
      return pick("duplicate");
    case "failed":
      return pick("noActivity", "route", "notRecorded", "future", "damaged", "server");
    default:
      return [];
  }
}

export function MockActivityAdd() {
  const { scene, go } = useScene("activityAdd", ADD_PATH);
  const offline = scene === "offline";
  return (
    <Frame scene={scene} title={strings.workout.history.title} offline={offline}>
      <WorkoutHistoryScreen
        workouts={HISTORY.slice(1)}
        older="more"
        units={WORKOUT_UNITS}
        onAdd={NOTHING}
        onRetry={NOTHING}
        activities={HISTORY_ACTIVITIES.slice(1)}
      />
      <AddActivitySheet
        files={addFiles(scene)}
        full={scene === "full"}
        offline={offline}
        links={{ typed: { to: EDITOR_PATH } }}
        onChoose={() => go("reading-three")}
        onRemove={NOTHING}
        onClose={NOTHING}
      />
      <MockControls screen="activityAdd" scene={scene} path={ADD_PATH} />
    </Frame>
  );
}

// Review (§63.3).

function reviewOf(scene: string): ReviewView {
  switch (scene) {
    case "no-hr":
      return {
        ...REVIEW,
        fileName: "Afternoon_Walk.gpx",
        track: WALK.display,
        sport: "walk",
        distanceM: WALK.summary.distanceM,
        movingS: WALK.summary.movingS,
        elapsedS: WALK.summary.elapsedS,
        ascentM: WALK.summary.ascentM,
        avgHr: null,
        maxHr: null,
        deviceKcal: null,
        name: "Afternoon walk",
        startTime: "10:20",
        shoesId: "s-grey",
      };
    case "no-track":
      return {
        ...REVIEW,
        fileName: "2026-11-26-063000.fit",
        track: null,
        sport: "swim",
        distanceM: SWIM_VIEW.distanceM,
        movingS: SWIM_VIEW.movingS,
        elapsedS: SWIM_VIEW.elapsedS,
        ascentM: null,
        avgHr: null,
        maxHr: null,
        deviceKcal: null,
        name: "Morning swim",
        startTime: "06:30",
        shoesId: null,
      };
    case "left-out":
      return { ...REVIEW, leftOut: 38 };
    case "thinned":
      return { ...REVIEW, thinnedKeep: 3 };
    case "several":
      return { ...REVIEW, several: true };
    case "sport-unknown":
      return {
        ...REVIEW,
        sport: "other",
        sportUnknown: true,
        name: "Morning activity",
        shoesId: null,
      };
    case "session-ticked":
      return { ...REVIEW, session: { label: activityMockNotes.session, ticked: true } };
    case "session-not-ticked":
      return { ...REVIEW, session: { label: activityMockNotes.session, ticked: false } };
    default:
      return REVIEW;
  }
}

const SHOE_CHOICES: ShoeChoice[] = [PAIRS.blue, PAIRS.grey, PAIRS.boots].map((pair) => ({
  id: pair.id,
  name: pair.name,
  past: pastTarget(pair, UNITS.distance),
}));

export function MockActivityReview() {
  const { scene, go } = useScene("activityReview", REVIEW_PATH);
  const offline = scene === "offline";
  return (
    <Frame scene={scene} title={a.review.title} back={HISTORY_BACK} offline={offline}>
      <ReviewScreen
        key={scene}
        review={reviewOf(scene)}
        shoes={scene === "no-shoes" ? [] : SHOE_CHOICES}
        units={scene === "km" ? KM_UNITS : UNITS}
        today={MOCK_TODAY}
        position={scene === "several-files" ? { index: 2, total: 3 } : null}
        status={scene === "saving" ? "saving" : scene === "failed" ? "failed" : "ready"}
        removing={scene === "remove"}
        offline={offline}
        onSave={() => go("saving")}
        onSaveAll={() => go("saving")}
        onAskRemove={() => go("remove")}
        onRemove={() => go("track-hr")}
        onKeep={() => go("track-hr")}
      />
      <MockControls screen="activityReview" scene={scene} path={REVIEW_PATH} />
    </Frame>
  );
}

// An activity (§64).

const ZONES_LINK: Target = { to: ZONES_PATH };

function activityOf(scene: string): ActivityView | "loading" | "failed" {
  const session = { name: activityMockNotes.sessionName, link: SESSION_LINK };
  const test = { name: activityMockNotes.testName, link: { to: "/mock/training/tests" } };
  const kept = RUN_VIEW.zones;
  switch (scene) {
    case "ride":
      return RIDE_VIEW;
    case "swim":
      return SWIM_VIEW;
    case "walk-no-hr":
      return WALK_VIEW;
    case "no-places":
      return TREADMILL_VIEW;
    case "typed":
    case "delete-typed":
      return TYPED_VIEW;
    case "typed-no-distance":
      return TYPED_NO_DISTANCE;
    case "one-lap":
      return { ...RUN_VIEW, laps: RUN_VIEW.laps.slice(0, 1) };
    case "zones-not-set":
      return { ...RUN_VIEW, zones: { kind: "notSetUp", link: ZONES_LINK } };
    case "zones-offer":
      return { ...RUN_VIEW, zones: { kind: "offer", link: ZONES_LINK } };
    case "zones-changed":
    case "zones-working":
      return kept?.kind === "kept"
        ? { ...RUN_VIEW, zones: { ...kept, changed: true, working: scene === "zones-working" } }
        : RUN_VIEW;
    case "energy-estimate":
      return { ...RUN_VIEW, energy: { kcal: 398, source: "estimate" } };
    case "energy-typed":
      return { ...RUN_VIEW, energy: { kcal: 430, source: "typed" } };
    case "weather":
      return { ...RUN_VIEW, weather: activityMockNotes.weather };
    case "session-test":
    case "delete":
      return { ...RUN_VIEW, session, test };
    case "offers":
      return { ...RUN_VIEW, offers: { test: true, session: true } };
    case "track-failed":
      return { ...RUN_VIEW, track: { kind: "failed" } };
    case "offline":
      return { ...RUN_VIEW, track: { kind: "offline" } };
    case "loading":
      return "loading";
    case "failed":
      return "failed";
    default:
      return RUN_VIEW;
  }
}

export function MockActivity() {
  const { scene, go } = useScene("activity", ACTIVITY_PATH);
  const activity = activityOf(scene);
  const offline = scene === "offline";
  const title = typeof activity === "string" ? a.activity.failed.title : activity.name;
  return (
    <Frame
      scene={scene}
      title={typeof activity === "string" ? strings.workout.history.title : title}
      back={HISTORY_BACK}
      offline={offline}
    >
      <ActivityScreen
        activity={activity}
        units={scene === "km" ? KM_UNITS : UNITS}
        timeZone={MOCK_ZONE}
        sheet={scene === "delete" || scene === "delete-typed" ? "delete" : null}
        offline={offline}
        firstMark={scene === "marked" ? 38 : null}
        actions={{
          onEdit: NOTHING,
          onAskDelete: () => go("delete"),
          onDelete: () => go("run"),
          onCloseSheet: () => go("run"),
          onZonesAgain: () => go("zones-working"),
          onUseAsTest: NOTHING,
          onUseForSession: NOTHING,
          onRetryTrack: () => go("run"),
          onRetry: () => go("run"),
          onMap: NOTHING,
        }}
      />
      <MockControls screen="activity" scene={scene} path={ACTIVITY_PATH} />
    </Frame>
  );
}

// The track and the map (§66).

function MapStandIn() {
  return <div aria-hidden="true" className="h-full w-full bg-surface-sunk" />;
}

export function MockActivityTrack() {
  const { scene, go } = useScene("activityTrack", TRACK_PATH);
  const built =
    scene === "out-and-back"
      ? WALK
      : scene === "pause"
        ? PAUSED_RUN
        : scene === "short-walk"
          ? SHORT_WALK
          : scene === "flat"
            ? FLAT_RUN
            : MORNING_RUN;
  const sport = scene === "out-and-back" || scene === "short-walk" ? "walk" : "run";
  const map: MapState =
    scene === "map"
      ? "map"
      : scene === "line-only"
        ? "lineOnly"
        : scene === "outside"
          ? "outside"
          : scene === "map-failed"
            ? "failed"
            : null;
  return (
    <Frame scene={scene} title={a.track.title} back={HISTORY_BACK}>
      <TrackOnly
        key={scene}
        built={built}
        sport={sport}
        map={map}
        firstMark={scene === "marked" ? 52 : null}
        onMap={(view) => go(view === "map" ? "map" : "line-only")}
      />
      {map === "map" ? (
        <Card>
          <p className="text-footnote text-ink-secondary">{activityMockNotes.mapStandIn}</p>
        </Card>
      ) : null}
      <MockControls screen="activityTrack" scene={scene} path={TRACK_PATH} />
    </Frame>
  );
}

function TrackOnly({
  built,
  sport,
  map,
  firstMark,
  onMap,
}: {
  built: typeof MORNING_RUN;
  sport: "run" | "walk";
  map: MapState;
  firstMark: number | null;
  onMap: (view: "map" | "lineOnly") => void;
}) {
  const [mark, setMark] = useState<number | null>(firstMark);
  return (
    <TrackCard
      track={built.display}
      samples={samplesOf(built.display, 90)}
      sport={sport}
      distanceM={built.summary.distanceM}
      ascentM={built.summary.ascentM}
      units={UNITS}
      mark={mark}
      onMark={setMark}
      map={map}
      mapLayer={<MapStandIn />}
      onMap={onMap}
    />
  );
}

// A typed activity, and Edit (§64, §65).

const EMPTY_DRAFT: ActivityDraft = {
  sport: null,
  date: MOCK_TODAY,
  startTime: "12:40",
  hours: "",
  minutes: "",
  seconds: "",
  distance: "",
  name: "",
  avgHr: "",
  climb: "",
  energy: "",
  shoesId: null,
  note: "",
};

const FILLED_DRAFT: ActivityDraft = {
  ...EMPTY_DRAFT,
  sport: "walk",
  startTime: "11:58",
  hours: "0",
  minutes: "42",
  seconds: "0",
  distance: "2.1",
  shoesId: "s-grey",
};

function draftOf(scene: string): ActivityDraft {
  switch (scene) {
    case "filled":
    case "saving":
    case "leave":
    case "offline":
      return FILLED_DRAFT;
    case "no-distance":
      return { ...FILLED_DRAFT, distance: "" };
    case "out-of-range":
      return { ...FILLED_DRAFT, hours: "52", distance: "1200", avgHr: "300", climb: "-20" };
    case "day-ahead":
      return { ...FILLED_DRAFT, date: addDays(MOCK_TODAY, 1) as LocalDate };
    case "editing":
    case "conflict":
      return {
        ...FILLED_DRAFT,
        date: TYPED_VIEW.date,
        startTime: "12:15",
        name: TYPED_VIEW.name,
        avgHr: "104",
        distance: "2.1",
      };
    case "edit-file":
      return {
        ...EMPTY_DRAFT,
        sport: "run",
        startTime: "07:02",
        name: RUN_VIEW.name,
        shoesId: "s-blue",
        note: RUN_VIEW.note ?? "",
      };
    case "energy-own":
      return {
        ...EMPTY_DRAFT,
        sport: "run",
        startTime: "07:02",
        name: RUN_VIEW.name,
        shoesId: "s-blue",
        energy: "430",
      };
    default:
      return EMPTY_DRAFT;
  }
}

export function MockActivityEditor() {
  const { scene, go } = useScene("activityEditor", EDITOR_PATH);
  const file = scene === "edit-file" || scene === "energy-own";
  const isNew = !file && scene !== "editing" && scene !== "conflict";
  const offline = scene === "offline";
  return (
    <Frame
      scene={scene}
      title={isNew ? a.editor.newTitle : a.editor.editTitle}
      back={HISTORY_BACK}
      offline={offline}
    >
      <ActivityEditorScreen
        key={scene}
        initial={draftOf(scene)}
        kind={file ? "file" : "typed"}
        isNew={isNew}
        today={MOCK_TODAY}
        units={UNITS}
        shoes={SHOE_CHOICES}
        energyNow={
          file
            ? scene === "energy-own"
              ? { kcal: 430, source: "typed" }
              : { kcal: 412, source: "device" }
            : scene === "editing" || scene === "conflict"
              ? { kcal: 151, source: "estimate" }
              : null
        }
        status={scene === "saving" ? "saving" : scene === "conflict" ? "conflict" : "ready"}
        showProblems={scene === "out-of-range"}
        offline={offline}
        confirmDiscard={scene === "leave"}
        onSave={() => go("saving")}
        onEnergyBack={() => go("edit-file")}
        onKeepEditing={() => go("filled")}
        onDiscard={() => go("empty")}
      />
      <MockControls screen="activityEditor" scene={scene} path={EDITOR_PATH} />
    </Frame>
  );
}

// Heart-rate zones (§67).

const HAVE: ZonesHave = {
  birthDate: "1990-04-18",
  testedMax: { beats: 188, date: "2026-10-12" },
  restingFromCheckIn: { beats: 58, date: "2026-11-29" },
};

function zonesScene(scene: string) {
  const settings = { ...ZONE_SETTINGS };
  let have: ZonesHave = HAVE;
  switch (scene) {
    case "no-birth-date":
      have = { ...HAVE, birthDate: null, testedMax: null };
      break;
    case "typed":
      settings.maxFrom = "typed";
      settings.maxTyped = 186;
      break;
    case "tested":
      settings.maxFrom = "tested";
      break;
    case "reserve-check-in":
      settings.method = "reserve";
      break;
    case "reserve-typed":
      settings.method = "reserve";
      settings.restingFrom = "typed";
      settings.restingTyped = 61;
      break;
    case "reserve-missing":
      settings.method = "reserve";
      have = { ...HAVE, restingFromCheckIn: null };
      break;
    case "own":
      settings.method = "own";
      settings.own = [100, 120, 138, 152, 166];
      break;
    case "own-order":
      settings.method = "own";
      settings.own = [100, 120, 118, 152, 166];
      break;
    case "under-18":
      have = { ...HAVE, birthDate: "2010-09-02", testedMax: null };
      break;
  }
  return { settings, have };
}

export function MockZones() {
  const { scene, go } = useScene("zones", ZONES_PATH);
  const { settings, have } = zonesScene(scene);
  const offline = scene === "offline";
  return (
    <Frame scene={scene} title={a.zones.title} back={SETTINGS_BACK} offline={offline}>
      <ZonesScreen
        key={scene}
        settings={settings}
        have={have}
        today={MOCK_TODAY}
        status={scene === "saving" ? "saving" : scene === "saved" ? "saved" : "ready"}
        offline={offline}
        showProblems={scene === "own-order"}
        onSave={() => go("saved")}
      />
      <MockControls screen="zones" scene={scene} path={ZONES_PATH} />
    </Frame>
  );
}

// Shoes (§68).

export function MockShoes() {
  const { scene } = useScene("shoes", SHOES_PATH);
  const pairs: ShoePair[] | "loading" | "failed" =
    scene === "none"
      ? []
      : scene === "one"
        ? [PAIRS.blue]
        : scene === "at-cap"
          ? FIFTY_PAIRS
          : scene === "loading"
            ? "loading"
            : scene === "failed"
              ? "failed"
              : [PAIRS.blue, PAIRS.grey, PAIRS.boots, PAIRS.old, PAIRS.older];
  return (
    <Frame scene={scene} title={a.shoes.title} offline={scene === "offline"}>
      <ShoesScreen
        pairs={pairs}
        units={UNITS}
        offline={scene === "offline"}
        links={{ new: { to: SHOE_PATH, search: { scene: "editor-new" } } }}
        onRetry={NOTHING}
      />
      <MockControls screen="shoes" scene={scene} path={SHOES_PATH} />
    </Frame>
  );
}

export function MockShoe() {
  const { scene, go } = useScene("shoe", SHOE_PATH);
  const offline = scene === "offline";
  if (scene.startsWith("editor") || scene === "usual-moved" || scene === "conflict") {
    const isNew = scene === "editor-new" || scene === "usual-moved";
    return (
      <Frame
        scene={scene}
        title={isNew ? a.shoes.editor.newTitle : a.shoes.editor.editTitle}
        back={SHOES_BACK}
      >
        <ShoeEditorScreen
          key={scene}
          initial={
            isNew
              ? {
                  name: scene === "usual-moved" ? "Green road pair" : "",
                  firstUsed: MOCK_TODAY,
                  start: "0",
                  target: "",
                  usualFor: scene === "usual-moved" ? "run" : null,
                }
              : {
                  name: PAIRS.grey.name,
                  firstUsed: PAIRS.grey.firstUsed,
                  start: "120",
                  target: "500",
                  usualFor: "walk",
                }
          }
          units={UNITS}
          today={MOCK_TODAY}
          usualHeld={{ run: PAIRS.blue.name, walk: PAIRS.grey.name, hike: PAIRS.boots.name }}
          savedUsual={isNew ? null : "walk"}
          status={scene === "conflict" ? "conflict" : "ready"}
          offline={false}
          onSave={NOTHING}
          onKeepEditing={NOTHING}
          onDiscard={NOTHING}
        />
        <MockControls screen="shoe" scene={scene} path={SHOE_PATH} />
      </Frame>
    );
  }
  const pair =
    scene === "past"
      ? PAIRS.grey
      : scene === "retired"
        ? PAIRS.old
        : scene === "no-activities"
          ? { ...PAIRS.boots, name: "Green road pair", distanceM: 0, activities: 0, usualFor: null }
          : PAIRS.blue;
  const activities =
    scene === "no-activities"
      ? []
      : [SUMMARIES.run, { ...SUMMARIES.treadmill }, { ...SUMMARIES.walk, name: "Hill repeats" }];
  return (
    <Frame scene={scene} title={pair.name} back={SHOES_BACK} offline={offline}>
      <ShoeScreen
        pair={pair}
        activities={activities}
        units={UNITS}
        today={MOCK_TODAY}
        sheet={scene === "retiring" ? "retire" : scene === "deleting" ? "delete" : null}
        offline={offline}
        links={{ edit: { to: SHOE_PATH, search: { scene: "editor-filled" } } }}
        onAskRetire={() => go("retiring")}
        onRetire={() => go("retired")}
        onUseAgain={() => go("pair")}
        onAskDelete={() => go("deleting")}
        onDelete={() => go("pair")}
        onCloseSheet={() => go("pair")}
      />
      <MockControls screen="shoe" scene={scene} path={SHOE_PATH} />
    </Frame>
  );
}

// Map, under More (§66.2).

export function MockMapSettings() {
  const { scene } = useScene("mapSettings", MAP_PATH);
  if (scene === "member") {
    return (
      <AppShell
        key={scene}
        place="more"
        title={strings.more.title}
        me={{ name: me.member.displayName }}
        links={{ ...shellLinks({}), today: { to: TODAY_PATH } }}
        trends={TRENDS}
      >
        <MoreScreen
          name={me.member.displayName}
          email={me.member.email}
          passkeyCount={me.signIn.passkeys}
          totpOn={me.signIn.totp}
          links={{
            ...MORE_LINKS,
            household: undefined,
            providers: undefined,
            credits: { to: "/mock/more/credits" },
          }}
          onSignOut={NOTHING}
        />
        <MockControls screen="mapSettings" scene={scene} path={MAP_PATH} />
      </AppShell>
    );
  }
  const offline = scene === "offline";
  return (
    <Frame scene={scene} title={a.map.title} back={MORE_BACK} offline={offline}>
      <MapSettingsScreen
        key={scene}
        file={scene === "no-file" ? null : MAP_FILE}
        on={scene !== "off"}
        status="ready"
        offline={offline}
        onSave={NOTHING}
      />
      <MockControls screen="mapSettings" scene={scene} path={MAP_PATH} />
    </Frame>
  );
}
