import {
  addDays,
  LIMITS,
  type MeResponse,
  newId,
  planInForce,
  type Routine,
  RoutineResponse,
  usualStepKg,
} from "@fitnessflare/schema";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useMemo, useRef, useState } from "react";
import { conflictOf } from "../../api/foods";
import { useMe } from "../../api/queries";
import {
  createRoutine,
  deleteRoutine,
  routinesQuery,
  updateRoutine,
  workoutsQuery,
} from "../../api/training";
import { useOnline } from "../../api/useOnline";
import { strings } from "../../strings";
import { Notice } from "../../ui/Notice";
import { ScreenProblem } from "../../ui/ScreenProblem";
import { useLeaveGuard } from "../foods/useLeaveGuard";
import { useToday } from "../today/useToday";
import {
  lastUsedByRoutine,
  newItem,
  type RoutineContext,
  routineFields,
  routineView,
  timerChoices,
  timerValueOf,
} from "./fromServer";
import { ExerciseChooserSheet } from "./library/ExerciseChooserSheet";
import { ListLoading } from "./library/LibraryScreen";
import { trainingLinks } from "./links";
import { itemDrafts, type RoutineDraft, RoutineEditorScreen } from "./routines/RoutineEditorScreen";
import { DeleteRoutineSheet, RoutineScreen, RoutinesScreen } from "./routines/RoutineScreens";
import { PLACE_BACK, TrainingFrame } from "./TrainingPages";
import type { EditorStatus } from "./types";
import { useTrainingData, useTrainingRefresh } from "./useTrainingData";

const t = strings.training;

/** What a routine's view is drawn with: units, the library the phone holds, the plan, when each was used. */
function useRoutineContext(profileId: string) {
  const today = useToday();
  const data = useTrainingData(profileId, today);
  // When each routine was last used: the longest range one request reads, with a
  // connection; the phone's seven days without one.
  const month = useQuery(
    workoutsQuery(profileId, addDays(today, -(LIMITS.workoutRangeDays - 1)), today),
  );
  const plans = data.plans.data?.plans ?? [];
  const context: RoutineContext = useMemo(
    () => ({
      units: data.units,
      catalog: data.catalog.data?.exercises,
      own: data.exercises.data?.exercises,
      settings: data.byRef,
      plan: planInForce(plans, today),
      lastUsed: lastUsedByRoutine(month.data?.workouts ?? data.workouts.data?.workouts ?? []),
      timerLink: trainingLinks.timers,
    }),
    [data, plans, today, month.data],
  );
  return { data, context, today };
}

// The list (§49).

function RoutinesContent({ me }: { me: MeResponse }) {
  const profileId = me.member.id;
  const online = useOnline();
  const { data, context } = useRoutineContext(profileId);
  const list = data.routines.data?.routines;
  return (
    <RoutinesScreen
      routines={
        list
          ? list
              .filter((routine) => !routine.archived)
              .map((routine) => routineView(routine, context))
          : data.routines.isError
            ? "failed"
            : "loading"
      }
      offline={!online}
      atCap={(list?.length ?? 0) >= LIMITS.routines}
      links={{ routine: trainingLinks.routine, newRoutine: trainingLinks.newRoutine }}
      onRetry={() => void data.routines.refetch()}
    />
  );
}

export function RoutinesPage() {
  return (
    <TrainingFrame title={t.routines.title} back={PLACE_BACK}>
      {(me) => <RoutinesContent key={me.member.id} me={me} />}
    </TrainingFrame>
  );
}

// A routine opened (§49).

function RoutineContent({ me, id }: { me: MeResponse; id: string }) {
  const profileId = me.member.id;
  const online = useOnline();
  const navigate = useNavigate();
  const refresh = useTrainingRefresh(profileId);
  const { data, context } = useRoutineContext(profileId);
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const copyId = useRef(newId());
  const list = data.routines.data?.routines;
  const routine = list?.find((r) => r.id === id);

  if (list && !routine)
    return <ScreenProblem title={t.routine.gone.title} body={t.routine.gone.body} />;
  const view = routine
    ? routineView(routine, context)
    : data.routines.isError
      ? "failed"
      : "loading";

  const duplicate = () => {
    if (!routine) return;
    setProblem(null);
    createRoutine(profileId, {
      id: copyId.current,
      name: t.routine.copyName(routine.name).slice(0, LIMITS.nameLength),
      note: routine.note,
      items: routine.items,
      timer: routine.timer,
    })
      .then(({ routine: made }) => {
        copyId.current = newId();
        void refresh();
        void navigate({ to: trainingLinks.editRoutine(made.id).to } as never);
      })
      .catch(() => setProblem(t.routine.duplicateFailed));
  };

  const remove = () => {
    setAsking(false);
    deleteRoutine(profileId, id)
      .then(() => {
        void refresh();
        void navigate({ to: trainingLinks.routines.to, replace: true } as never);
      })
      .catch(() => setProblem(t.routine.deleteFailed));
  };

  return (
    <>
      {problem ? <Notice problem>{problem}</Notice> : null}
      <RoutineScreen
        routine={view}
        units={data.units}
        offline={!online}
        links={{
          start: trainingLinks.start(id),
          edit: trainingLinks.editRoutine(id),
        }}
        onDuplicate={duplicate}
        onAskDelete={() => setAsking(true)}
        onDelete={remove}
        onKeep={() => setAsking(false)}
        onRetry={() => void data.routines.refetch()}
      />
      {asking && typeof view === "object" ? (
        <DeleteRoutineSheet routine={view} onKeep={() => setAsking(false)} onDelete={remove} />
      ) : null}
    </>
  );
}

export function RoutinePage({ id }: { id: string }) {
  // Titled by its own name once it is read, as its mock is (§49).
  const memberId = useMe().data?.member.id;
  const routines = useQuery({
    ...routinesQuery(memberId ?? ""),
    enabled: memberId !== undefined,
  });
  const name = routines.data?.routines.find((routine) => routine.id === id)?.name;
  return (
    <TrainingFrame
      title={name ?? t.routines.title}
      back={{ label: t.routine.back, target: trainingLinks.routines }}
    >
      {(me) => <RoutineContent key={me.member.id} me={me} id={id} />}
    </TrainingFrame>
  );
}

// The editor (§49).

function RoutineForm({
  profileId,
  first,
}: {
  profileId: string;
  /** The routine as saved, or null for a new one. */
  first: Routine | null;
}) {
  const online = useOnline();
  const navigate = useNavigate();
  const refresh = useTrainingRefresh(profileId);
  const { data, context } = useRoutineContext(profileId);
  const [routine, setRoutine] = useState(first);
  const draftOf = (r: Routine | null): RoutineDraft =>
    r
      ? {
          name: r.name,
          note: r.note ?? "",
          items: itemDrafts(routineView(r, context).items, data.units),
          timer: timerValueOf(r),
        }
      : { name: "", note: "", items: [], timer: "" };
  const [draft, setDraft] = useState(() => draftOf(first));
  const guard = useLeaveGuard<RoutineDraft>(draft);
  const [status, setStatus] = useState<EditorStatus>("ready");
  /** Which item "Replace" was pressed on, or "add" for "Add exercise". */
  const [choosing, setChoosing] = useState<string | null>(null);
  const id = useRef(newId());

  const change = (next: RoutineDraft) => {
    setDraft(next);
    guard.onChange(next);
  };

  const add = (refs: string[]) => {
    const library = typeof data.library === "string" ? [] : data.library;
    const items = refs.flatMap((ref) => {
      const exercise = library.find((e) => e.ref === ref);
      if (!exercise) return [];
      const records =
        data.byRef.get(ref)?.records ??
        data.catalog.data?.exercises.find((e) => e.ref === ref)?.records ??
        data.exercises.data?.exercises.find((e) => e.ref === ref)?.records ??
        "weight_reps";
      const step = data.byRef.get(ref)?.stepKg ?? usualStepKg(data.units.lift);
      return [newItem(exercise, records, step, newId)];
    });
    if (choosing === "add" || choosing === null) {
      change({ ...draft, items: [...draft.items, ...items].slice(0, LIMITS.routineExercises) });
    } else {
      const [replacement] = items;
      change({
        ...draft,
        items: draft.items.map((item) =>
          item.id === choosing && replacement
            ? { ...replacement, id: item.id, superset: item.superset, note: item.note }
            : item,
        ),
      });
    }
    setChoosing(null);
  };

  const save = (typed: RoutineDraft) => {
    setStatus("saving");
    const fields = routineFields(typed, data.units, routine?.timer ?? null);
    const request = routine
      ? updateRoutine(profileId, routine.id, {
          version: routine.version,
          ...fields,
          archived: routine.archived,
        })
      : createRoutine(profileId, { id: id.current, ...fields });
    request
      .then(({ routine: saved }) => {
        guard.allow();
        void refresh();
        void navigate({ to: trainingLinks.routine(saved.id).to, replace: true } as never);
      })
      .catch((error: unknown) => {
        const now = conflictOf(error, (body) => {
          const parsed = RoutineResponse.safeParse(body);
          return parsed.success ? parsed.data.routine : null;
        });
        if (now) {
          // Changed elsewhere: start again from it as it now stands.
          const again = draftOf(now);
          guard.restart(again);
          setRoutine(now);
          setDraft(again);
          setStatus("conflict");
          return;
        }
        setStatus("failed");
      });
  };

  const library = typeof data.library === "string" ? [] : data.library;
  return (
    <>
      <RoutineEditorScreen
        draft={draft}
        units={data.units}
        timers={timerChoices(routine?.timer ?? null)}
        status={status}
        offline={!online}
        confirmDiscard={guard.confirmDiscard}
        newId={newId}
        onDraft={change}
        onAddExercise={() => setChoosing("add")}
        onReplace={(itemId) => setChoosing(itemId)}
        onSave={save}
        onKeepEditing={guard.onKeepEditing}
        onDiscard={guard.onDiscard}
      />
      {choosing ? (
        <ExerciseChooserSheet
          exercises={library}
          recent={data.recent}
          onAdd={add}
          onClose={() => setChoosing(null)}
        />
      ) : null}
    </>
  );
}

function RoutineEditorContent({ me, id }: { me: MeResponse; id: string | null }) {
  const profileId = me.member.id;
  const { data } = useRoutineContext(profileId);
  const list = data.routines.data?.routines;
  // The library and the units decide how sets are typed, so the editor waits for them.
  const ready =
    list !== undefined && data.settings.data !== undefined && typeof data.library !== "string";
  if (!ready) {
    if (data.routines.isError || data.library === "failed") {
      return (
        <ScreenProblem
          title={t.routine.loadFailed.title}
          body={t.routine.loadFailed.body}
          onRetry={() => void data.routines.refetch()}
        />
      );
    }
    return <ListLoading />;
  }
  const routine = id ? list.find((r) => r.id === id) : null;
  if (id && !routine)
    return <ScreenProblem title={t.routine.gone.title} body={t.routine.gone.body} />;
  return <RoutineForm profileId={profileId} first={routine ?? null} />;
}

export function RoutineEditorPage({ id }: { id: string | null }) {
  return (
    <TrainingFrame
      title={id ? t.routineEditor.editTitle : t.routineEditor.newTitle}
      back={{
        label: t.editor.cancel,
        target: id ? trainingLinks.routine(id) : trainingLinks.routines,
      }}
    >
      {(me) => <RoutineEditorContent key={me.member.id} me={me} id={id} />}
    </TrainingFrame>
  );
}
