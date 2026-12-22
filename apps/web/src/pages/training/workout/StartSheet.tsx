import { ChevronRight, Timer } from "lucide-react";
import { strings } from "../../../strings";
import { AppLink, type Target } from "../../../ui/AppLink";
import { Button } from "../../../ui/Button";
import { Notice } from "../../../ui/Notice";
import { Sheet } from "../../../ui/Sheet";
import type { RoutineChoice } from "./types";

const t = strings.workout.start;

/** Why nothing can be started from the sheet, when something stops it (§42, §53). */
export type StartBlock = "neverOnline" | "tooManyWaiting";

/**
 * The start sheet (§42): the plan's routine for today first, then the
 * member's routines, the most recently used first, then "Empty workout" and
 * "Timer only". The workout exists from the first press, kept on the phone.
 * With one open, it offers that one instead, and finishing it first.
 */
export function StartSheet({
  routines,
  open,
  block,
  problem = null,
  links,
  onStart,
  onEmpty,
  onResume,
  onFinishAndStart,
  onClose,
}: {
  /** The plan's routine for today first, when there is one. */
  routines: RoutineChoice[];
  /** The workout already open on this phone, by name. */
  open: string | null;
  block: StartBlock | null;
  /** Starting failed on this phone: what to do. */
  problem?: string | null;
  links: { timers: Target; waiting: Target };
  onStart: (routineId: string) => void;
  onEmpty: () => void;
  onResume: () => void;
  onFinishAndStart: () => void;
  onClose: () => void;
}) {
  const row =
    "transition-ff flex min-h-touch w-full items-center gap-3 py-3 pr-4 text-left no-underline text-ink disabled:cursor-not-allowed disabled:opacity-40";
  return (
    <Sheet open title={t.title} onClose={onClose}>
      <div className="flex flex-col gap-3">
        {problem ? (
          <div className="px-4">
            <Notice problem>{problem}</Notice>
          </div>
        ) : null}
        {block === "neverOnline" ? (
          <div className="px-4">
            <Notice>{t.neverOnline}</Notice>
          </div>
        ) : null}
        {block === "tooManyWaiting" ? (
          <div className="px-4">
            <Notice
              problem
              action={
                <AppLink
                  link={links.waiting}
                  className="inline-flex min-h-touch items-center font-semibold"
                >
                  {t.seeWaiting}
                </AppLink>
              }
            >
              {t.tooManyWaiting}
            </Notice>
          </div>
        ) : null}

        {open ? (
          <div className="flex flex-col gap-2 px-4">
            <p className="text-subhead">{t.openLine(open)}</p>
            <Button full onClick={onResume}>
              {t.resume}
            </Button>
            <Button variant="secondary" full onClick={onFinishAndStart}>
              {t.finishAndStart}
            </Button>
          </div>
        ) : (
          <>
            {routines.length > 0 ? (
              <ul
                aria-label={t.routines}
                className="[&>li+li]:border-t [&>li+li]:border-rule [&>li]:ml-4"
              >
                {routines.map((routine) => (
                  <li key={routine.id}>
                    <button
                      type="button"
                      disabled={block !== null}
                      onClick={() => onStart(routine.id)}
                      className={row}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-body font-semibold">{routine.name}</span>
                        <span className="block text-footnote text-ink-secondary">
                          {routine.fromPlan
                            ? t.fromPlan(routine.exercises)
                            : t.exercises(routine.exercises)}
                        </span>
                      </span>
                      <ChevronRight aria-hidden="true" size={20} className="text-ink-secondary" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-4 text-subhead text-ink-secondary">{t.noRoutines}</p>
            )}
            <div className="flex flex-col gap-2 px-4">
              <Button
                variant={routines.length > 0 ? "secondary" : "primary"}
                full
                disabled={block !== null}
                onClick={onEmpty}
              >
                {t.empty}
              </Button>
              <AppLink
                link={links.timers}
                className="transition-ff inline-flex min-h-touch items-center justify-center gap-2 font-semibold"
              >
                <Timer aria-hidden="true" size={20} />
                {t.timerOnly}
              </AppLink>
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
}
