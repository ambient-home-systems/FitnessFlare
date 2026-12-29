import {
  type ExerciseSettings,
  LIMITS,
  type LiftUnit,
  type MeResponse,
  newId,
  type OwnExercise,
  parseExerciseRef,
  routineOnDay,
  type TrainingSettings,
  trainingSettingsOf,
} from "@fitnessflare/schema";
import { useQueryClient } from "@tanstack/react-query";
import { Navigate, useNavigate } from "@tanstack/react-router";
import { type ReactNode, useMemo, useRef, useState } from "react";
import { z } from "zod";
import { useTestResults } from "../../api/fitness";
import { conflictOf } from "../../api/foods";
import { keys } from "../../api/queries";
import { putSettings } from "../../api/settings";
import { useSettings } from "../../api/today";
import {
  archiveExercise,
  catalogImageUrl,
  createExercise,
  putExerciseSettings,
  updateExercise,
  useCatalogExercise,
  useExerciseHistory,
  useExerciseRecords,
  useOwnExercise,
} from "../../api/training";
import { useOnline } from "../../api/useOnline";
import { useWeatherOn } from "../../api/weather";
import { isOpen, isWaiting, useWaitingWorkouts } from "../../api/workoutStore";
import { SignedInFrame } from "../../shell/SignedInFrame";
import { strings } from "../../strings";
import type { Target } from "../../ui/AppLink";
import { Notice } from "../../ui/Notice";
import { ScreenProblem } from "../../ui/ScreenProblem";
import { useLeaveGuard } from "../foods/useLeaveGuard";
import { useToday } from "../today/useToday";
import { filterExercises } from "./format";
import {
  catalogDetail,
  exerciseDraftOf,
  exerciseFields,
  NEW_EXERCISE,
  ownDetail,
  settingsRequest,
} from "./fromServer";
import { ExerciseEditorScreen } from "./library/ExerciseEditorScreen";
import { ExerciseScreen } from "./library/ExerciseScreen";
import { type FilterKind, LibraryScreen, ListLoading } from "./library/LibraryScreen";
import { trainingLinks } from "./links";
import { TrainingScreen } from "./TrainingScreen";
import {
  type SettingKey,
  type SettingStatus,
  TrainingSettingsScreen,
  type TrainingSettingsView,
  usualSetOf,
} from "./TrainingSettingsScreen";
import type {
  EditorStatus,
  ExerciseDetail,
  ExerciseDraft,
  ExerciseSettingsView,
  LibraryFilters,
  SettingsStatus,
} from "./types";
import { useAlerts } from "./useAlerts";
import { useTrainingData, useTrainingRefresh } from "./useTrainingData";
import { workoutLink } from "./workout/addresses";
import { ExerciseRecords } from "./workout/ExerciseRecords";
import { minutesGone } from "./workout/format";
import { exerciseHistoryOf } from "./workout/records";

const t = strings.training;

/** The frame every Training page is drawn in: Training's place along the bottom (§39). */
export function TrainingFrame({
  title,
  back,
  children,
}: {
  title: string;
  back?: { label: string; target: Target };
  children: (me: MeResponse) => ReactNode;
}) {
  return (
    <SignedInFrame place="training" title={title} back={back}>
      {(me) => children(me)}
    </SignedInFrame>
  );
}

export const PLACE_BACK = { label: t.place.back, target: trainingLinks.place };

// The Training place (§39).

function PlaceContent({ me }: { me: MeResponse }) {
  const profileId = me.member.id;
  const today = useToday();
  const data = useTrainingData(profileId, today);
  const records = useWaitingWorkouts(profileId);
  const open = records.find(isOpen) ?? null;
  const routines = data.routines.data?.routines ?? [];
  const plannedId = routineOnDay(data.plans.data?.plans ?? [], today);
  const planned = routines.find((routine) => routine.id === plannedId) ?? null;
  // Offered until a workout from it is finished that day (§40).
  const doneToday = (data.workouts.data?.workouts ?? []).some(
    (w) =>
      w.workout.deletedAt === null &&
      w.workout.localDate === today &&
      w.workout.endedAt !== null &&
      w.workout.routineId === plannedId,
  );
  return (
    <TrainingScreen
      open={
        open
          ? {
              name: open.workout.name,
              minutes: t.minutes(minutesGone(open.workout.startedAt, new Date().toISOString())),
              resume: trainingLinks.workout(open.id),
            }
          : null
      }
      planToday={
        planned && !doneToday
          ? {
              name: planned.name,
              start: trainingLinks.start(planned.id),
            }
          : null
      }
      waiting={records.filter((record) => isWaiting(record) && !isOpen(record)).length}
      links={{
        start: trainingLinks.start(),
        waiting: trainingLinks.waiting,
        routines: trainingLinks.routines,
        plan: trainingLinks.plan,
        history: trainingLinks.history,
        exercises: trainingLinks.exercises,
        timers: trainingLinks.timers,
        settings: trainingLinks.settings,
        // Shoes (T3.24, feature spec §68).
        shoes: trainingLinks.shoes,
        tests: trainingLinks.tests,
        programs: trainingLinks.programs,
      }}
    />
  );
}

/** The Training place (feature spec §39): Start or Resume, then a row a part of Training. */
export function TrainingPlacePage() {
  return (
    <TrainingFrame title={t.place.title}>
      {(me) => <PlaceContent key={me.member.id} me={me} />}
    </TrainingFrame>
  );
}

// The library (§41.1).

const ALL: LibraryFilters = { muscle: null, equipment: null, whose: "all" };

function LibraryContent({ me }: { me: MeResponse }) {
  const profileId = me.member.id;
  const today = useToday();
  const online = useOnline();
  const data = useTrainingData(profileId, today);
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState(ALL);
  const [sheet, setSheet] = useState<FilterKind | null>(null);
  const list = data.library;
  return (
    <LibraryScreen
      exercises={typeof list === "string" ? list : filterExercises(list, filters, query)}
      query={query}
      filters={filters}
      catalogSetUp={data.catalogSetUp}
      offline={!online}
      openFilter={sheet}
      links={{
        exercise: trainingLinks.exercise,
        newExercise: trainingLinks.newExercise(),
        newNamed: (name) => trainingLinks.newExercise({ name }),
      }}
      onQuery={setQuery}
      onFilters={setFilters}
      onOpenFilter={setSheet}
      onRetry={() => {
        for (const part of [data.catalog, data.exercises, data.exerciseSettings]) {
          if (part.isError) void part.refetch();
        }
      }}
    />
  );
}

/** The exercise library (feature spec §41.1), searched on the phone, so it works with no connection. */
export function ExerciseLibraryPage() {
  return (
    <TrainingFrame title={t.library.title} back={PLACE_BACK}>
      {(me) => <LibraryContent key={me.member.id} me={me} />}
    </TrainingFrame>
  );
}

// An exercise (§41.2 to §41.4).

type Removing = "asking" | "busy";

/** The member's settings for an exercise, saved whole; a 409 tries once more on the row it carries. */
async function saveSettings(
  profileId: string,
  ref: string,
  row: ExerciseSettings | undefined,
  change: Partial<ExerciseSettingsView & { starred: boolean }>,
): Promise<void> {
  try {
    await putExerciseSettings(profileId, ref, settingsRequest(row, change));
  } catch (error) {
    const now = conflictOf(error, (body) => {
      const parsed = z
        .object({ settings: z.object({ version: z.number() }).passthrough() })
        .safeParse(body);
      return parsed.success ? (parsed.data.settings as unknown as ExerciseSettings) : null;
    });
    if (!now) throw error;
    await putExerciseSettings(profileId, ref, settingsRequest(now, change));
  }
}

function ExerciseContent({ me, exerciseRef }: { me: MeResponse; exerciseRef: string }) {
  const profileId = me.member.id;
  const today = useToday();
  const online = useOnline();
  const navigate = useNavigate();
  const refresh = useTrainingRefresh(profileId);
  const data = useTrainingData(profileId, today);
  const parts = parseExerciseRef(exerciseRef);
  const catalogId = parts?.kind === "catalog" ? parts.id : "";
  const ownId = parts?.kind === "own" ? parts.id : "";
  const whole = useCatalogExercise(profileId, catalogId, catalogId !== "");
  const own = useOwnExercise(profileId, ownId, ownId !== "");
  const [status, setStatus] = useState<SettingsStatus>("idle");
  const [removing, setRemoving] = useState<Removing | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const row = data.byRef.get(exerciseRef);
  const recordsAnswer = useExerciseRecords(profileId, exerciseRef);
  const historyAnswer = useExerciseHistory(profileId, exerciseRef);
  const tests = useTestResults(
    profileId,
    "one_rep_max",
    recordsAnswer.data?.records === "weight_reps" ? exerciseRef : null,
  );

  const exercise: ExerciseDetail | "loading" | "failed" | "gone" = (() => {
    if (!parts) return "gone";
    if (parts.kind === "catalog") {
      if (whole.data)
        return catalogDetail(whole.data.exercise, row, (id) => catalogImageUrl(profileId, id));
      if (whole.data === null) return "gone";
      // With no connection, the short form the phone keeps: instructions need one.
      const summary = data.catalog.data?.exercises.find((e) => e.ref === exerciseRef);
      if (summary && (whole.isError || !online)) return catalogDetail(summary, row, () => "");
      return whole.isError ? "failed" : "loading";
    }
    if (own.data) return ownDetail(own.data.exercise, row);
    if (own.data === null) return "gone";
    const kept = data.exercises.data?.exercises.find((e) => e.ref === exerciseRef);
    if (kept) return ownDetail(kept, row);
    return own.isError ? "failed" : "loading";
  })();

  const change = (next: Partial<ExerciseSettingsView & { starred: boolean }>, quiet = false) => {
    if (!quiet) setStatus("saving");
    saveSettings(profileId, exerciseRef, row, next)
      .then(() => {
        if (!quiet) setStatus("saved");
        void refresh();
      })
      .catch(() => {
        if (!quiet) setStatus("failed");
        void refresh();
      });
  };

  const remove = () => {
    if (parts?.kind !== "own") return;
    setRemoving("busy");
    archiveExercise(profileId, parts.id)
      .then(() => {
        void refresh();
        void navigate({ to: trainingLinks.exercises.to, replace: true } as never);
      })
      .catch(() => {
        setRemoving(null);
        setProblem(t.routine.deleteFailed);
      });
  };

  // Its records and history (§47, §41.2), read from the server each time: they
  // are worked out when read, so the phone keeps none of them.
  const liftUnits = { weight: data.units.lift, distance: data.units.distance };
  const history: ReactNode = (() => {
    if (recordsAnswer.data && historyAnswer.data) {
      const shown = exerciseHistoryOf({
        name: typeof exercise === "object" ? exercise.name : "",
        records: recordsAnswer.data,
        history: historyAnswer.data,
        link: (id) => workoutLink(id),
      });
      const latest = tests.data?.results[0];
      return (
        <ExerciseRecords
          history={shown}
          units={liftUnits}
          tested={
            latest && shown.records === "weight_reps"
              ? {
                  kg: latest.value,
                  day: latest.localDate,
                  link: trainingLinks.test("one_rep_max", exerciseRef),
                }
              : undefined
          }
        />
      );
    }
    if (!online) return <ExerciseRecords history="offline" units={liftUnits} />;
    if (recordsAnswer.isError || historyAnswer.isError) {
      return (
        <ExerciseRecords
          history="failed"
          units={liftUnits}
          onRetry={() => {
            void recordsAnswer.refetch();
            void historyAnswer.refetch();
          }}
        />
      );
    }
    return <ExerciseRecords history="loading" units={liftUnits} />;
  })();

  return (
    <>
      {problem ? <Notice problem>{problem}</Notice> : null}
      <ExerciseScreen
        exercise={exercise}
        history={typeof exercise === "object" ? history : undefined}
        units={data.units}
        settingsStatus={status}
        offline={!online}
        confirmDelete={removing !== null}
        links={{
          edit: trainingLinks.editExercise(exerciseRef),
          copy: trainingLinks.newExercise({ copy: exerciseRef }),
        }}
        onStar={() => typeof exercise === "object" && change({ starred: !exercise.starred }, true)}
        onSaveSettings={(view) => change(view)}
        onAskDelete={() => setRemoving("asking")}
        onDelete={remove}
        onKeep={() => setRemoving(null)}
        onRetry={() => {
          if (catalogId) void whole.refetch();
          if (ownId) void own.refetch();
        }}
      />
    </>
  );
}

/** One exercise (feature spec §41.2), titled with its name. */
export function ExercisePage({ exerciseRef }: { exerciseRef: string }) {
  return (
    <TrainingFrame
      title={t.library.title}
      back={{ label: t.exercise.back, target: trainingLinks.exercises }}
    >
      {(me) => <ExerciseContent key={me.member.id} me={me} exerciseRef={exerciseRef} />}
    </TrainingFrame>
  );
}

// A member's own exercise, new or changed (§41.4).

export type ExerciseEditorMode =
  | { mode: "new"; name?: string; copy?: string }
  | { mode: "edit"; exerciseRef: string };

function ExerciseForm({
  profileId,
  mode,
  first,
  takenNames,
  atCap,
}: {
  profileId: string;
  mode: ExerciseEditorMode;
  first: { exercise: OwnExercise | null; draft: ExerciseDraft };
  takenNames: string[];
  atCap: boolean;
}) {
  const online = useOnline();
  const navigate = useNavigate();
  const refresh = useTrainingRefresh(profileId);
  const [exercise, setExercise] = useState(first.exercise);
  const [start, setStart] = useState(first.draft);
  const guard = useLeaveGuard<ExerciseDraft>(start);
  const [status, setStatus] = useState<EditorStatus>("ready");
  // Made once, so saving again after a dropped answer makes one exercise.
  const id = useRef(newId());

  const save = (draft: ExerciseDraft) => {
    setStatus("saving");
    const fields = exerciseFields(draft);
    const request =
      mode.mode === "edit" && exercise
        ? updateExercise(profileId, exercise.id, {
            version: exercise.version,
            ...fields,
            archived: exercise.archived,
          })
        : createExercise(profileId, { id: id.current, ...fields });
    request
      .then(({ exercise: saved }) => {
        guard.allow();
        void refresh();
        void navigate({ to: trainingLinks.exercise(saved.ref).to, replace: true } as never);
      })
      .catch((error: unknown) => {
        const now = conflictOf(error, (body) => {
          const parsed = z.object({ exercise: z.unknown() }).safeParse(body);
          return parsed.success ? (parsed.data.exercise as OwnExercise) : null;
        });
        if (now) {
          const draft = exerciseDraftOf(now, false);
          guard.restart(draft);
          setExercise(now);
          setStart(draft);
          setStatus("conflict");
          return;
        }
        setStatus("failed");
      });
  };

  return (
    <ExerciseEditorScreen
      // A conflict starts the editor again from the exercise as it now stands.
      key={exercise ? `${exercise.id}:${exercise.version}` : "new"}
      initial={start}
      takenNames={takenNames}
      isNew={mode.mode === "new"}
      status={status}
      atCap={mode.mode === "new" && atCap}
      offline={!online}
      confirmDiscard={guard.confirmDiscard}
      onChange={guard.onChange}
      onSave={save}
      onKeepEditing={guard.onKeepEditing}
      onDiscard={guard.onDiscard}
    />
  );
}

function ExerciseEditorContent({ me, mode }: { me: MeResponse; mode: ExerciseEditorMode }) {
  const profileId = me.member.id;
  const today = useToday();
  const data = useTrainingData(profileId, today);
  const ref = mode.mode === "edit" ? mode.exerciseRef : (mode.copy ?? "");
  const parts = ref ? parseExerciseRef(ref) : null;
  const own = useOwnExercise(
    profileId,
    parts?.kind === "own" ? parts.id : "",
    parts?.kind === "own",
  );
  const takenNames = useMemo(
    () => (typeof data.library === "string" ? [] : data.library.map((item) => item.name)),
    [data.library],
  );
  const mine = (data.exercises.data?.exercises ?? []).filter((e) => e.mine).length;

  if (ref && !parts)
    return <ScreenProblem title={t.exercise.gone.title} body={t.exercise.gone.body} />;
  if (parts?.kind === "own") {
    if (own.data === undefined) {
      return own.isError ? (
        <ScreenProblem
          title={t.exercise.loadFailed.title}
          body={t.exercise.loadFailed.body}
          onRetry={() => void own.refetch()}
        />
      ) : (
        <ListLoading />
      );
    }
    if (own.data === null)
      return <ScreenProblem title={t.exercise.gone.title} body={t.exercise.gone.body} />;
    const exercise = own.data.exercise;
    // Only its maker changes an exercise; anyone else makes their own copy.
    if (mode.mode === "edit" && !exercise.mine) {
      const copy = trainingLinks.newExercise({ copy: exercise.ref });
      return <Navigate to={copy.to as "/"} search={copy.search as never} replace />;
    }
    return (
      <ExerciseForm
        profileId={profileId}
        mode={mode}
        first={{
          exercise: mode.mode === "edit" ? exercise : null,
          draft: exerciseDraftOf(exercise, mode.mode !== "edit"),
        }}
        takenNames={takenNames}
        atCap={mine >= LIMITS.ownExercises}
      />
    );
  }
  if (parts?.kind === "catalog") {
    const summary = data.catalog.data?.exercises.find((e) => e.ref === ref);
    if (!summary) {
      return data.catalog.isError || data.catalog.data ? (
        <ScreenProblem title={t.exercise.gone.title} body={t.exercise.gone.body} />
      ) : (
        <ListLoading />
      );
    }
    return (
      <ExerciseForm
        profileId={profileId}
        mode={{ mode: "new" }}
        first={{ exercise: null, draft: exerciseDraftOf(summary, true) }}
        takenNames={takenNames}
        atCap={mine >= LIMITS.ownExercises}
      />
    );
  }
  return (
    <ExerciseForm
      profileId={profileId}
      mode={mode}
      first={{
        exercise: null,
        draft: { ...NEW_EXERCISE, name: mode.mode === "new" ? (mode.name ?? "") : "" },
      }}
      takenNames={takenNames}
      atCap={mine >= LIMITS.ownExercises}
    />
  );
}

/** The editor of a member's own exercise (feature spec §41.4): new, a copy, or changed. */
export function ExerciseEditorPage(mode: ExerciseEditorMode) {
  return (
    <TrainingFrame
      title={mode.mode === "edit" ? t.editor.editTitle : t.editor.newTitle}
      back={{ label: t.editor.cancel, target: trainingLinks.exercises }}
    >
      {(me) => <ExerciseEditorContent key={me.member.id} me={me} mode={mode} />}
    </TrainingFrame>
  );
}

// Training settings (§54).

/** The zones row's line (§67): the maximum they come from, own zones, or not set up. */
function zonesLine(zones: TrainingSettings["zones"]): string {
  const z = strings.activities.zones;
  if (zones.method === "own") return zones.own ? z.rowOwn : z.rowNotSet;
  if (zones.maxFrom === "typed" && zones.maxTyped) return z.rowSet(zones.maxTyped);
  return zones.maxFrom === "age" ? z.rowAge : z.rowTested;
}

function SettingsContent({ me, view }: { me: MeResponse; view: TrainingSettingsView }) {
  const profileId = me.member.id;
  const online = useOnline();
  const queryClient = useQueryClient();
  const settings = useSettings(profileId);
  const [status, setStatus] = useState<SettingStatus>(null);
  const [offer, setOffer] = useState<LiftUnit | null>(null);
  const current = settings.data?.settings;
  const training = current ? trainingSettingsOf(current) : null;
  // The member's own weather switch is drawn only when the install has weather on (§75.2).
  const weatherOn = useWeatherOn(profileId).data?.on === true;
  // Alerts on a locked phone, for this phone (plan §8.1, T3.34).
  const alerts = useAlerts(profileId);

  /** Each setting saves on its own (§54), the whole settings naming the version read. */
  const save = (key: SettingKey, patch: Partial<TrainingSettings>) => {
    if (!settings.data || !training) return;
    setStatus({ key, state: "saving" });
    const next = { ...settings.data.settings, training: { ...training, ...patch } };
    putSettings(profileId, { version: settings.data.version, settings: next })
      .then((saved) => {
        queryClient.setQueryData(keys.settings(profileId), saved);
        setStatus({ key, state: "saved" });
      })
      .catch(() => {
        setStatus({ key, state: "failed" });
        void settings.refetch();
      });
  };

  return (
    <TrainingSettingsScreen
      settings={training ?? (settings.isError ? "failed" : "loading")}
      view={view}
      status={status}
      offline={!online}
      // Whether this phone plays the tone and keeps the screen awake is checked on an iPhone with T3.14 and T3.15.
      cannot={[]}
      offer={offer}
      alerts={{ state: alerts.state, onChange: alerts.onChange }}
      links={{
        plates: trainingLinks.plates,
        // Heart-rate zones (T3.24, feature spec §67), with what is set.
        zones: training
          ? { target: trainingLinks.zones, line: zonesLine(training.zones) }
          : undefined,
      }}
      onChange={(key, patch) => {
        if (
          key === "weightUnit" &&
          patch.weightUnit &&
          training &&
          patch.weightUnit !== training.weightUnit
        ) {
          setOffer(patch.weightUnit);
        }
        save(key, patch);
      }}
      onTakeOffer={() => {
        if (offer) save("plates", { ...usualSetOf(offer), plateUnit: offer });
        setOffer(null);
      }}
      onDeclineOffer={() => setOffer(null)}
      onRetry={() => void settings.refetch()}
      weather={
        weatherOn && training
          ? { on: training.weather, onChange: (on) => save("weather", { weather: on }) }
          : undefined
      }
    />
  );
}

/** Training settings (feature spec §54), and the plates owned. */
export function TrainingSettingsPage({ view }: { view: TrainingSettingsView }) {
  const s = strings.trainingSettings;
  return (
    <TrainingFrame
      title={view === "plates" ? s.platesTitle : s.title}
      back={view === "plates" ? { label: s.title, target: trainingLinks.settings } : PLACE_BACK}
    >
      {(me) => <SettingsContent key={me.member.id} me={me} view={view} />}
    </TrainingFrame>
  );
}
