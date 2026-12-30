import { hasWeight, LIMITS, ONE_REP_REPS, type SetKind } from "@fitnessflare/schema";
import { CircleSlash, Ellipsis, Plus } from "lucide-react";
import { Fragment, type ReactNode, useState } from "react";
import { strings } from "../../../strings";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { FIELD, TextField } from "../../../ui/Field";
import { Notice } from "../../../ui/Notice";
import { Sheet } from "../../../ui/Sheet";
import { UndoBand } from "../../today/DayParts";
import type { AlertOffer, NoAlert } from "../AlertParts";
import { clockText, lengthText, minutesGone, volumeText } from "./format";
import { RestBand } from "./RestBand";
import { type SetField, SetHeader, SetRow } from "./SetRow";
import { suggestionText } from "./suggestions";
import type {
  ExerciseView,
  RestView,
  SetView,
  TrainingUnits,
  WorkoutMode,
  WorkoutView,
} from "./types";
import { MenuSheet, SyncLine } from "./WorkoutParts";

const t = strings.workout;

/** The sheets the workout screen opens (§43). */
export type WorkoutSheet =
  | { kind: "menu" }
  | { kind: "rename" }
  | { kind: "card"; exerciseId: string }
  | { kind: "set"; setId: string }
  | { kind: "rest"; exerciseId: string }
  | { kind: "note"; exerciseId: string | null }
  | { kind: "superset"; exerciseId: string }
  | { kind: "discard" }
  | { kind: "delete" }
  | { kind: "finishLeft" }
  | { kind: "finishNothing" }
  | { kind: "stillGoing"; lastChange: string };

/** What the workout screen's presses do. Its page and the mock harness each say. */
export type WorkoutActions = {
  onSheet: (sheet: WorkoutSheet | null) => void;
  onTick: (setId: string) => void;
  onStart: (setId: string) => void;
  onAddSet: (exerciseId: string) => void;
  onAddExercise: () => void;
  onFinish: () => void;
  onFinishWithout: () => void;
  onDiscard: () => void;
  onWarmUps: (exerciseId: string) => void;
  onPlates: (exerciseId: string) => void;
  onGuide: () => void;
  onRestLess: () => void;
  onRestMore: () => void;
  onRestSkip: () => void;
  onUndo: () => void;
  onPutBack: () => void;
  onLetGo: () => void;
  onEdit: () => void;
  onDoneEditing: () => void;
  onAgain: () => void;
  onSaveRoutine: () => void;
  onDelete: () => void;
  /** A set's field typed and left, as typed. */
  onField: (setId: string, field: SetField, text: string) => void;
  /** The added or assisted switch of a set. */
  onSign: (setId: string) => void;
  onRename: (name: string) => void;
  /** A note on the workout (null) or on one exercise in it. */
  onNote: (exerciseId: string | null, text: string) => void;
  /** The rest after an exercise's sets, typed as a time. */
  onRest: (exerciseId: string, text: string) => void;
  onSuperset: (exerciseId: string, others: string[]) => void;
  onLeaveSuperset: (exerciseId: string) => void;
  onMove: (exerciseId: string, direction: -1 | 1) => void;
  onReplace: (exerciseId: string) => void;
  onRemoveExercise: (exerciseId: string) => void;
  onSetKind: (setId: string, kind: SetKind) => void;
  onRemoveSet: (setId: string) => void;
  /** A finished workout's day, start and length, as typed (§48). */
  onTimes: (times: { date: string; start: string; minutes: string }) => void;
};

/** A workout's exercises in order, the cards of a superset together under their letter (§43.4). */
function groupsOf(exercises: ExerciseView[]): { letter: string | null; items: ExerciseView[] }[] {
  const groups: { letter: string | null; items: ExerciseView[] }[] = [];
  for (const exercise of exercises) {
    const last = groups.at(-1);
    if (exercise.superset && last?.letter === exercise.superset) {
      last.items.push(exercise);
    } else {
      groups.push({ letter: exercise.superset, items: [exercise] });
    }
  }
  return groups;
}

/** The done sets and the sets still planned. */
function counts(workout: WorkoutView): { done: number; planned: number } {
  let done = 0;
  let planned = 0;
  for (const exercise of workout.exercises) {
    for (const set of exercise.sets) {
      if (set.done) done += 1;
      else planned += 1;
    }
  }
  return { done, planned };
}

/**
 * A workout (§43): logged as it happens, read once finished, and changed
 * afterwards (§48). Made for one hand, between sets: the next thing to do is
 * a full-width row, and ticking a set never needs the keyboard. It is kept on
 * the phone as each change is made, so nothing here needs a connection.
 */
export function WorkoutScreen({
  workout,
  mode,
  units,
  now,
  timeZone,
  effortOn,
  rest,
  restAlert,
  sound,
  next,
  sheet,
  undo,
  offline,
  routineTimer,
  timer,
  editDay,
  guide = true,
  actions,
}: {
  workout: WorkoutView;
  mode: WorkoutMode;
  units: TrainingUnits;
  now: string;
  timeZone: string;
  effortOn: boolean;
  /** Alerts on a locked phone on the rest band (T3.33): the one-time offer, or why there is no alert. */
  restAlert?: { offer?: AlertOffer; noAlert?: NoAlert };
  rest: RestView | null;
  /** Timers sound (§54). */
  sound: boolean;
  /** The set to do next, marked on its row. */
  next: string | null;
  sheet: WorkoutSheet | null;
  /** What was just removed, offered back for five seconds. */
  undo: string | null;
  offline: boolean;
  /** The timer of the routine the workout came from, by name, for the menu (§51). */
  routineTimer?: string;
  /** A routine's timer running above the exercises (§51): sets are ticked as usual and no rest starts. */
  timer?: ReactNode;
  /** Adding a workout to an earlier day (§48): the day is picked with its time. */
  editDay?: boolean;
  /** "Guide me" is offered in the menu (§52); connected with the guide (T3.15). */
  guide?: boolean;
  actions: WorkoutActions;
}) {
  const { done, planned } = counts(workout);
  const totalSets = workout.exercises.reduce((sum, exercise) => sum + exercise.sets.length, 0);
  const fullOfExercises = workout.exercises.length >= LIMITS.workoutExercises;
  const fullOfSets = totalSets >= LIMITS.workoutSets;
  const live = mode === "live";

  if (workout.deletedElsewhere) {
    return (
      <Notice
        action={
          <span className="flex gap-2">
            <Button variant="secondary" onClick={actions.onPutBack}>
              {t.elsewhere.putBack}
            </Button>
            <Button variant="plain" onClick={actions.onLetGo}>
              {t.elsewhere.letGo}
            </Button>
          </span>
        }
      >
        {t.elsewhere.deleted}
      </Notice>
    );
  }

  const exerciseOf = (id: string) => workout.exercises.find((exercise) => exercise.id === id);
  const setOf = (id: string) => {
    for (const exercise of workout.exercises) {
      const set = exercise.sets.find((row) => row.id === id);
      if (set) return { exercise, set };
    }
    return undefined;
  };

  return (
    <>
      {workout.changedElsewhere ? <Notice>{t.elsewhere.changed}</Notice> : null}

      <Card>
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <Header workout={workout} mode={mode} units={units} now={now} timeZone={timeZone} />
          </div>
          {live ? (
            <button
              type="button"
              onClick={() => actions.onSheet({ kind: "menu" })}
              aria-label={t.menu.title}
              className="transition-ff -mt-2 -mr-2 grid min-h-touch min-w-touch place-items-center rounded-sm text-accent hover:bg-surface-sunk"
            >
              <Ellipsis aria-hidden="true" size={24} />
            </button>
          ) : null}
        </div>
        {workout.sync.kind === "sent" ? null : (
          <div className="mt-2">
            <SyncLine
              sync={workout.sync}
              action={
                <Button variant="secondary" onClick={() => actions.onSheet({ kind: "discard" })}>
                  {t.sync.discard}
                </Button>
              }
            />
          </div>
        )}
        {mode === "edit" ? (
          <EditTimes
            key={`${workout.date} ${workout.startedAt} ${workout.endedAt}`}
            workout={workout}
            pickDay={editDay}
            timeZone={timeZone}
            onTimes={actions.onTimes}
          />
        ) : null}
        {workout.note && mode !== "edit" ? (
          <p className="mt-3 text-subhead">{workout.note}</p>
        ) : null}
      </Card>

      {timer && live ? timer : null}

      {workout.exercises.length === 0 ? (
        <Card>
          <p className="text-subhead text-ink-secondary">{t.empty}</p>
        </Card>
      ) : null}

      {groupsOf(workout.exercises).map((group, index) => (
        <Fragment key={group.items[0]?.id ?? index}>
          {group.letter && group.items.length > 1 ? (
            <section aria-label={t.superset.title(group.letter)} className="flex flex-col gap-2">
              <p className="px-1 pt-1 text-subhead">
                <span className="font-semibold">{t.superset.title(group.letter)}</span>
                <span className="text-ink-secondary"> · {t.superset.line}</span>
              </p>
              {group.items.map((exercise) => (
                <ExerciseCard
                  key={exercise.id}
                  exercise={exercise}
                  mode={mode}
                  units={units}
                  now={now}
                  effortOn={effortOn}
                  next={next}
                  fullOfSets={fullOfSets}
                  letter={group.letter}
                  actions={actions}
                />
              ))}
            </section>
          ) : (
            group.items.map((exercise) => (
              <ExerciseCard
                key={exercise.id}
                exercise={exercise}
                mode={mode}
                units={units}
                now={now}
                effortOn={effortOn}
                next={next}
                fullOfSets={fullOfSets}
                letter={null}
                actions={actions}
              />
            ))
          )}
        </Fragment>
      ))}

      {mode === "record" ? (
        <RecordActions offline={offline} actions={actions} />
      ) : (
        <div className="flex flex-col gap-2">
          <Button
            variant="secondary"
            full
            icon={<Plus aria-hidden="true" size={20} />}
            disabled={fullOfExercises}
            onClick={actions.onAddExercise}
          >
            {t.addExercise}
          </Button>
          {fullOfExercises ? (
            <p className="px-1 text-footnote text-ink-secondary">{t.caps.exercises}</p>
          ) : null}
          {fullOfSets ? (
            <p className="px-1 text-footnote text-ink-secondary">{t.caps.sets}</p>
          ) : null}
          {live ? (
            <Button full onClick={actions.onFinish}>
              {t.finish.action}
            </Button>
          ) : (
            <Button full onClick={actions.onDoneEditing}>
              {t.edit.done}
            </Button>
          )}
        </div>
      )}

      {rest && live && !timer ? (
        <>
          <div aria-hidden="true" className="h-24" />
          <RestBand
            rest={rest}
            now={now}
            sound={sound}
            onLess={actions.onRestLess}
            onMore={actions.onRestMore}
            onSkip={actions.onRestSkip}
            alertOffer={restAlert?.offer}
            noAlert={restAlert?.noAlert}
          />
        </>
      ) : null}
      {undo ? <UndoBand message={undo} onUndo={actions.onUndo} /> : null}

      <WorkoutSheets
        sheet={sheet}
        workout={workout}
        mode={mode}
        offline={offline}
        done={done}
        planned={planned}
        routineTimer={routineTimer}
        guide={guide}
        exerciseOf={exerciseOf}
        setOf={setOf}
        actions={actions}
      />
    </>
  );
}

/** The top of the workout: its name is the screen's title; here its time, day and numbers (§43.1, §48). */
function Header({
  workout,
  mode,
  units,
  now,
  timeZone,
}: {
  workout: WorkoutView;
  mode: WorkoutMode;
  units: TrainingUnits;
  now: string;
  timeZone: string;
}) {
  const started = timeOf(workout.startedAt, timeZone);
  if (mode === "live") {
    const minutes = minutesGone(workout.startedAt, now);
    return (
      <p className="text-subhead">
        <span className="text-title3 font-bold tabular-nums">
          {t.length(Math.floor(minutes / 60), minutes % 60)}
        </span>
        <span className="block text-ink-secondary">
          {workout.routineName ? t.startedFrom(started, workout.routineName) : t.startedAt(started)}
        </span>
      </p>
    );
  }
  const seconds = workout.endedAt
    ? (Date.parse(workout.endedAt) - Date.parse(workout.startedAt)) / 1000
    : 0;
  const { setsDone, volumeKg } = summaryOf(workout);
  return (
    <div className="text-subhead">
      <p className="font-semibold">{t.dayAt(strings.today.longDay(workout.date), started)}</p>
      <p className="text-ink-secondary">
        {t.summaryLine(lengthText(seconds), setsDone, volumeText(volumeKg, units.weight))}
      </p>
      {workout.routineName ? (
        <p className="text-ink-secondary">{t.fromRoutine(workout.routineName)}</p>
      ) : null}
    </div>
  );
}

/** Sets that count and their volume, as the phone works them out (§47). */
export function summaryOf(workout: WorkoutView): { setsDone: number; volumeKg: number } {
  let setsDone = 0;
  let volumeKg = 0;
  for (const exercise of workout.exercises) {
    for (const set of exercise.sets) {
      if (!set.done || set.kind === "warmup") continue;
      setsDone += 1;
      if (hasWeight(exercise.records) && set.weightKg !== null && set.reps !== null) {
        volumeKg += Math.max(0, set.weightKg) * set.reps;
      }
    }
  }
  return { setsDone, volumeKg };
}

/** A time of day in the member's zone: "12:16". */
function timeOf(moment: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone }).format(
    new Date(moment),
  );
}

/** Editing a finished workout: its start and length can be typed, and for one added, its day (§48). */
function EditTimes({
  workout,
  pickDay,
  timeZone,
  onTimes,
}: {
  workout: WorkoutView;
  pickDay?: boolean;
  timeZone: string;
  onTimes: WorkoutActions["onTimes"];
}) {
  const minutes = workout.endedAt
    ? Math.round((Date.parse(workout.endedAt) - Date.parse(workout.startedAt)) / 60_000)
    : 0;
  const [times, setTimes] = useState({
    date: workout.date,
    start: timeOf(workout.startedAt, timeZone),
    minutes: minutes > 0 ? String(minutes) : "",
  });
  const change = (next: Partial<typeof times>) => setTimes((was) => ({ ...was, ...next }));
  const leave = () => onTimes(times);
  return (
    <div className="mt-3 grid grid-cols-2 gap-3">
      {pickDay ? (
        <label className="col-span-2 block">
          <span className="mb-1 block text-subhead font-semibold">{t.edit.day}</span>
          <input
            type="date"
            value={times.date}
            onChange={(event) => change({ date: event.currentTarget.value })}
            onBlur={leave}
            className={FIELD}
          />
        </label>
      ) : null}
      <label className="block">
        <span className="mb-1 block text-subhead font-semibold">{t.edit.start}</span>
        <input
          type="time"
          value={times.start}
          onChange={(event) => change({ start: event.currentTarget.value })}
          onBlur={leave}
          className={FIELD}
        />
      </label>
      <TextField
        label={t.edit.minutes}
        inputMode="numeric"
        value={times.minutes}
        onChange={(value) => change({ minutes: value })}
        onBlur={leave}
      />
    </div>
  );
}

/** An exercise's card: its name, notes, the suggestion's line, its sets, and "Add set" (§43.1). */
function ExerciseCard({
  exercise,
  mode,
  units,
  now,
  effortOn,
  next,
  fullOfSets,
  letter,
  actions,
}: {
  exercise: ExerciseView;
  mode: WorkoutMode;
  units: TrainingUnits;
  now: string;
  effortOn: boolean;
  next: string | null;
  fullOfSets: boolean;
  letter: string | null;
  actions: WorkoutActions;
}) {
  let work = 0;
  const numbered = exercise.sets.map((set) => {
    if (set.kind === "work") work += 1;
    return { set, number: work };
  });
  const shown = mode === "record" ? numbered.filter(({ set }) => set.done) : numbered;
  return (
    <Card flush>
      <div className="flex items-start gap-2 pt-2 pr-1 pl-4">
        <div className="min-w-0 flex-1 py-2">
          <h2 className="text-body font-bold">
            {letter ? <span className="text-ink-secondary">{`${letter} · `}</span> : null}
            {exercise.name}
          </h2>
          {exercise.retired ? (
            <p className="mt-1 flex items-center gap-1.5 text-footnote font-semibold text-warn">
              <CircleSlash aria-hidden="true" size={16} />
              {t.retired}
            </p>
          ) : null}
          {exercise.memberNote ? (
            <p className="mt-1 text-subhead text-ink-secondary">{exercise.memberNote}</p>
          ) : null}
          {exercise.todayNote ? (
            <p className="mt-1 text-subhead">{t.todayNote(exercise.todayNote)}</p>
          ) : null}
          {exercise.suggestion && mode === "live" ? (
            <p className="mt-1 text-subhead text-ink-secondary">
              {suggestionText(exercise.suggestion, units)}
            </p>
          ) : null}
        </div>
        {mode === "record" ? null : (
          <button
            type="button"
            onClick={() => actions.onSheet({ kind: "card", exerciseId: exercise.id })}
            aria-label={t.card.menu(exercise.name)}
            className="transition-ff grid min-h-touch min-w-touch place-items-center rounded-sm text-accent hover:bg-surface-sunk"
          >
            <Ellipsis aria-hidden="true" size={24} />
          </button>
        )}
      </div>
      {shown.length > 0 ? (
        <>
          {mode === "record" ? null : <SetHeader records={exercise.records} units={units} />}
          <ul aria-label={t.card.sets(exercise.name)} className="pb-1">
            {shown.map(({ set, number }) => (
              <SetRow
                key={set.id}
                set={set}
                number={number}
                records={exercise.records}
                units={units}
                mode={mode}
                effortOn={effortOn}
                next={mode === "live" && next === set.id}
                now={now}
                onTick={() => actions.onTick(set.id)}
                onMenu={() => actions.onSheet({ kind: "set", setId: set.id })}
                onStart={() => actions.onStart(set.id)}
                onField={(field, text) => actions.onField(set.id, field, text)}
                onSign={() => actions.onSign(set.id)}
              />
            ))}
          </ul>
        </>
      ) : null}
      {exercise.records === "weight_reps" &&
      exercise.sets.some((set) => set.done && (set.reps ?? 0) > ONE_REP_REPS.max) ? (
        <p className="px-4 pb-3 text-footnote text-ink-secondary">{t.noEstimate}</p>
      ) : null}
      {mode === "record" ? null : (
        <div className="border-t border-rule px-2 py-1">
          <Button
            variant="plain"
            full
            icon={<Plus aria-hidden="true" size={20} />}
            disabled={fullOfSets}
            onClick={() => actions.onAddSet(exercise.id)}
          >
            {t.card.addSet}
          </Button>
        </div>
      )}
    </Card>
  );
}

/** A finished workout's actions (§48): Edit, Do it again, Save as a routine, Delete. */
function RecordActions({ offline, actions }: { offline: boolean; actions: WorkoutActions }) {
  return (
    <div className="flex flex-col gap-2">
      <Button full onClick={actions.onEdit}>
        {t.record.edit}
      </Button>
      <Button variant="secondary" full onClick={actions.onAgain}>
        {t.record.again}
      </Button>
      <Button variant="secondary" full disabled={offline} onClick={actions.onSaveRoutine}>
        {t.record.saveRoutine}
      </Button>
      {offline ? (
        <p className="px-1 text-footnote text-ink-secondary">{t.record.saveRoutineOffline}</p>
      ) : null}
      <Button
        variant="plain"
        className="text-danger"
        onClick={() => actions.onSheet({ kind: "delete" })}
      >
        {t.record.delete}
      </Button>
    </div>
  );
}

/** Every sheet and question the workout screen opens. */
function WorkoutSheets({
  sheet,
  workout,
  mode,
  offline,
  done,
  planned,
  routineTimer,
  guide,
  exerciseOf,
  setOf,
  actions,
}: {
  sheet: WorkoutSheet | null;
  workout: WorkoutView;
  mode: WorkoutMode;
  offline: boolean;
  done: number;
  planned: number;
  routineTimer?: string;
  guide: boolean;
  exerciseOf: (id: string) => ExerciseView | undefined;
  setOf: (id: string) => { exercise: ExerciseView; set: SetView } | undefined;
  actions: WorkoutActions;
}): ReactNode {
  const close = () => actions.onSheet(null);
  if (!sheet) return null;
  switch (sheet.kind) {
    case "menu":
      return (
        <MenuSheet
          title={t.menu.title}
          onClose={close}
          actions={[
            { label: t.menu.rename, onPress: () => actions.onSheet({ kind: "rename" }) },
            {
              label: t.menu.note,
              onPress: () => actions.onSheet({ kind: "note", exerciseId: null }),
            },
            ...(guide ? [{ label: t.menu.guide, onPress: actions.onGuide }] : []),
            ...(routineTimer ? [{ label: t.menu.timer(routineTimer), onPress: close }] : []),
            {
              label: t.menu.discard,
              danger: true,
              onPress: () => actions.onSheet({ kind: "discard" }),
            },
          ]}
        />
      );
    case "card": {
      const exercise = exerciseOf(sheet.exerciseId);
      if (!exercise) return null;
      const firstWork = exercise.sets.find((set) => set.kind === "work");
      const warmUps =
        exercise.records === "weight_reps" &&
        firstWork?.weightKg !== null &&
        firstWork?.weightKg !== undefined;
      return (
        <MenuSheet
          title={exercise.name}
          onClose={close}
          actions={[
            ...(warmUps
              ? [{ label: t.card.warmUps, onPress: () => actions.onWarmUps(exercise.id) }]
              : []),
            ...(exercise.bar
              ? [{ label: t.card.plates, onPress: () => actions.onPlates(exercise.id) }]
              : []),
            ...(mode === "live"
              ? [
                  {
                    label: t.card.rest,
                    onPress: () => actions.onSheet({ kind: "rest", exerciseId: exercise.id }),
                  },
                ]
              : []),
            {
              label: t.card.note,
              onPress: () => actions.onSheet({ kind: "note", exerciseId: exercise.id }),
            },
            exercise.superset
              ? { label: t.card.leaveSuperset, onPress: () => actions.onLeaveSuperset(exercise.id) }
              : {
                  label: t.card.superset,
                  onPress: () => actions.onSheet({ kind: "superset", exerciseId: exercise.id }),
                },
            { label: t.card.up, onPress: () => actions.onMove(exercise.id, -1) },
            { label: t.card.down, onPress: () => actions.onMove(exercise.id, 1) },
            { label: t.card.replace, onPress: () => actions.onReplace(exercise.id) },
            {
              label: t.card.remove,
              danger: true,
              onPress: () => actions.onRemoveExercise(exercise.id),
            },
          ]}
        />
      );
    }
    case "set": {
      const found = setOf(sheet.setId);
      if (!found) return null;
      return (
        <MenuSheet
          title={t.set.menuTitle}
          onClose={close}
          actions={[
            {
              label: t.set.kindChoice.work,
              onPress: () => actions.onSetKind(found.set.id, "work"),
            },
            {
              label: t.set.kindChoice.warmup,
              onPress: () => actions.onSetKind(found.set.id, "warmup"),
            },
            {
              label: t.set.kindChoice.drop,
              onPress: () => actions.onSetKind(found.set.id, "drop"),
            },
            { label: t.set.remove, danger: true, onPress: () => actions.onRemoveSet(found.set.id) },
          ]}
        />
      );
    }
    case "rest": {
      const exercise = exerciseOf(sheet.exerciseId);
      return (
        <RestSheet
          name={exercise?.name ?? ""}
          seconds={exercise?.restS ?? 120}
          offline={offline}
          onStart={(text) => actions.onRest(sheet.exerciseId, text)}
          onClose={close}
        />
      );
    }
    case "note": {
      const exercise = sheet.exerciseId ? exerciseOf(sheet.exerciseId) : undefined;
      return (
        <TextSheet
          title={exercise ? t.noteSheet.exercise(exercise.name) : t.noteSheet.workout}
          label={t.noteSheet.label}
          initial={(exercise ? exercise.todayNote : workout.note) ?? ""}
          save={t.noteSheet.save}
          multiline
          onSave={(text) => actions.onNote(exercise ? exercise.id : null, text)}
          onClose={close}
        />
      );
    }
    case "rename":
      return (
        <TextSheet
          title={t.menu.rename}
          label={t.renameLabel}
          initial={workout.name}
          save={t.noteSheet.save}
          onSave={actions.onRename}
          onClose={close}
        />
      );
    case "superset":
      return (
        <SupersetSheet
          others={workout.exercises.filter((exercise) => exercise.id !== sheet.exerciseId)}
          onMake={(ids) => actions.onSuperset(sheet.exerciseId, ids)}
          onClose={close}
        />
      );
    case "discard":
      return (
        <Question
          title={t.discard.title}
          body={done > 0 ? t.discard.body(done) : t.discard.bodyEmpty}
          yes={t.discard.yes}
          no={t.discard.no}
          danger
          onYes={actions.onDiscard}
          onNo={close}
        />
      );
    case "delete":
      return (
        <Question
          title={t.record.deleteTitle}
          body={t.record.deleteBody(done)}
          yes={t.record.deleteYes}
          no={t.record.keep}
          danger
          onYes={actions.onDelete}
          onNo={close}
        />
      );
    case "finishLeft":
      return (
        <Question
          title={t.finish.title}
          body={t.finish.left(planned)}
          yes={t.finish.without}
          no={t.finish.keepGoing}
          onYes={actions.onFinishWithout}
          onNo={close}
        />
      );
    case "finishNothing":
      return (
        <Question
          title={t.finish.title}
          body={t.finish.nothing}
          yes={t.discard.yes}
          no={t.finish.keepGoing}
          danger
          onYes={actions.onDiscard}
          onNo={close}
        />
      );
    case "stillGoing":
      return (
        <Question
          title={t.stillGoing.title}
          body={t.stillGoing.body(sheet.lastChange)}
          yes={t.stillGoing.finish}
          no={t.stillGoing.keep}
          onYes={actions.onFinishWithout}
          onNo={close}
        />
      );
  }
}

/** The Rest sheet (§44): the rest after an exercise's sets, typed as a time. */
function RestSheet({
  name,
  seconds,
  offline,
  onStart,
  onClose,
}: {
  name: string;
  seconds: number;
  offline: boolean;
  onStart: (text: string) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState(clockText(seconds));
  return (
    <Sheet open title={t.restSheet.title(name)} onClose={onClose}>
      <div className="flex flex-col gap-3 px-4">
        <TextField
          label={t.restSheet.length}
          inputMode="numeric"
          value={text}
          hint={offline ? t.restSheet.offline : t.restSheet.online}
          onChange={setText}
        />
        <Button full onClick={() => onStart(text)}>
          {t.restSheet.start}
        </Button>
      </div>
    </Sheet>
  );
}

/** A sheet with one field of text and its Save: a note, or the workout's name. */
function TextSheet({
  title,
  label,
  initial,
  save,
  multiline = false,
  onSave,
  onClose,
}: {
  title: string;
  label: string;
  initial: string;
  save: string;
  multiline?: boolean;
  onSave: (text: string) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState(initial);
  return (
    <Sheet open title={title} onClose={onClose}>
      <div className="flex flex-col gap-3 px-4">
        {multiline ? (
          <label className="block">
            <span className="mb-1 block text-subhead font-semibold">{label}</span>
            <textarea
              rows={4}
              value={text}
              maxLength={LIMITS.noteLength}
              onChange={(event) => setText(event.currentTarget.value)}
              className={`${FIELD} py-2`}
            />
          </label>
        ) : (
          <TextField label={label} value={text} onChange={setText} />
        )}
        <Button full onClick={() => onSave(text)}>
          {save}
        </Button>
      </div>
    </Sheet>
  );
}

/** "Superset with…" (§43.4): the workout's other exercises, any of them chosen. */
function SupersetSheet({
  others,
  onMake,
  onClose,
}: {
  others: ExerciseView[];
  onMake: (ids: string[]) => void;
  onClose: () => void;
}) {
  const [chosen, setChosen] = useState<string[]>(others[0] ? [others[0].id] : []);
  const toggle = (id: string) =>
    setChosen((list) => (list.includes(id) ? list.filter((each) => each !== id) : [...list, id]));
  return (
    <Sheet open title={t.superset.chooseTitle} onClose={onClose}>
      <div className="px-4">
        <p className="text-subhead text-ink-secondary">{t.superset.choose}</p>
        <ul className="mt-2 [&>li+li]:border-t [&>li+li]:border-rule">
          {others.map((exercise) => (
            <li key={exercise.id}>
              <label className="flex min-h-touch items-center gap-3 py-2">
                <input
                  type="checkbox"
                  checked={chosen.includes(exercise.id)}
                  onChange={() => toggle(exercise.id)}
                  className="min-h-touch size-5 accent-accent"
                />
                <span>{exercise.name}</span>
              </label>
            </li>
          ))}
        </ul>
        <Button full className="mt-3" disabled={chosen.length === 0} onClick={() => onMake(chosen)}>
          {t.superset.make}
        </Button>
      </div>
    </Sheet>
  );
}

/** A question in a sheet, with its two answers, the first the one it asks about. */
export function Question({
  title,
  body,
  yes,
  no,
  danger = false,
  onYes,
  onNo,
}: {
  title: string;
  body: string;
  yes: string;
  no: string;
  danger?: boolean;
  onYes: () => void;
  onNo: () => void;
}) {
  return (
    <Sheet open title={title} onClose={onNo}>
      <div className="flex flex-col gap-2 px-4">
        <p className="pb-2 text-body">{body}</p>
        <Button full variant={danger ? "danger" : "primary"} onClick={onYes}>
          {yes}
        </Button>
        <Button full variant="plain" onClick={onNo}>
          {no}
        </Button>
      </div>
    </Sheet>
  );
}
