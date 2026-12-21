import { z } from "zod";
import { LIMITS, Name } from "./primitives";

/*
 * Training's timers (Phase 3 plan §8; T3.4). Each kind is named in plain
 * words and is this project's own: a rest between sets, intervals of work and
 * rest, a round every minute, as many rounds as possible in a set time, a
 * stopwatch for time with an optional cap, and a list of steps each with its
 * own time.
 *
 * A running timer is a record kept on the phone: its shape, when it started,
 * and how long it has been paused. Where it is at any moment is worked out
 * from the clock by `timerState()`, a pure function of the record and the
 * moment, never counted in ticks. So a phone that slept, an app that was
 * left or closed, or a screen asked a thousand times a second all read the
 * same state for the same moment (plan conflict 3).
 *
 * Moments are milliseconds since 1970, as `Date.now()` gives them; lengths
 * are whole seconds.
 */

const Span = z.number().int().min(LIMITS.timerSpanSeconds.min).max(LIMITS.timerSpanSeconds.max);
const Rounds = z.number().int().min(1).max(LIMITS.timerRounds);

/** One step of a timer of steps: a short name the member typed, and its time. */
export const TimerStep = z.object({ name: Name.max(60), seconds: Span }).strict();
export type TimerStep = z.infer<typeof TimerStep>;

/** A round of "every minute" is a minute unless the member makes it longer (feature spec §51). */
export const EVERY_MINUTE_ROUND_SECONDS = 60;

/** The lead-in counted down before a timer's first round, with "Skip" (feature spec §51, Default). */
export const LEAD_IN_SECONDS = 10;

/**
 * A timer's shape: what is saved on a routine, and what a running timer
 * runs (feature spec §51). `intervals` leaves out the rest after its last
 * round, since nothing follows it (Default). A timer's whole length is at
 * most `LIMITS.timerSeconds`.
 */
const TimerShapes = z.discriminatedUnion("kind", [
  z
    .object({ kind: z.literal("rest"), seconds: z.number().int().min(1).max(LIMITS.restSeconds) })
    .strict(),
  z
    .object({ kind: z.literal("intervals"), workSeconds: Span, restSeconds: Span, rounds: Rounds })
    .strict(),
  z
    .object({
      kind: z.literal("every_minute"),
      rounds: Rounds,
      roundSeconds: z
        .number()
        .int()
        .min(EVERY_MINUTE_ROUND_SECONDS)
        .max(LIMITS.timerSpanSeconds.max),
    })
    .strict(),
  z
    .object({
      kind: z.literal("as_many_rounds"),
      seconds: z.number().int().min(LIMITS.timerSpanSeconds.min).max(LIMITS.timerSeconds),
    })
    .strict(),
  z
    .object({
      kind: z.literal("for_time"),
      capSeconds: z
        .number()
        .int()
        .min(LIMITS.timerSpanSeconds.min)
        .max(LIMITS.timerSeconds)
        .nullable(),
    })
    .strict(),
  z
    .object({ kind: z.literal("steps"), steps: z.array(TimerStep).min(1).max(LIMITS.timerSteps) })
    .strict(),
]);
export type TimerShape = z.infer<typeof TimerShapes>;
export const TimerShape: z.ZodType<TimerShape> = TimerShapes.refine(
  (shape) => (timerLength(shape) ?? 0) <= LIMITS.timerSeconds,
  "Longer than a timer runs",
);
export type TimerKind = TimerShape["kind"];

/** The kinds a routine can be run with; the rest timer belongs to a workout's sets. */
export const ROUTINE_TIMER_KINDS = [
  "intervals",
  "every_minute",
  "as_many_rounds",
  "for_time",
  "steps",
] as const satisfies readonly TimerKind[];

/**
 * A timed workout's result, kept with the workout (feature spec §51): rounds
 * finished (with reps into the next, for as many rounds as possible); the
 * time taken, for time; or the cap reached and the reps done.
 */
export const TimedResult = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("rounds"),
      rounds: z.number().int().min(0).max(10_000),
      reps: z.number().int().min(0).max(LIMITS.setReps).nullable(),
    })
    .strict(),
  z
    .object({ kind: z.literal("time"), seconds: z.number().positive().max(LIMITS.timerSeconds) })
    .strict(),
  z
    .object({ kind: z.literal("capped"), reps: z.number().int().min(0).max(LIMITS.setReps) })
    .strict(),
]);
export type TimedResult = z.infer<typeof TimedResult>;

/** A running timer as the phone keeps it. */
export type TimerRecord = {
  shape: TimerShape;
  startedAt: number;
  /** The lead-in, in milliseconds: 0 for none, less once skipped. */
  leadInMs: number;
  /** When it was paused, while it is. */
  pausedAt: number | null;
  /** Milliseconds spent paused before `pausedAt` (or now). */
  pausedMs: number;
  /** When the member ended it before its end, if they did. */
  stoppedAt: number | null;
};

export const TimerRecord = z
  .object({
    shape: TimerShape,
    startedAt: z.number().int().nonnegative(),
    leadInMs: z
      .number()
      .int()
      .min(0)
      .max(LEAD_IN_SECONDS * 1000),
    pausedAt: z.number().int().nonnegative().nullable(),
    pausedMs: z.number().int().nonnegative(),
    stoppedAt: z.number().int().nonnegative().nullable(),
  })
  .strict();

/** What a timer is doing at a moment. */
export type TimerPhase = "lead_in" | "work" | "rest" | "step" | "running" | "done";

export type TimerState = {
  phase: TimerPhase;
  /** Whole seconds run after the lead-in, pause left out, at most the timer's whole length. */
  elapsedSeconds: number;
  /** Seconds left in the current phase (the lead-in's included), or null for a stopwatch with no cap. */
  phaseLeftSeconds: number | null;
  /** Seconds left in the whole timer, or null for a stopwatch with no cap. */
  totalLeftSeconds: number | null;
  /** The round (or step) under way, from 1; at the end, the last. */
  round: number;
  /** How many rounds (or steps) there are, or null where they are not counted. */
  rounds: number | null;
  /** The step under way, for a timer of steps. */
  step: TimerStep | null;
  paused: boolean;
  /** True once the timer reached its end or its cap, or was ended. */
  finished: boolean;
  /** True when a cap, not the member, ended a stopwatch. */
  capped: boolean;
};

/** A timer's whole length in seconds, or null for a stopwatch with no cap. */
export function timerLength(shape: TimerShape): number | null {
  switch (shape.kind) {
    case "rest":
      return shape.seconds;
    case "intervals":
      return shape.rounds * shape.workSeconds + (shape.rounds - 1) * shape.restSeconds;
    case "every_minute":
      return shape.rounds * shape.roundSeconds;
    case "as_many_rounds":
      return shape.seconds;
    case "for_time":
      return shape.capSeconds;
    case "steps":
      return shape.steps.reduce((sum, step) => sum + step.seconds, 0);
  }
}

/**
 * A new timer, started at `now`. Every kind but a rest begins with the
 * lead-in unless told not to.
 */
export function startTimer(
  shape: TimerShape,
  now: number,
  leadIn = shape.kind !== "rest",
): TimerRecord {
  return {
    shape,
    startedAt: now,
    leadInMs: leadIn ? LEAD_IN_SECONDS * 1000 : 0,
    pausedAt: null,
    pausedMs: 0,
    stoppedAt: null,
  };
}

export function pauseTimer(record: TimerRecord, now: number): TimerRecord {
  if (record.pausedAt !== null || record.stoppedAt !== null) return record;
  return { ...record, pausedAt: now };
}

export function resumeTimer(record: TimerRecord, now: number): TimerRecord {
  if (record.pausedAt === null || record.stoppedAt !== null) return record;
  return {
    ...record,
    pausedAt: null,
    pausedMs: record.pausedMs + Math.max(0, now - record.pausedAt),
  };
}

/** Ends the lead-in at `now`; after it, changes nothing. */
export function skipLeadIn(record: TimerRecord, now: number): TimerRecord {
  const run = runMs(record, now);
  if (record.stoppedAt !== null || run >= record.leadInMs) return record;
  return { ...record, leadInMs: Math.round(run) };
}

/** Ends a timer where it is; a paused timer ends at the moment it was paused. */
export function stopTimer(record: TimerRecord, now: number): TimerRecord {
  if (record.stoppedAt !== null) return record;
  return { ...record, stoppedAt: record.pausedAt ?? now };
}

/** Milliseconds run at a moment, the lead-in included and pause left out, never less than 0. */
function runMs(record: TimerRecord, now: number): number {
  const until = record.stoppedAt ?? record.pausedAt ?? now;
  return Math.max(0, until - record.startedAt - record.pausedMs);
}

/**
 * Where a timer is at `now`. A pure function: the same record and moment
 * always give the same state, whatever was asked before.
 */
export function timerState(record: TimerRecord, now: number): TimerState {
  const { shape } = record;
  const length = timerLength(shape);
  const sinceLeadIn = runMs(record, now) - record.leadInMs;
  const raw = Math.max(0, Math.floor(sinceLeadIn / 1000));
  const reachedEnd = length !== null && raw >= length;
  const elapsed = length === null ? raw : Math.min(raw, length);
  const finished = reachedEnd || record.stoppedAt !== null;
  const paused = record.pausedAt !== null && !finished;
  const base = {
    elapsedSeconds: elapsed,
    totalLeftSeconds: length === null ? null : length - elapsed,
    paused,
    finished,
    capped: shape.kind === "for_time" && reachedEnd,
    step: null,
  };

  if (sinceLeadIn < 0 && !finished) {
    return {
      ...base,
      phase: "lead_in",
      phaseLeftSeconds: Math.ceil(-sinceLeadIn / 1000),
      round: 1,
      rounds: roundsOf(shape),
    };
  }

  switch (shape.kind) {
    case "rest":
      return {
        ...base,
        phase: finished ? "done" : "rest",
        phaseLeftSeconds: shape.seconds - elapsed,
        round: 1,
        rounds: 1,
      };
    case "for_time":
      return {
        ...base,
        phase: finished ? "done" : "running",
        phaseLeftSeconds: base.totalLeftSeconds,
        round: 1,
        rounds: null,
      };
    case "as_many_rounds":
      return {
        ...base,
        phase: finished ? "done" : "work",
        phaseLeftSeconds: base.totalLeftSeconds,
        round: 1,
        rounds: null,
      };
    case "every_minute": {
      const index = Math.min(Math.floor(elapsed / shape.roundSeconds), shape.rounds - 1);
      return {
        ...base,
        phase: finished ? "done" : "work",
        phaseLeftSeconds: finished ? 0 : (index + 1) * shape.roundSeconds - elapsed,
        round: index + 1,
        rounds: shape.rounds,
      };
    }
    case "intervals": {
      const cycle = shape.workSeconds + shape.restSeconds;
      const index = Math.min(Math.floor(elapsed / cycle), shape.rounds - 1);
      const into = elapsed - index * cycle;
      const working = into < shape.workSeconds || index === shape.rounds - 1;
      const phaseLeft = working ? shape.workSeconds - into : cycle - into;
      return {
        ...base,
        phase: finished ? "done" : working ? "work" : "rest",
        phaseLeftSeconds: finished ? 0 : phaseLeft,
        round: index + 1,
        rounds: shape.rounds,
      };
    }
    case "steps": {
      let start = 0;
      let index = 0;
      for (; index < shape.steps.length - 1; index++) {
        const seconds = (shape.steps[index] as TimerStep).seconds;
        if (elapsed < start + seconds) break;
        start += seconds;
      }
      const step = shape.steps[index] as TimerStep;
      return {
        ...base,
        phase: finished ? "done" : "step",
        phaseLeftSeconds: finished ? 0 : start + step.seconds - elapsed,
        round: index + 1,
        rounds: shape.steps.length,
        step,
      };
    }
  }
}

/** How many rounds or steps a timer counts, or null where it counts none. */
function roundsOf(shape: TimerShape): number | null {
  switch (shape.kind) {
    case "rest":
      return 1;
    case "intervals":
    case "every_minute":
      return shape.rounds;
    case "steps":
      return shape.steps.length;
    default:
      return null;
  }
}

/**
 * The moment the timer's phase next changes (the lead-in's end, a round, a
 * step, the end), for the phone to play its tone; null while paused, once
 * finished, or for a stopwatch with no cap.
 */
export function nextChangeAt(record: TimerRecord, now: number): number | null {
  const state = timerState(record, now);
  if (state.finished || state.paused || state.phaseLeftSeconds === null) return null;
  const runStart = record.startedAt + record.pausedMs + record.leadInMs;
  if (state.phase === "lead_in") return runStart;
  return runStart + (state.elapsedSeconds + state.phaseLeftSeconds) * 1000;
}

/**
 * The result a finished timer starts its form with (feature spec §51): the
 * rounds or steps finished, or the time. As many rounds as possible, and a
 * stopwatch that reached its cap, start at nothing: the member types what
 * they did. A round of intervals is finished when its work is.
 */
export function timerResult(record: TimerRecord, now: number): TimedResult {
  const state = timerState(record, now);
  const { shape } = record;
  const atEnd = state.totalLeftSeconds === 0;
  switch (shape.kind) {
    case "for_time":
      return state.capped
        ? { kind: "capped", reps: 0 }
        : { kind: "time", seconds: Math.max(1, state.elapsedSeconds) };
    case "as_many_rounds":
      return { kind: "rounds", rounds: 0, reps: 0 };
    case "intervals": {
      const into =
        state.elapsedSeconds - (state.round - 1) * (shape.workSeconds + shape.restSeconds);
      const done = atEnd ? shape.rounds : state.round - 1 + (into >= shape.workSeconds ? 1 : 0);
      return { kind: "rounds", rounds: done, reps: null };
    }
    case "every_minute":
      return {
        kind: "rounds",
        rounds: Math.floor(state.elapsedSeconds / shape.roundSeconds),
        reps: null,
      };
    case "steps":
    case "rest":
      return { kind: "rounds", rounds: atEnd ? (state.rounds ?? 1) : state.round - 1, reps: null };
  }
}
