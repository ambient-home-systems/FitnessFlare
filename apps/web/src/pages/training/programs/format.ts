import {
  expandSteps,
  type ProgramKey,
  type ProgramSession,
  type ProgramStep,
  programOf,
  type SessionItem,
  sessionSeconds,
} from "@fitnessflare/schema";
import { strings } from "../../../strings";
import { distanceAmount } from "../format";

const p = strings.programs;

/** Minutes as a program writes them: "3", "1½", or a clock for anything else. */
export function minutesText(seconds: number): string {
  const minutes = seconds / 60;
  if (Number.isInteger(minutes)) return String(minutes);
  if (Number.isInteger(minutes - 0.5)) return minutes < 1 ? "½" : `${Math.floor(minutes)}½`;
  const m = Math.floor(seconds / 60);
  return `${m}:${String(Math.round(seconds % 60)).padStart(2, "0")}`;
}

/** One step: "Run 3 min", or "Easy, 6.21 mi" for a step by distance. */
export function stepLine(step: ProgramStep, unit: "mi" | "km"): string {
  const kind = p.steps[step.kind];
  return step.seconds !== undefined
    ? p.stepTime(kind, p.minutes(minutesText(step.seconds)))
    : p.stepDistance(kind, distanceAmount(step.metres, unit));
}

const isRepeat = (item: SessionItem): item is Extract<SessionItem, { times: number }> =>
  "times" in item;

/** One line of a session: a step, or a repeated group written once with its count. */
export function itemLine(item: SessionItem, unit: "mi" | "km"): string {
  if (!isRepeat(item)) return stepLine(item, unit);
  const inner = item.steps.map((step) => stepLine(step, unit).toLowerCase()).join(", ");
  return p.repeat(item.times, inner);
}

/** A session's whole length: "35 min in all", or its distance when a step is by distance. */
export function sessionLength(session: ProgramSession, unit: "mi" | "km"): string {
  const seconds = sessionSeconds(session);
  if (seconds !== null) return p.minutes(minutesText(seconds));
  const metres = expandSteps(session).reduce((sum, step) => sum + (step.metres ?? 0), 0);
  return distanceAmount(metres, unit);
}

/** A session in one line, for a week's row: "Easy 10 min; 3 times: steady 3 min, easy 2 min; …". */
export function sessionLine(session: ProgramSession, unit: "mi" | "km"): string {
  return session.map((item) => itemLine(item, unit)).join("; ");
}

/** Whether every session of a week is the same, so the week is written once. */
export function sameSessions(week: ProgramSession[]): boolean {
  const first = JSON.stringify(week[0]);
  return week.every((session) => JSON.stringify(session) === first);
}

/** A program's name, from its key. */
export function programName(key: ProgramKey): string {
  return p.programs[key].name;
}

/** A program's length in weeks. */
export function programWeeks(key: ProgramKey): number {
  return programOf(key).weeks.length;
}
