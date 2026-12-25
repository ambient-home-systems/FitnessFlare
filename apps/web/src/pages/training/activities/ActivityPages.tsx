import {
  type Activity,
  DEFAULT_SETTINGS,
  type LocalDate,
  type MeResponse,
  newId,
  type ResolvedZones,
  type Sport,
  trainingSettingsOf,
  wearsShoes,
  zonesOn,
} from "@fitnessflare/schema";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import {
  activityQuery,
  createTypedActivity,
  deleteActivity,
  removeActivityFile,
  saveActivityFile,
  updateActivity,
  useActivity,
  useActivityFile,
  useActivityFiles,
  useActivityFileTrack,
  useActivityTrack,
  useLatestRestingHeartRate,
  useLatestTests,
  useMap,
  useShoes,
  zonesAgain,
} from "../../../api/activities";
import { conflictOf } from "../../../api/foods";
import { useProfile } from "../../../api/goals";
import { markSession, usePrograms } from "../../../api/programs";
import { keys, useMe } from "../../../api/queries";
import { useSettings } from "../../../api/today";
import { useOnline } from "../../../api/useOnline";
import { strings } from "../../../strings";
import type { Target } from "../../../ui/AppLink";
import { Card } from "../../../ui/Card";
import { ScreenProblem } from "../../../ui/ScreenProblem";
import { Skeleton } from "../../../ui/Skeleton";
import { useLeaveGuard } from "../../foods/useLeaveGuard";
import { useToday } from "../../today/useToday";
import { type ActivityFrom, type ForSession, trainingLinks } from "../links";
import { reviewSession } from "../programs/fromServer";
import { TrainingFrame } from "../TrainingPages";
import { keepTimerFor, readTimerFor } from "../timerKeep";
import { useTrainingRefresh } from "../useTrainingData";
import { weatherUnitsOf } from "../weather";
import { ActivityEditorScreen } from "./ActivityEditorScreen";
import { ActivityScreen } from "./ActivityScreen";
import { AddActivitySheet } from "./AddActivitySheet";
import {
  activityUnitsOf,
  draftOfActivity,
  localParts,
  nameOf,
  openFiles,
  pendingOf,
  reviewViewOf,
  saveRequestOf,
  sessionDraft,
  shoeChoices,
  typedRequestOf,
  updateRequestOf,
  viewOf,
  zonesStateOf,
} from "./fromServer";
import { type MapView, mapStateFor, trackBounds } from "./mapState";
import { type ReviewDraft, ReviewScreen } from "./ReviewScreen";
import type { ActivityDraft, ActivitySheet, ReviewView, TrackState } from "./types";
import { dropLocal, sendFiles, useLocalFiles } from "./uploads";

/*
 * Activities on real data (T3.24; feature spec §62 to §66): adding one from
 * a file or typed, review, an activity with its track, and Edit. Each page
 * reads the member's own data under their ID; a track is fetched while its
 * screen is open and never kept on the phone.
 */

const a = strings.activities;
const HISTORY_BACK = { label: strings.workout.history.title, target: trainingLinks.history };

/** The map's library is loaded only when a map is shown (the plan's §9.4). */
const MapLayer = lazy(() => import("./MapLayer"));

type Navigate = ReturnType<typeof useNavigate>;
const go = (navigate: Navigate, target: Target, replace = false) =>
  void navigate({ to: target.to, search: target.search, replace } as never);

/** Where closing the add sheet returns to. */
const ADD_BACK: Record<ActivityFrom, Target> = {
  today: { to: "/today" },
  training: trainingLinks.place,
  log: { to: "/log" },
  history: trainingLinks.history,
};

/** The member's units and zone, for every activity page. */
function useActivityBasics(me: MeResponse) {
  const settings = useSettings(me.member.id);
  return {
    settings,
    units: activityUnitsOf(settings.data?.settings ?? DEFAULT_SETTINGS),
    weatherUnits: weatherUnitsOf(settings.data?.settings ?? DEFAULT_SETTINGS),
    timeZone: me.member.timeZone,
  };
}

const fileLinks = { review: trainingLinks.review, activity: trainingLinks.activity };

// Adding one (§63.1, §63.2).

function AddContent({ me, from }: { me: MeResponse; from: ActivityFrom }) {
  const profileId = me.member.id;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const online = useOnline();
  const files = useActivityFiles(profileId, online);
  const local = useLocalFiles(profileId);
  const open = openFiles(files.data?.files);
  const failed = (files.data?.files ?? []).filter((file) => file.status === "failed");
  const pending = [...local, ...[...open, ...failed].map((file) => pendingOf(file, fileLinks))];
  const refreshFiles = () =>
    void queryClient.invalidateQueries({ queryKey: keys.activityFiles(profileId) });
  return (
    <AddActivitySheet
      files={pending}
      full={open.length >= 10}
      offline={!online}
      links={{ typed: trainingLinks.typedActivity(from) }}
      onChoose={(chosen) => void sendFiles(profileId, chosen, open.length, fileLinks, refreshFiles)}
      onRemove={(id) => {
        if (local.some((file) => file.id === id)) dropLocal(id);
        else void removeActivityFile(profileId, id).finally(refreshFiles);
      }}
      onClose={() => go(navigate, ADD_BACK[from], true)}
    />
  );
}

/** Adding an activity, at `/training/activities/new`: the sheet, or with `typed` the typed one. */
export function AddActivityPage({
  from,
  typed,
  forSession = null,
}: {
  from: ActivityFrom;
  typed: boolean;
  /** A run program's session it is added for (T3.25): filled from its timer, and done by it. */
  forSession?: ForSession | null;
}) {
  return (
    <TrainingFrame
      title={typed ? a.editor.newTitle : a.add.title}
      back={
        forSession
          ? {
              label: strings.programs.title,
              target: trainingLinks.session(forSession.program, forSession.session),
            }
          : { label: strings.workout.history.title, target: ADD_BACK[from] }
      }
    >
      {(me) =>
        typed ? (
          <EditorContent
            key={`${me.member.id}-new`}
            me={me}
            id={null}
            from={from}
            forSession={forSession}
          />
        ) : (
          <AddContent key={me.member.id} me={me} from={from} />
        )
      }
    </TrainingFrame>
  );
}

// Review (§63.3).

function Loading() {
  return (
    <Card>
      <span className="sr-only">{strings.common.loading}</span>
      <Skeleton className="h-6 w-2/3" />
      <Skeleton className="mt-3 h-40 w-full" />
    </Card>
  );
}

function ReviewContent({ me, fileId }: { me: MeResponse; fileId: string }) {
  const profileId = me.member.id;
  const navigate = useNavigate();
  const online = useOnline();
  const today = useToday();
  const refresh = useTrainingRefresh(profileId);
  const { units, timeZone } = useActivityBasics(me);
  const file = useActivityFile(profileId, fileId);
  const files = useActivityFiles(profileId, online);
  const shoes = useShoes(profileId);
  const programs = usePrograms(profileId);
  const queryClient = useQueryClient();
  const review = file.data?.file.review ?? null;
  const track = useActivityFileTrack(profileId, fileId, review?.hasPlaces === true);
  const [status, setStatus] = useState<"ready" | "saving" | "failed">("ready");
  const [removing, setRemoving] = useState(false);

  const waiting = (files.data?.files ?? []).filter((f) => f.status === "review");
  const index = waiting.findIndex((f) => f.id === fileId);
  const next = waiting.find((f) => f.id !== fileId) ?? null;

  if (file.data === undefined) {
    return file.isError ? (
      <ScreenProblem
        title={a.activity.failed.title}
        body={a.activity.failed.body}
        onRetry={() => void file.refetch()}
      />
    ) : (
      <Loading />
    );
  }
  const found = file.data?.file ?? null;
  if (found === null || found.status === "cancelled") {
    return (
      <ScreenProblem title={a.activity.failed.title} body={strings.activities.history.expired} />
    );
  }
  if (found.status === "saved" && found.activityId) {
    go(navigate, trainingLinks.activity(found.activityId), true);
    return <Loading />;
  }
  if (found.status !== "review" || review === null) {
    // Still being read, or failed: the add sheet says which.
    return <AddContent me={me} from="history" />;
  }
  const read = reviewViewOf(found.fileName, review, track.data ?? null, timeZone);
  // The program session it may do (§63.3), offered for a run, walk or hike alone.
  const enrolment = programs.data?.current ?? null;
  const offered = enrolment ? reviewSession(enrolment, read.date) : null;
  const view: ReviewView = {
    ...read,
    session: offered
      ? {
          label: strings.programs.sessionTitle(offered.week, offered.session),
          ticked: offered.ticked,
        }
      : null,
  };

  // Ticked, the saved activity does the session, at the program's version read; a mark that
  // fails leaves the activity saved, and the session's "Use an activity" still offers it.
  const doSession = async (activityId: string, sport: Sport) => {
    if (!enrolment || !offered || !wearsShoes(sport)) return;
    try {
      const answer = await markSession(profileId, enrolment.id, offered.key, {
        version: enrolment.version,
        mark: { kind: "activity", activityId },
      });
      queryClient.setQueryData(keys.programs(profileId), {
        ...programs.data,
        current: answer.enrolment,
      });
    } catch {
      void queryClient.invalidateQueries({ queryKey: keys.programs(profileId) });
    }
  };

  const afterSave = (activityId: string) => {
    void refresh();
    if (next) go(navigate, trainingLinks.review(next.id), true);
    else go(navigate, trainingLinks.activity(activityId), true);
  };

  return (
    <ReviewScreen
      key={fileId}
      review={view}
      shoes={shoeChoices(shoes.data?.shoes ?? [], units.distance)}
      units={units}
      today={today}
      position={
        waiting.length > 1 && index >= 0 ? { index: index + 1, total: waiting.length } : null
      }
      status={status}
      removing={removing}
      offline={!online}
      onSave={(draft: ReviewDraft) => {
        setStatus("saving");
        saveActivityFile(profileId, fileId, saveRequestOf(draft, timeZone))
          .then(async ({ activity }) => {
            if (draft.sessionTicked) await doSession(activity.id, activity.sport);
            afterSave(activity.id);
          })
          .catch(() => setStatus("failed"));
      }}
      onSaveAll={() => {
        // Every file waiting, each with what review filled in (§63.3).
        setStatus("saving");
        void (async () => {
          let last: string | null = null;
          for (const each of waiting) {
            if (!each.review) continue;
            const v = reviewViewOf(each.fileName, each.review, null, timeZone);
            try {
              const { activity } = await saveActivityFile(
                profileId,
                each.id,
                saveRequestOf({ ...v, sessionTicked: false }, timeZone),
              );
              last = activity.id;
            } catch {
              setStatus("failed");
              void refresh();
              return;
            }
          }
          void refresh();
          go(navigate, last ? trainingLinks.activity(last) : trainingLinks.history, true);
        })();
      }}
      onAskRemove={() => setRemoving(true)}
      onRemove={() => {
        setRemoving(false);
        void removeActivityFile(profileId, fileId).finally(() => {
          void refresh();
          go(navigate, next ? trainingLinks.review(next.id) : trainingLinks.history, true);
        });
      }}
      onKeep={() => setRemoving(false)}
    />
  );
}

export function ReviewPage({ fileId }: { fileId: string }) {
  return (
    <TrainingFrame title={a.review.title} back={HISTORY_BACK}>
      {(me) => <ReviewContent key={`${me.member.id}-${fileId}`} me={me} fileId={fileId} />}
    </TrainingFrame>
  );
}

// An activity (§64) and its track (§66).

/** The member's zones today, worked out on the phone as the server would (§67.1), or null while unknown. */
function useZonesToday(me: MeResponse, today: LocalDate): ResolvedZones | null {
  const profileId = me.member.id;
  const settings = useSettings(profileId);
  const profile = useProfile(profileId, today);
  const tests = useLatestTests(profileId);
  const resting = useLatestRestingHeartRate(profileId, today);
  if (!settings.data || profile.data === undefined) return null;
  const zones = trainingSettingsOf(settings.data.settings).zones;
  return zonesOn(zones, today, {
    birthDate: profile.data.profile?.birthDate ?? null,
    testedMax: tests.data?.latest.max_heart_rate?.value ?? null,
    restingFromCheckIn: resting.data?.beats ?? null,
  });
}

/** How long "Work out again" waits for the job before it says nothing more. */
const ZONES_WAIT_MS = 30_000;

function ActivityContent({ me, id }: { me: MeResponse; id: string }) {
  const profileId = me.member.id;
  const navigate = useNavigate();
  const online = useOnline();
  const today = useToday();
  const queryClient = useQueryClient();
  const refresh = useTrainingRefresh(profileId);
  const { units, weatherUnits, timeZone } = useActivityBasics(me);
  const activity = useActivity(profileId, id);
  const found = activity.data?.activity ?? null;
  const drawn = found?.hasTrack === true && found.hasPlaces;
  const track = useActivityTrack(profileId, id, drawn && online);
  const shoes = useShoes(profileId);
  const zonesToday = useZonesToday(me, today);
  const map = useMap(profileId);
  const [sheet, setSheet] = useState<ActivitySheet>(null);
  const [workingSince, setWorkingSince] = useState<string | null>(null);
  const [view, setView] = useState<MapView>("map");
  const [mapFailed, setMapFailed] = useState(false);

  // While zones are worked out again, the activity is asked for until they change.
  useEffect(() => {
    if (workingSince === null) return;
    const timer = setInterval(() => void activity.refetch(), 2000);
    const stop = setTimeout(() => setWorkingSince(null), ZONES_WAIT_MS);
    return () => {
      clearInterval(timer);
      clearTimeout(stop);
    };
  }, [workingSince, activity]);
  useEffect(() => {
    if (workingSince !== null && found && found.updatedAt > workingSince) setWorkingSince(null);
  }, [found, workingSince]);

  if (activity.data === undefined) {
    return (
      <ActivityScreen
        activity={activity.isError ? "failed" : "loading"}
        units={units}
        timeZone={timeZone}
        sheet={null}
        offline={!online}
        actions={NO_ACTIONS(() => void activity.refetch())}
      />
    );
  }
  if (found === null) {
    return <ScreenProblem title={a.activity.failed.title} body={a.activity.failed.body} />;
  }

  const trackState: TrackState = track.data
    ? { kind: "shown", track: track.data }
    : !online
      ? { kind: "offline" }
      : track.isError
        ? { kind: "failed" }
        : { kind: "loading" };
  const pair = (shoes.data?.shoes ?? []).find((shoe) => shoe.id === found.shoeId) ?? null;
  const shown = viewOf(found, {
    timeZone,
    weatherUnits,
    track: trackState,
    zones: zonesStateOf(found, zonesToday, workingSince !== null, trainingLinks.zones),
    shoes: pair ? { name: pair.name, link: trainingLinks.shoe(pair.id) } : null,
  });
  const installMap = map.data?.map ?? null;
  const bounds = track.data ? trackBounds(track.data) : null;
  const mapState = mapStateFor(installMap, bounds, view, mapFailed);

  return (
    <ActivityScreen
      activity={shown}
      units={units}
      timeZone={timeZone}
      map={mapState}
      mapLayer={
        mapState === "map" && installMap && bounds ? (
          <Suspense fallback={null}>
            <MapLayer
              profileId={profileId}
              map={installMap}
              bounds={bounds}
              onFailed={() => setMapFailed(true)}
            />
          </Suspense>
        ) : undefined
      }
      sheet={sheet}
      offline={!online}
      actions={{
        onEdit: () => go(navigate, trainingLinks.editActivity(id)),
        onAskDelete: () => setSheet("delete"),
        onCloseSheet: () => setSheet(null),
        onDelete: () => {
          setSheet(null);
          void deleteActivity(profileId, id).then(() => {
            queryClient.removeQueries({ queryKey: keys.activity(profileId, id) });
            void refresh();
            go(navigate, trainingLinks.history, true);
          });
        },
        onZonesAgain: () => {
          setWorkingSince(found.updatedAt);
          zonesAgain(profileId, id, newId()).catch(() => setWorkingSince(null));
        },
        // Programs and tests are connected by T3.25.
        onUseAsTest: () => undefined,
        onUseForSession: () => undefined,
        onRetryTrack: () => void track.refetch(),
        onRetry: () => void activity.refetch(),
        onMap: (next) => setView(next),
      }}
    />
  );
}

const NO_ACTIONS = (onRetry: () => void) => ({
  onEdit: () => undefined,
  onAskDelete: () => undefined,
  onDelete: () => undefined,
  onCloseSheet: () => undefined,
  onZonesAgain: () => undefined,
  onUseAsTest: () => undefined,
  onUseForSession: () => undefined,
  onRetryTrack: () => undefined,
  onRetry,
  onMap: () => undefined,
});

/** The activity's name for the large title, once the phone has it (§64); History until then. */
function useActivityTitle(id: string): string {
  const me = useMe();
  const memberId = me.data?.member.id ?? "";
  const activity = useQuery({ ...activityQuery(memberId, id), enabled: memberId !== "" });
  const found = activity.data?.activity;
  return found && me.data ? nameOf(found, me.data.member.timeZone) : strings.workout.history.title;
}

export function ActivityPage({ id }: { id: string }) {
  return (
    <TrainingFrame title={useActivityTitle(id)} back={HISTORY_BACK}>
      {(me) => <ActivityContent key={`${me.member.id}-${id}`} me={me} id={id} />}
    </TrainingFrame>
  );
}

// A typed activity, and Edit (§64, §65).

function EditorForm({
  me,
  activity,
  first,
  from,
  forSession = null,
}: {
  me: MeResponse;
  activity: Activity | null;
  first: ActivityDraft;
  from: ActivityFrom;
  forSession?: ForSession | null;
}) {
  const profileId = me.member.id;
  const navigate = useNavigate();
  const online = useOnline();
  const today = useToday();
  const queryClient = useQueryClient();
  const refresh = useTrainingRefresh(profileId);
  const { units, timeZone } = useActivityBasics(me);
  const shoes = useShoes(profileId);
  const programs = usePrograms(profileId);
  const guard = useLeaveGuard<ActivityDraft>(first);
  const [start, setStart] = useState({ draft: first, key: 0, row: activity });
  const [current, setCurrent] = useState(first);
  const [status, setStatus] = useState<"ready" | "saving" | "failed" | "conflict">("ready");
  const [id] = useState(() => newId());
  const row = start.row;
  const energyNow =
    row === null
      ? null
      : current.energy.trim() === "" && row.energySource === "typed"
        ? row.deviceKcal !== null
          ? { kcal: row.deviceKcal, source: "device" as const }
          : null
        : row.energy;

  // The activity does the session it was added for (§70.2), at the program's version read,
  // and the session's timer is put away. Not done, the activity is kept and the session's
  // "Use an activity" offers it.
  const doSession = async (activityId: string, session: ForSession): Promise<boolean> => {
    const enrolment = programs.data?.current ?? null;
    if (!enrolment || enrolment.program !== session.program) return false;
    try {
      const answer = await markSession(profileId, enrolment.id, session.session, {
        version: enrolment.version,
        mark: { kind: "activity", activityId },
      });
      queryClient.setQueryData(keys.programs(profileId), {
        ...programs.data,
        current: answer.enrolment,
      });
      const kept = readTimerFor(localStorage, profileId);
      if (kept?.program === session.program && kept.session === session.session) {
        keepTimerFor(localStorage, profileId, null, null);
      }
      return true;
    } catch {
      void queryClient.invalidateQueries({ queryKey: keys.programs(profileId) });
      return false;
    }
  };

  const save = (draft: ActivityDraft) => {
    setStatus("saving");
    const request = row
      ? updateActivity(profileId, row.id, updateRequestOf(draft, row, timeZone, units))
      : createTypedActivity(profileId, typedRequestOf(draft, id, timeZone, units));
    request
      .then(async ({ activity: saved }) => {
        guard.allow();
        queryClient.setQueryData(keys.activity(profileId, saved.id), { activity: saved });
        const done = row === null && forSession ? await doSession(saved.id, forSession) : false;
        void refresh();
        go(
          navigate,
          done && forSession
            ? trainingLinks.session(forSession.program, forSession.session)
            : trainingLinks.activity(saved.id),
          true,
        );
      })
      .catch((error) => {
        const now = conflictOf(error, (body) => (body as { activity?: Activity }).activity ?? null);
        if (now) {
          const again = draftOfActivity(now, timeZone, units);
          guard.restart(again);
          setStart({ draft: again, key: start.key + 1, row: now });
          setStatus("conflict");
        } else {
          setStatus("failed");
        }
      });
  };

  return (
    <ActivityEditorScreen
      key={start.key}
      initial={start.draft}
      kind={row?.source === "file" ? "file" : "typed"}
      isNew={row === null}
      today={today}
      units={units}
      shoes={shoeChoices(shoes.data?.shoes ?? [], units.distance)}
      energyNow={energyNow}
      status={status}
      offline={!online}
      confirmDiscard={guard.confirmDiscard}
      onChange={(draft) => {
        setCurrent(draft);
        guard.onChange(draft);
      }}
      onSave={save}
      onEnergyBack={() => {
        // Empty is the device's figure or the estimate (§64): the field is cleared.
        setStart({ draft: { ...current, energy: "" }, key: start.key + 1, row });
      }}
      onKeepEditing={guard.onKeepEditing}
      onDiscard={() => {
        guard.onDiscard();
        if (!row) {
          go(
            navigate,
            forSession
              ? trainingLinks.session(forSession.program, forSession.session)
              : ADD_BACK[from],
            true,
          );
        }
      }}
    />
  );
}

function EditorContent({
  me,
  id,
  from,
  forSession = null,
}: {
  me: MeResponse;
  id: string | null;
  from: ActivityFrom;
  forSession?: ForSession | null;
}) {
  const profileId = me.member.id;
  const today = useToday();
  const { units, timeZone } = useActivityBasics(me);
  const activity = useActivity(profileId, id ?? "");
  const nowTime = useMemo(() => localParts(new Date().toISOString(), timeZone)[1], [timeZone]);
  if (id === null) {
    if (forSession) {
      return (
        <EditorForm
          me={me}
          activity={null}
          first={sessionDraft(forSession, timeZone)}
          from={from}
          forSession={forSession}
        />
      );
    }
    const first: ActivityDraft = {
      sport: null,
      date: today,
      startTime: nowTime,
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
    return <EditorForm me={me} activity={null} first={first} from={from} />;
  }
  if (activity.data === undefined) {
    return activity.isError ? (
      <ScreenProblem
        title={a.activity.failed.title}
        body={a.activity.failed.body}
        onRetry={() => void activity.refetch()}
      />
    ) : (
      <Loading />
    );
  }
  const found = activity.data?.activity ?? null;
  if (found === null) {
    return <ScreenProblem title={a.activity.failed.title} body={a.activity.failed.body} />;
  }
  return (
    <EditorForm
      me={me}
      activity={found}
      first={draftOfActivity(found, timeZone, units)}
      from={from}
    />
  );
}

export function ActivityEditorPage({ id }: { id: string }) {
  return (
    <TrainingFrame
      title={a.editor.editTitle}
      back={{ label: strings.workout.history.title, target: trainingLinks.activity(id) }}
    >
      {(me) => <EditorContent key={`${me.member.id}-${id}`} me={me} id={id} from="history" />}
    </TrainingFrame>
  );
}
