import { SET_FIELDS } from "@fitnessflare/schema";
import type { ReactNode } from "react";
import { strings } from "../../../strings";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { FIELD, FieldProblem } from "../../../ui/Field";
import { clockText, distanceField, liftField, secondsBetween, setText } from "./format";
import { type SetField, setName } from "./SetRow";
import type { ExerciseView, SetView, TrainingUnits } from "./types";

const t = strings.workout.guide;
const w = strings.workout;

/** Where the guide is: worked out from the workout, the first set not done (§52). */
export type GuideStep =
  | {
      kind: "set";
      exercise: ExerciseView;
      set: SetView;
      /** Its number among the exercise's work sets, and how many there are. */
      number: number;
      of: number;
      /** The exercise's picture, or the muscle diagram where it has none or it was never opened. */
      visual: ReactNode;
      instructions: string[];
      /** "More" was pressed: every instruction shows. */
      instructionsOpen: boolean;
      /** In a superset: its letter, and the exercise's place in the round. */
      round?: { letter: string; at: number; of: number };
    }
  | { kind: "rest"; endsAt: string; next: string }
  | { kind: "done" };

export type GuideActions = {
  onDone: () => void;
  onStart: () => void;
  onSkipSet: () => void;
  onSkipExercise: () => void;
  onBack: () => void;
  onMoreInstructions: () => void;
  onRestMore: () => void;
  onRestSkip: () => void;
  onFinish: () => void;
  /** A number changed in place, as the list's field would change it (§52). */
  onField?: (setId: string, field: SetField, text: string) => void;
};

/**
 * A guided workout (§52): the same workout, one step at a time. Nothing of
 * its own is saved: "Done" ticks the set exactly as the list does, and
 * where it is comes from the workout, so leaving and returning finds the
 * same place. It does not speak.
 */
export function GuideScreen({
  step,
  units,
  now,
  actions,
}: {
  step: GuideStep;
  units: TrainingUnits;
  now: string;
  actions: GuideActions;
}) {
  if (step.kind === "done") {
    return (
      <>
        <Card>
          <p className="text-title3 font-bold">{t.allDone}</p>
          <p className="mt-1 text-subhead text-ink-secondary">{t.allDoneLine}</p>
        </Card>
        <Button full onClick={actions.onFinish}>
          {w.finish.action}
        </Button>
        <Button variant="secondary" full onClick={actions.onBack}>
          {t.back}
        </Button>
      </>
    );
  }

  if (step.kind === "rest") {
    const left = Math.max(0, secondsBetween(now, step.endsAt));
    return (
      <>
        <Card>
          <p className="text-subhead text-ink-secondary">{w.rest.label}</p>
          <p
            role="timer"
            className="py-4 text-center text-[4rem] leading-none font-extrabold tabular-nums"
          >
            {clockText(left)}
          </p>
          <p className="text-center text-subhead">{t.next(step.next)}</p>
        </Card>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" aria-label={w.rest.moreSpoken} onClick={actions.onRestMore}>
            {w.rest.more}
          </Button>
          <Button variant="secondary" onClick={actions.onRestSkip}>
            {w.rest.skip}
          </Button>
        </div>
        <Button variant="plain" full onClick={actions.onBack}>
          {t.back}
        </Button>
      </>
    );
  }

  const { exercise, set } = step;
  const name = setName(set, step.number);
  const fields: readonly string[] = SET_FIELDS[exercise.records];
  const big = `${FIELD.replace("w-full", "")} w-full h-16 text-center text-title1 font-extrabold tabular-nums`;
  const timed = exercise.records === "time";
  const counting = set.counting;
  const instructions = step.instructionsOpen ? step.instructions : step.instructions.slice(0, 1);

  return (
    <>
      <Card>
        {step.round ? (
          <p className="text-footnote text-ink-secondary">
            {t.round(step.round.letter, step.round.at, step.round.of)}
          </p>
        ) : null}
        <h2 className="text-title3 font-bold">{exercise.name}</h2>
        <div className="mt-3 overflow-hidden rounded-sm">{step.visual}</div>
        {instructions.length > 0 ? (
          <ol className="mt-3 flex list-decimal flex-col gap-1 pl-5 text-subhead">
            {instructions.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ol>
        ) : null}
        {step.instructions.length > 1 && !step.instructionsOpen ? (
          <Button variant="plain" onClick={actions.onMoreInstructions}>
            {t.more}
          </Button>
        ) : null}
        {exercise.memberNote ? (
          <p className="mt-2 text-subhead text-ink-secondary">{exercise.memberNote}</p>
        ) : null}
      </Card>

      <Card>
        <p className="text-subhead font-semibold">
          {set.kind === "work" ? t.setOf(step.number, step.of) : name}
        </p>
        {timed && counting ? (
          <p
            role="timer"
            className="py-3 text-center text-[4rem] leading-none font-extrabold tabular-nums"
          >
            {clockText(
              counting.plannedS === null
                ? secondsBetween(counting.startedAt, now)
                : counting.plannedS - secondsBetween(counting.startedAt, now),
            )}
          </p>
        ) : (
          <div key={set.id} className="mt-2 flex items-end gap-3">
            {fields.includes("weightKg") ? (
              <label className="flex-1">
                <span className="mb-1 block text-footnote text-ink-secondary">
                  {w.units[units.weight]}
                </span>
                <input
                  inputMode="decimal"
                  defaultValue={
                    set.weightKg === null ? "" : liftField(Math.abs(set.weightKg), units.weight)
                  }
                  onBlur={(event) => actions.onField?.(set.id, "weight", event.target.value)}
                  className={big}
                />
              </label>
            ) : null}
            {fields.includes("distanceM") ? (
              <label className="flex-1">
                <span className="mb-1 block text-footnote text-ink-secondary">
                  {w.units[units.distance]}
                </span>
                <input
                  inputMode="decimal"
                  defaultValue={
                    set.distanceM === null ? "" : distanceField(set.distanceM, units.distance)
                  }
                  onBlur={(event) => actions.onField?.(set.id, "distance", event.target.value)}
                  className={big}
                />
              </label>
            ) : null}
            {fields.includes("reps") ? (
              <label className="flex-1">
                <span className="mb-1 block text-footnote text-ink-secondary">
                  {w.set.repsHead}
                </span>
                <input
                  inputMode="numeric"
                  defaultValue={set.reps ?? ""}
                  onBlur={(event) => actions.onField?.(set.id, "reps", event.target.value)}
                  className={big}
                />
              </label>
            ) : null}
            {fields.includes("durationS") ? (
              <label className="flex-1">
                <span className="mb-1 block text-footnote text-ink-secondary">
                  {w.set.timeHead}
                </span>
                <input
                  defaultValue={set.durationS === null ? "" : clockText(set.durationS)}
                  onBlur={(event) => actions.onField?.(set.id, "time", event.target.value)}
                  className={big}
                />
              </label>
            ) : null}
          </div>
        )}
        {set.missing ? <FieldProblem>{w.set.missing[set.missing]}</FieldProblem> : null}
        <p className="mt-2 text-subhead text-ink-secondary">
          {set.last ? t.last(setText(set.last, exercise.records, units)) : t.noLast}
        </p>
      </Card>

      {timed ? (
        <Button full onClick={actions.onStart}>
          {counting ? t.stop : t.start}
        </Button>
      ) : (
        <Button full className="min-h-14 text-title3" onClick={actions.onDone}>
          {t.done}
        </Button>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={actions.onSkipSet}>
          {t.skipSet}
        </Button>
        <Button variant="secondary" onClick={actions.onSkipExercise}>
          {t.skipExercise}
        </Button>
      </div>
      <Button variant="plain" full onClick={actions.onBack}>
        {t.back}
      </Button>
    </>
  );
}
