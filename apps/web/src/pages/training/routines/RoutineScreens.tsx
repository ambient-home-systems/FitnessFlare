import type { ProgressionRule, Weekday } from "@fitnessflare/schema";
import {
  ChevronRight,
  CircleSlash,
  CopyPlus,
  Pencil,
  Play,
  Plus,
  Timer,
  Trash2,
} from "lucide-react";
import { strings } from "../../../strings";
import { AppLink, type Target } from "../../../ui/AppLink";
import { BUTTON_BASE, BUTTON_VARIANTS, Button } from "../../../ui/Button";
import { Card, Rows } from "../../../ui/Card";
import { Notice } from "../../../ui/Notice";
import { ScreenProblem } from "../../../ui/ScreenProblem";
import { Sheet } from "../../../ui/Sheet";
import { liftAmount, plannedSetLine } from "../format";
import { ListLoading } from "../library/LibraryScreen";
import type { RoutineItemView, RoutineView, TrainingUnits } from "../types";

const t = strings.training;
const r = t.routines;
const o = t.routine;

/** What a rule will do, in a line (§49). */
export function ruleLine(rule: ProgressionRule, stepKg: number, units: TrainingUnits): string {
  const step = liftAmount(stepKg, units.lift);
  if (rule.kind === "none") return o.ruleLine.none;
  if (rule.kind === "add_when_done") return o.ruleLine.add_when_done(step);
  return o.ruleLine.reps_then_weight(rule.minReps, rule.maxReps, step);
}

/** The weekdays a routine is on, in words: "Mondays and Thursdays". */
export function planDays(days: Weekday[]): string {
  return t.listOf(days.map((day) => `${strings.goals.weekdays[day]}s`));
}

/**
 * The member's routines (feature spec §49): by name, each with its exercises
 * counted and when it was last used, and "New routine" at the top. With none,
 * a line on what a routine is for.
 */
export function RoutinesScreen({
  routines,
  offline,
  atCap = false,
  links,
  onRetry,
}: {
  routines: RoutineView[] | "loading" | "failed";
  offline: boolean;
  atCap?: boolean;
  links: { routine: (id: string) => Target; newRoutine: Target };
  onRetry: () => void;
}) {
  const canMake = !offline && !atCap;
  return (
    <>
      {canMake ? (
        <AppLink
          link={links.newRoutine}
          className={`${BUTTON_BASE} ${BUTTON_VARIANTS.secondary} w-full`}
        >
          <Plus aria-hidden="true" size={20} />
          {r.newRoutine}
        </AppLink>
      ) : (
        <Button variant="secondary" full disabled icon={<Plus aria-hidden="true" size={20} />}>
          {r.newRoutine}
        </Button>
      )}
      {offline ? <p className="px-1 text-footnote text-ink-secondary">{r.offline}</p> : null}
      {atCap ? <Notice>{r.atCap}</Notice> : null}
      {routines === "loading" ? (
        <ListLoading />
      ) : routines === "failed" ? (
        <ScreenProblem title={r.loadFailed.title} body={r.loadFailed.body} onRetry={onRetry} />
      ) : routines.length === 0 ? (
        <Card>
          <p className="text-subhead text-ink-secondary">{r.empty}</p>
        </Card>
      ) : (
        <Card flush label={r.title}>
          <Rows>
            {routines.map((routine) => (
              <li key={routine.id}>
                <AppLink
                  link={links.routine(routine.id)}
                  className="transition-ff flex min-h-touch items-center gap-3 py-3 text-ink no-underline"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-body">{routine.name}</span>
                    <span className="block text-footnote text-ink-secondary">
                      {routine.items.length === 0 && routine.timer
                        ? r.timerRow(routine.timer.label)
                        : r.row(
                            routine.items.length,
                            routine.lastUsed ? strings.formatDay(routine.lastUsed) : null,
                          )}
                    </span>
                  </span>
                  <ChevronRight
                    aria-hidden="true"
                    size={18}
                    className="flex-none text-ink-secondary"
                  />
                </AppLink>
              </li>
            ))}
          </Rows>
        </Card>
      )}
    </>
  );
}

/** One exercise of a routine, with its planned sets. */
function ItemCard({ item, units }: { item: RoutineItemView; units: TrainingUnits }) {
  return (
    <Card>
      <div className="flex items-start gap-2">
        <h3
          className={`min-w-0 flex-1 text-body font-bold ${item.retired ? "text-ink-secondary line-through" : ""}`}
        >
          {item.name}
        </h3>
        {item.superset ? (
          <span className="flex-none rounded-pill border border-accent px-2 py-0.5 text-footnote font-semibold text-accent">
            {o.superset(item.superset)}
          </span>
        ) : null}
      </div>
      {item.retired ? (
        <p className="mt-1 flex items-center gap-1.5 text-footnote font-semibold text-warn">
          <CircleSlash aria-hidden="true" size={16} />
          {t.exercise.retired}
        </p>
      ) : null}
      {item.note ? <p className="mt-1 text-footnote text-ink-secondary">{item.note}</p> : null}
      <ol className="mt-2 flex flex-col gap-1">
        {item.sets.map((set, index) => (
          <li key={set.id} className="flex gap-3 text-subhead">
            <span className="w-5 flex-none text-ink-secondary tabular-nums">{index + 1}</span>
            <span>{plannedSetLine(set, item.records, units)}</span>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-footnote text-ink-secondary">
        <span className="font-semibold">{o.rules[item.rule.kind]}.</span>{" "}
        {ruleLine(item.rule, item.stepKg, units)}
      </p>
    </Card>
  );
}

/** "Delete …?", saying what stays and what leaves the plan (§49). */
export function DeleteRoutineSheet({
  routine,
  onKeep,
  onDelete,
}: {
  routine: RoutineView;
  onKeep: () => void;
  onDelete: () => void;
}) {
  return (
    <Sheet open onClose={onKeep} title={o.deleteSheet.title(routine.name)}>
      <div className="flex flex-col gap-3 px-4">
        <p className="text-subhead text-ink-secondary">{o.deleteSheet.body}</p>
        {routine.onPlan.length > 0 ? (
          <p className="text-subhead">{o.deleteSheet.onPlan(planDays(routine.onPlan))}</p>
        ) : null}
        <Button variant="danger" full onClick={onDelete}>
          {o.deleteSheet.confirm}
        </Button>
        <Button variant="secondary" full onClick={onKeep}>
          {o.deleteSheet.cancel}
        </Button>
      </div>
    </Sheet>
  );
}

/**
 * A routine opened (feature spec §49): its exercises and planned sets, its
 * timer, and Start, Edit, Duplicate and Delete. Starting works with no
 * connection; the rest needs one.
 */
export function RoutineScreen({
  routine,
  units,
  offline,
  confirmDelete = false,
  links,
  onDuplicate,
  onAskDelete,
  onDelete,
  onKeep,
  onRetry,
}: {
  routine: RoutineView | "loading" | "failed";
  units: TrainingUnits;
  offline: boolean;
  confirmDelete?: boolean;
  links: { start: Target; edit: Target };
  onDuplicate: () => void;
  onAskDelete: () => void;
  onDelete: () => void;
  onKeep: () => void;
  onRetry: () => void;
}) {
  if (routine === "loading") return <ListLoading />;
  if (routine === "failed") {
    return <ScreenProblem title={r.loadFailed.title} body={r.loadFailed.body} onRetry={onRetry} />;
  }
  return (
    <>
      <AppLink link={links.start} className={`${BUTTON_BASE} ${BUTTON_VARIANTS.primary} w-full`}>
        <Play aria-hidden="true" size={20} />
        {o.start}
      </AppLink>
      {routine.note ? (
        <Card>
          <h2 className="text-body font-bold">{o.note}</h2>
          <p className="mt-1 text-subhead whitespace-pre-line">{routine.note}</p>
        </Card>
      ) : null}
      {routine.timer ? (
        <Card flush>
          <Rows>
            <li>
              <AppLink
                link={routine.timer.target}
                className="transition-ff flex min-h-touch items-center gap-3 py-3 text-ink no-underline"
              >
                <Timer aria-hidden="true" size={22} className="flex-none text-accent" />
                <span className="min-w-0 flex-1">
                  <span className="block text-body">{o.timer}</span>
                  <span className="block text-footnote text-ink-secondary">
                    {routine.timer.label}
                  </span>
                </span>
                <ChevronRight
                  aria-hidden="true"
                  size={18}
                  className="flex-none text-ink-secondary"
                />
              </AppLink>
            </li>
          </Rows>
        </Card>
      ) : null}
      {routine.items.map((item) => (
        <ItemCard key={item.id} item={item} units={units} />
      ))}
      {offline ? <p className="px-1 text-footnote text-ink-secondary">{o.offline}</p> : null}
      <div className="flex gap-3 pt-1">
        {offline ? (
          <Button
            variant="secondary"
            disabled
            className="flex-1"
            icon={<Pencil aria-hidden="true" size={20} />}
          >
            {o.edit}
          </Button>
        ) : (
          <AppLink
            link={links.edit}
            className={`${BUTTON_BASE} ${BUTTON_VARIANTS.secondary} flex-1`}
          >
            <Pencil aria-hidden="true" size={20} />
            {o.edit}
          </AppLink>
        )}
        <Button
          variant="secondary"
          className="flex-1"
          disabled={offline}
          icon={<CopyPlus aria-hidden="true" size={20} />}
          onClick={onDuplicate}
        >
          {o.duplicate}
        </Button>
      </div>
      <Button
        variant="secondary"
        full
        className="text-danger"
        disabled={offline}
        icon={<Trash2 aria-hidden="true" size={20} />}
        onClick={onAskDelete}
      >
        {o.delete}
      </Button>
      {confirmDelete ? (
        <DeleteRoutineSheet routine={routine} onKeep={onKeep} onDelete={onDelete} />
      ) : null}
    </>
  );
}
