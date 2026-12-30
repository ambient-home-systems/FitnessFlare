import {
  LIMITS,
  ROUTINE_TIMER_KINDS,
  type TimedResult,
  type TimerKind,
  type TimerRecord,
  TimerShape,
  type TimerState,
  timerLength,
  timerResult,
  timerState,
} from "@fitnessflare/schema";
import {
  Check,
  ChevronRight,
  FastForward,
  Pause,
  Play,
  Plus,
  Square,
  Timer,
  Trash2,
} from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { strings } from "../../strings";
import { AppLink, type Target } from "../../ui/AppLink";
import { Button } from "../../ui/Button";
import { Card, Rows } from "../../ui/Card";
import { FIELD, FieldProblem, TextField } from "../../ui/Field";
import { Notice } from "../../ui/Notice";
import { Sheet } from "../../ui/Sheet";
import { Switch } from "../../ui/Switch";
import { type AlertOffer, AlertOfferCard, type NoAlert, NoAlertLine } from "./AlertParts";

/*
 * Training's timers (feature spec §51; T3.11's mock screens). Each screen is
 * given its data as props: the list of kinds, a kind set up before it starts,
 * a timer running (its record and the moment, read through the shared
 * `timerState()`, so the screen shows exactly what the clock says), its end
 * with the result to log, and the panel a routine's timer is drawn in above
 * a workout's exercises.
 */

const t = strings.timers;

/** The kinds the Timers place offers; a rest belongs to a workout's sets (§44). */
export type RunKind = (typeof ROUTINE_TIMER_KINDS)[number];
export const RUN_KINDS: readonly RunKind[] = ROUTINE_TIMER_KINDS;

/** What a timer is set up with the first time (Default): common, plain numbers. */
export const STARTING_SHAPES: { [K in RunKind]: Extract<TimerShape, { kind: K }> } = {
  intervals: { kind: "intervals", workSeconds: 40, restSeconds: 20, rounds: 8 },
  every_minute: { kind: "every_minute", rounds: 10, roundSeconds: 60 },
  as_many_rounds: { kind: "as_many_rounds", seconds: 12 * 60 },
  for_time: { kind: "for_time", capSeconds: null },
  steps: {
    kind: "steps",
    steps: [
      { name: "Warm up", seconds: 5 * 60 },
      { name: "Work", seconds: 20 * 60 },
      { name: "Cool down", seconds: 5 * 60 },
    ],
  },
};

/** Seconds as a clock: "0:45", "12:05", "1:02:05". */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  return hours > 0 ? t.clockHours(hours, minutes, s % 60) : t.clock(minutes, s % 60);
}

/** A length in words: "24 min", "1 h 5 min", "1 min 30 s". */
export function lengthWords(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return t.lengthWords(Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60);
}

/** The line under a timer's numbers, and on the list: "8 rounds: 13 min 40 s". */
export function wholeLine(shape: TimerShape): string {
  const length = timerLength(shape);
  switch (shape.kind) {
    case "intervals":
      return t.whole.intervals(shape.rounds, lengthWords(length ?? 0));
    case "every_minute":
      return t.whole.every_minute(shape.rounds, lengthWords(length ?? 0));
    case "as_many_rounds":
      return t.whole.as_many_rounds(lengthWords(shape.seconds));
    case "for_time":
      return t.whole.for_time(shape.capSeconds === null ? null : lengthWords(shape.capSeconds));
    case "steps":
      return t.whole.steps(shape.steps.length, lengthWords(length ?? 0));
    case "rest":
      return lengthWords(shape.seconds);
  }
}

/** A timed workout's result as History and Today show it, in place of its sets. */
export function resultLine(result: TimedResult): string {
  switch (result.kind) {
    case "rounds":
      return t.resultLine.rounds(result.rounds, result.reps);
    case "time":
      return t.resultLine.time(clock(result.seconds));
    case "capped":
      return t.resultLine.capped(result.reps);
  }
}

// ---------------------------------------------------------------------------
// The list of kinds.

/**
 * The Timers place (`/training/timers`): one row a kind, each with its line,
 * and what it was last set up with on this phone. Timers run with no
 * connection, so nothing here is turned off offline.
 */
export function TimerListScreen({
  last,
  links,
}: {
  /** The last timer set up of each kind, remembered on this phone. */
  last: Partial<Record<RunKind, TimerShape>>;
  links: { open: (kind: RunKind) => Target };
}) {
  return (
    <>
      <p className="px-1 text-subhead text-ink-secondary">{t.intro}</p>
      <Card flush label={t.kindsLabel}>
        <Rows>
          {RUN_KINDS.map((kind) => {
            const remembered = last[kind];
            return (
              <li key={kind}>
                <AppLink
                  link={links.open(kind)}
                  className="transition-ff flex min-h-touch items-center gap-3 py-3 text-ink no-underline"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-body font-semibold">{t.kinds[kind]}</span>
                    <span className="block text-footnote text-ink-secondary">
                      {remembered ? t.lastUsed(wholeLine(remembered)) : t.kindLines[kind]}
                    </span>
                  </span>
                  <ChevronRight
                    aria-hidden="true"
                    size={20}
                    className="flex-none text-ink-secondary"
                  />
                </AppLink>
              </li>
            );
          })}
        </Rows>
      </Card>
    </>
  );
}

// ---------------------------------------------------------------------------
// Before it starts.

type Span = { min: string; sec: string };

function spanOf(seconds: number): Span {
  return { min: String(Math.floor(seconds / 60)), sec: String(seconds % 60) };
}

/** Seconds from minutes and seconds typed, or null when either is not a whole number. */
function secondsOf(span: Span): number | null {
  const min = span.min.trim() === "" ? 0 : Number(span.min);
  const sec = span.sec.trim() === "" ? 0 : Number(span.sec);
  if (!Number.isInteger(min) || !Number.isInteger(sec) || min < 0 || sec < 0 || sec > 59) {
    return null;
  }
  return min * 60 + sec;
}

const inRange = (n: number | null, min: number, max: number): n is number =>
  n !== null && n >= min && n <= max;

const spanOk = (n: number | null): n is number =>
  inRange(n, LIMITS.timerSpanSeconds.min, LIMITS.timerSpanSeconds.max);

/** A time typed as minutes and seconds, side by side, under one label. */
function SpanField({
  label,
  value,
  onChange,
  hint,
  problem,
}: {
  label: string;
  value: Span;
  onChange: (span: Span) => void;
  hint?: string;
  problem?: string;
}) {
  const id = useId();
  return (
    <fieldset aria-describedby={problem ? `${id}-problem` : hint ? `${id}-hint` : undefined}>
      <legend className="mb-1 block text-subhead font-semibold">{label}</legend>
      <div className="flex items-center gap-2">
        <input
          aria-label={`${label}, ${t.min}`}
          inputMode="numeric"
          value={value.min}
          onChange={(event) => onChange({ ...value, min: event.target.value })}
          aria-invalid={problem ? true : undefined}
          className={`${FIELD.replace("w-full", "w-20")} text-right tabular-nums`}
        />
        <span className="text-subhead text-ink-secondary">{t.min}</span>
        <input
          aria-label={`${label}, ${t.sec}`}
          inputMode="numeric"
          value={value.sec}
          onChange={(event) => onChange({ ...value, sec: event.target.value })}
          aria-invalid={problem ? true : undefined}
          className={`${FIELD.replace("w-full", "w-20")} text-right tabular-nums`}
        />
        <span className="text-subhead text-ink-secondary">{t.sec}</span>
      </div>
      {hint && !problem ? (
        <p id={`${id}-hint`} className="mt-1 text-footnote text-ink-secondary">
          {hint}
        </p>
      ) : null}
      {problem ? <FieldProblem id={`${id}-problem`}>{problem}</FieldProblem> : null}
    </fieldset>
  );
}

type StepDraft = { key: number; name: string; span: Span };

/** What the setup form holds as typed: every kind's fields, so switching kinds keeps nothing odd. */
type Draft = {
  work: Span;
  rest: Span;
  rounds: string;
  round: Span;
  length: Span;
  capped: boolean;
  cap: Span;
  steps: StepDraft[];
};

function draftOf(shape: TimerShape): Draft {
  const blank: Draft = {
    work: spanOf(STARTING_SHAPES.intervals.workSeconds),
    rest: spanOf(STARTING_SHAPES.intervals.restSeconds),
    rounds: String(STARTING_SHAPES.intervals.rounds),
    round: spanOf(60),
    length: spanOf(STARTING_SHAPES.as_many_rounds.seconds),
    capped: false,
    cap: spanOf(20 * 60),
    steps: STARTING_SHAPES.steps.steps.map((step, key) => ({
      key,
      name: step.name,
      span: spanOf(step.seconds),
    })),
  };
  switch (shape.kind) {
    case "intervals":
      return {
        ...blank,
        work: spanOf(shape.workSeconds),
        rest: spanOf(shape.restSeconds),
        rounds: String(shape.rounds),
      };
    case "every_minute":
      return { ...blank, rounds: String(shape.rounds), round: spanOf(shape.roundSeconds) };
    case "as_many_rounds":
      return { ...blank, length: spanOf(shape.seconds) };
    case "for_time":
      return shape.capSeconds === null
        ? blank
        : { ...blank, capped: true, cap: spanOf(shape.capSeconds) };
    case "steps":
      return {
        ...blank,
        steps: shape.steps.map((step, key) => ({
          key,
          name: step.name,
          span: spanOf(step.seconds),
        })),
      };
    case "rest":
      return blank;
  }
}

type Problems = Partial<Record<"work" | "rest" | "rounds" | "round" | "length" | "cap", string>> & {
  steps?: Record<number, { name?: string; time?: string }>;
  whole?: string;
};

/** The shape typed, and what is wrong with it field by field. */
function read(kind: RunKind, draft: Draft): { shape: TimerShape | null; problems: Problems } {
  const problems: Problems = {};
  const rounds = Number(draft.rounds);
  const roundsOk = Number.isInteger(rounds) && rounds >= 1 && rounds <= LIMITS.timerRounds;
  let shape: TimerShape | null = null;
  switch (kind) {
    case "intervals": {
      const work = secondsOf(draft.work);
      const rest = secondsOf(draft.rest);
      if (!spanOk(work)) problems.work = t.spanRange;
      if (!spanOk(rest)) problems.rest = t.spanRange;
      if (!roundsOk) problems.rounds = t.roundsRange;
      if (spanOk(work) && spanOk(rest) && roundsOk) {
        shape = { kind, workSeconds: work, restSeconds: rest, rounds };
      }
      break;
    }
    case "every_minute": {
      const round = secondsOf(draft.round);
      const roundOk = inRange(round, 60, LIMITS.timerSpanSeconds.max);
      if (!roundsOk) problems.rounds = t.roundsRange;
      if (!roundOk) problems.round = t.spanRange;
      if (roundsOk && roundOk) shape = { kind, rounds, roundSeconds: round };
      break;
    }
    case "as_many_rounds": {
      const length = secondsOf(draft.length);
      if (!inRange(length, LIMITS.timerSpanSeconds.min, LIMITS.timerSeconds)) {
        problems.length = t.lengthRange;
      } else shape = { kind, seconds: length };
      break;
    }
    case "for_time": {
      const cap = secondsOf(draft.cap);
      if (!draft.capped) shape = { kind, capSeconds: null };
      else if (!inRange(cap, LIMITS.timerSpanSeconds.min, LIMITS.timerSeconds)) {
        problems.cap = t.lengthRange;
      } else shape = { kind, capSeconds: cap };
      break;
    }
    case "steps": {
      const steps: Record<number, { name?: string; time?: string }> = {};
      const read = draft.steps.map((step) => {
        const seconds = secondsOf(step.span);
        const name = step.name.trim();
        if (name === "") steps[step.key] = { ...steps[step.key], name: t.stepNameNeeded };
        if (!spanOk(seconds)) steps[step.key] = { ...steps[step.key], time: t.spanRange };
        return { name, seconds: seconds ?? 0 };
      });
      if (Object.keys(steps).length > 0) problems.steps = steps;
      else shape = { kind, steps: read };
      break;
    }
  }
  if (shape && !TimerShape.safeParse(shape).success) {
    problems.whole = t.lengthRange;
    shape = null;
  }
  return { shape, problems };
}

/**
 * A kind set up before it starts (§51): its numbers, the whole length under
 * them, what the phone cannot do, and Start. The tone is opened by the press
 * that starts it.
 */
export function TimerSetupScreen({
  kind,
  start,
  tried: triedAtFirst = false,
  sound,
  cannot,
  links,
  onStart,
  alertOffer,
  alertsOn = false,
}: {
  kind: RunKind;
  /** What it was last set up with on this phone, or the kind's first numbers. */
  start: TimerShape;
  /** Opens with every problem shown, as after a press of Start. */
  tried?: boolean;
  /** Whether timers sound (Training settings). */
  sound: boolean;
  /** What this phone cannot do, said before the timer starts. */
  cannot: ("tone" | "awake")[];
  links: { settings: Target };
  onStart: (shape: TimerShape) => void;
  /** Alerts on a locked phone (T3.33): offered once, until turned on or put off. */
  alertOffer?: AlertOffer;
  /** Alerts on a locked phone are on for this phone: the line under the form says so. */
  alertsOn?: boolean;
}) {
  const [draft, setDraft] = useState<Draft>(() => draftOf(start));
  const [tried, setTried] = useState(triedAtFirst);
  const [nextKey, setNextKey] = useState(100);
  const { shape, problems } = read(kind, draft);
  const shown = tried ? problems : {};
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (shape) onStart(shape);
  };
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      <p className="px-1 text-subhead text-ink-secondary">{t.kindLines[kind]}</p>
      {alertOffer ? <AlertOfferCard offer={alertOffer} /> : null}
      <Card>
        <div className="flex flex-col gap-4">
          {kind === "intervals" ? (
            <>
              <SpanField
                label={t.work}
                value={draft.work}
                onChange={(work) => set({ work })}
                problem={shown.work}
              />
              <SpanField
                label={t.rest}
                value={draft.rest}
                onChange={(rest) => set({ rest })}
                problem={shown.rest}
              />
            </>
          ) : null}
          {kind === "intervals" || kind === "every_minute" ? (
            <TextField
              label={t.roundsLabel}
              inputMode="numeric"
              value={draft.rounds}
              onChange={(rounds) => set({ rounds })}
              problem={shown.rounds}
              className="max-w-40"
            />
          ) : null}
          {kind === "every_minute" ? (
            <SpanField
              label={t.roundLength}
              value={draft.round}
              onChange={(round) => set({ round })}
              hint={t.roundLengthHint}
              problem={shown.round}
            />
          ) : null}
          {kind === "as_many_rounds" ? (
            <SpanField
              label={t.length}
              value={draft.length}
              onChange={(length) => set({ length })}
              problem={shown.length}
            />
          ) : null}
          {kind === "for_time" ? (
            <>
              <Switch
                label={t.capOn}
                checked={draft.capped}
                onChange={(capped) => set({ capped })}
                hint={draft.capped ? t.capOnHint : t.capOffHint}
              />
              {draft.capped ? (
                <SpanField
                  label={t.cap}
                  value={draft.cap}
                  onChange={(cap) => set({ cap })}
                  problem={shown.cap}
                />
              ) : null}
            </>
          ) : null}
          {kind === "steps" ? (
            <fieldset>
              <legend className="mb-1 text-subhead font-semibold">{t.stepsLabel}</legend>
              <ol className="flex flex-col gap-4">
                {draft.steps.map((step, index) => {
                  const problem = shown.steps?.[step.key];
                  const name = step.name.trim() || t.stepNumber(index + 1);
                  return (
                    <li
                      key={step.key}
                      className="flex flex-col gap-2 border-t border-rule pt-3 first:border-t-0 first:pt-0"
                    >
                      <div className="flex items-end gap-2">
                        <TextField
                          className="min-w-0 flex-1"
                          label={t.stepNumber(index + 1)}
                          value={step.name}
                          maxLength={60}
                          onChange={(value) =>
                            set({
                              steps: draft.steps.map((s) =>
                                s.key === step.key ? { ...s, name: value } : s,
                              ),
                            })
                          }
                          problem={problem?.name}
                        />
                        <Button
                          variant="plain"
                          aria-label={t.removeStep(name)}
                          disabled={draft.steps.length === 1}
                          icon={<Trash2 aria-hidden="true" size={20} />}
                          onClick={() =>
                            set({ steps: draft.steps.filter((s) => s.key !== step.key) })
                          }
                        />
                      </div>
                      <SpanField
                        label={t.stepTime}
                        value={step.span}
                        onChange={(span) =>
                          set({
                            steps: draft.steps.map((s) =>
                              s.key === step.key ? { ...s, span } : s,
                            ),
                          })
                        }
                        problem={problem?.time}
                      />
                    </li>
                  );
                })}
              </ol>
              {draft.steps.length < LIMITS.timerSteps ? (
                <Button
                  variant="plain"
                  className="mt-2 self-start"
                  icon={<Plus aria-hidden="true" size={20} />}
                  onClick={() => {
                    set({ steps: [...draft.steps, { key: nextKey, name: "", span: spanOf(60) }] });
                    setNextKey((k) => k + 1);
                  }}
                >
                  {t.addStep}
                </Button>
              ) : (
                <p className="mt-2 text-footnote text-ink-secondary">{t.stepsFull}</p>
              )}
            </fieldset>
          ) : null}
        </div>
        <p className="mt-4 text-body font-semibold tabular-nums" aria-live="polite">
          {shape ? wholeLine(shape) : "\u00a0"}
        </p>
        {shown.whole ? <FieldProblem>{shown.whole}</FieldProblem> : null}
      </Card>
      <p className="px-1 text-footnote text-ink-secondary">
        {alertsOn ? strings.alerts.lockedOn : sound ? t.locked : t.soundOff}
      </p>
      {sound ? null : (
        <AppLink
          link={links.settings}
          className="transition-ff inline-flex min-h-touch items-center self-start px-1 text-subhead font-semibold no-underline"
        >
          {t.soundSetting}
        </AppLink>
      )}
      {cannot.includes("tone") && sound ? <Notice>{t.noTone}</Notice> : null}
      {cannot.includes("awake") ? <Notice>{t.noAwake}</Notice> : null}
      <Button type="submit" full icon={<Play aria-hidden="true" size={20} />}>
        {t.start}
      </Button>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Running.

/** What comes after the span under way, in words, or null where nothing is said. */
function nextOf(shape: TimerShape, state: TimerState): string | null {
  const last = state.rounds !== null && state.round >= state.rounds;
  switch (shape.kind) {
    case "intervals":
      if (state.phase === "work") {
        return last ? t.nextEnd : t.nextSpan(t.phases.rest, clock(shape.restSeconds));
      }
      return t.nextSpan(t.phases.work, clock(shape.workSeconds));
    case "every_minute":
      return last ? t.nextEnd : t.nextRound(state.round + 1);
    case "steps": {
      const next = shape.steps[state.round];
      return next ? t.nextSpan(next.name, clock(next.seconds)) : t.nextEnd;
    }
    default:
      return null;
  }
}

/** What the span is, in words, never by colour alone. */
function phaseWords(state: TimerState): string {
  if (state.phase === "step" && state.step) return state.step.name;
  return t.phases[state.phase];
}

/**
 * A timer running (§51): the time left in this span, large; what the span
 * is in words; the round; what comes next; Pause and End. Nothing else is on
 * the screen. A stopwatch shows the time gone and Finish. Everything is read
 * from the clock through `timerState()`.
 */
export function TimerRunScreen({
  record,
  now,
  foundAgain = false,
  ending = false,
  onSkip,
  onPause,
  onResume,
  onEnd,
  onFinish,
  onKeepGoing,
  onConfirmEnd,
  noAlert,
}: {
  record: TimerRecord;
  now: number;
  /** The app was opened again and found it running. */
  foundAgain?: boolean;
  /** The question after End is open. */
  ending?: boolean;
  onSkip: () => void;
  onPause: () => void;
  onResume: () => void;
  /** End early: asks first. */
  onEnd: () => void;
  /** A stopwatch's Finish: its end, not an early one. */
  onFinish: () => void;
  onKeepGoing: () => void;
  onConfirmEnd: () => void;
  /** Why a locked phone gives this timer no alert (T3.33), when it does not. */
  noAlert?: NoAlert;
}) {
  const state = timerState(record, now);
  const { shape } = record;
  const stopwatch = shape.kind === "for_time";
  const leadIn = state.phase === "lead_in";
  const big = leadIn
    ? String(state.phaseLeftSeconds ?? 0)
    : stopwatch
      ? clock(state.elapsedSeconds)
      : clock(state.phaseLeftSeconds ?? 0);
  const next = leadIn ? null : nextOf(shape, state);
  const showWhole =
    !leadIn &&
    state.totalLeftSeconds !== null &&
    state.totalLeftSeconds !== state.phaseLeftSeconds &&
    !stopwatch;
  return (
    <>
      {foundAgain ? <Notice>{t.foundAgain}</Notice> : null}
      {noAlert && state.phase !== "done" ? (
        <div className="px-1">
          <NoAlertLine why={noAlert} />
        </div>
      ) : null}
      <Card>
        <div className="flex flex-col items-center gap-2 py-6 text-center">
          <p className="text-title3 font-bold" data-testid="timer-phase">
            {leadIn ? t.leadIn : phaseWords(state)}
          </p>
          <p className="text-subhead text-ink-secondary">
            {leadIn ? t.phases.lead_in : stopwatch ? t.timeGone : t.timeLeft}
          </p>
          <p className="text-timer leading-none font-bold tabular-nums" aria-live="off">
            {big}
          </p>
          {!leadIn && state.rounds !== null && shape.kind !== "rest" ? (
            <p className="text-body font-semibold tabular-nums">
              {shape.kind === "steps"
                ? t.stepOf(state.round, state.rounds)
                : t.roundOf(state.round, state.rounds)}
            </p>
          ) : null}
          {stopwatch && shape.capSeconds !== null ? (
            <p className="text-body tabular-nums">{t.capAt(clock(shape.capSeconds))}</p>
          ) : null}
          {showWhole ? (
            <p className="text-subhead text-ink-secondary tabular-nums">
              {t.wholeLeft(clock(state.totalLeftSeconds ?? 0))}
            </p>
          ) : null}
          {next ? <p className="text-subhead text-ink-secondary">{next}</p> : null}
          {state.paused ? <p className="text-body font-semibold">{t.paused}</p> : null}
        </div>
      </Card>
      {leadIn ? (
        <Button
          variant="secondary"
          full
          icon={<FastForward aria-hidden="true" size={20} />}
          onClick={onSkip}
        >
          {t.skip}
        </Button>
      ) : null}
      <div className="grid grid-cols-2 gap-3">
        {state.paused ? (
          <Button
            variant="secondary"
            icon={<Play aria-hidden="true" size={20} />}
            onClick={onResume}
          >
            {t.resume}
          </Button>
        ) : (
          <Button
            variant="secondary"
            icon={<Pause aria-hidden="true" size={20} />}
            onClick={onPause}
          >
            {t.pause}
          </Button>
        )}
        {stopwatch && !leadIn ? (
          <Button icon={<Check aria-hidden="true" size={20} />} onClick={onFinish}>
            {t.finish}
          </Button>
        ) : (
          <Button icon={<Square aria-hidden="true" size={18} />} onClick={onEnd}>
            {t.end}
          </Button>
        )}
      </div>
      {ending ? (
        <Sheet open onClose={onKeepGoing} title={t.endTitle}>
          <div className="flex flex-col gap-3 px-4">
            <p className="text-body">{t.endBody}</p>
            <Button full onClick={onConfirmEnd}>
              {t.endConfirm}
            </Button>
            <Button full variant="secondary" onClick={onKeepGoing}>
              {t.keepGoing}
            </Button>
          </div>
        </Sheet>
      ) : null}
    </>
  );
}

// ---------------------------------------------------------------------------
// The end.

/** How a timer's end is said: when it ended, and whether it was early. */
export type TimerEnd = {
  /** The moment it ended, as the phone's local time ("18:42"), said when it ended while away. */
  endedAt: string | null;
};

/** The state of logging it. */
export type LogStatus = "ready" | "logging";

function NumberField({
  label,
  value,
  onChange,
  problem,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  problem?: string;
}) {
  return (
    <TextField
      label={label}
      inputMode="numeric"
      value={value}
      onChange={onChange}
      problem={problem}
      className="max-w-48"
    />
  );
}

const wholeNumber = (typed: string, max: number): number | null => {
  const n = Number(typed);
  return typed.trim() !== "" && Number.isInteger(n) && n >= 0 && n <= max ? n : null;
};

/**
 * A timer's end (§51): what was finished, with the fields the kind asks for
 * and a note; "Log it" makes a workout of the timed kind for today, and
 * "Done" logs nothing. Logging works with no connection: the workout waits
 * on the phone like any other.
 */
export function TimerResultScreen({
  record,
  now,
  end,
  day,
  tried: triedAtFirst = false,
  status,
  onLog,
  onDone,
}: {
  record: TimerRecord;
  now: number;
  end: TimerEnd;
  /** The day it is logged on, in words: "today, Mon 21 Dec". */
  day: string;
  tried?: boolean;
  status: LogStatus;
  onLog: (result: TimedResult, note: string | null) => void;
  onDone: () => void;
}) {
  const state = timerState(record, now);
  const start = timerResult(record, now);
  const early = record.stoppedAt !== null && !state.capped && record.shape.kind !== "for_time";
  const [rounds, setRounds] = useState(
    start.kind === "rounds" && (record.shape.kind !== "as_many_rounds" || start.rounds > 0)
      ? String(start.rounds)
      : "",
  );
  const [reps, setReps] = useState(
    start.kind === "capped" && start.reps > 0
      ? String(start.reps)
      : start.kind === "rounds" && start.reps
        ? String(start.reps)
        : "",
  );
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(triedAtFirst);
  const kind = record.shape.kind;
  const roundsN = wholeNumber(rounds, 10_000);
  const repsN = wholeNumber(reps, LIMITS.setReps);
  const repsOptional = kind === "as_many_rounds" && reps.trim() === "";

  let result: TimedResult | null = null;
  if (start.kind === "time") result = start;
  else if (start.kind === "capped")
    result = repsN === null ? null : { kind: "capped", reps: repsN };
  else if (roundsN !== null && (repsOptional || kind !== "as_many_rounds" || repsN !== null)) {
    result = {
      kind: "rounds",
      rounds: roundsN,
      reps: kind === "as_many_rounds" && !repsOptional ? repsN : null,
    };
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (result) onLog(result, note.trim() === "" ? null : note.trim());
  };
  const heading = early ? t.endedEarly : state.capped ? t.capReached : t.doneTitle;
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      <Card>
        <h2 className="text-title3 font-bold">{heading}</h2>
        <p className="mt-1 text-body">{wholeLine(record.shape)}</p>
        {end.endedAt ? <p className="mt-1 text-body">{t.endedAt(end.endedAt)}</p> : null}
        {state.capped && record.shape.kind === "for_time" && record.shape.capSeconds !== null ? (
          <p className="mt-1 text-body">{t.capReachedLine(clock(record.shape.capSeconds))}</p>
        ) : null}
      </Card>
      <Card>
        <h2 className="mb-3 text-body font-semibold">{t.result}</h2>
        <div className="flex flex-col gap-4">
          {start.kind === "time" ? (
            <div>
              <p className="mb-1 text-subhead font-semibold">{t.timeTaken}</p>
              <p className="text-large font-bold tabular-nums">{clock(start.seconds)}</p>
            </div>
          ) : start.kind === "capped" ? (
            <NumberField
              label={t.capReps}
              value={reps}
              onChange={setReps}
              problem={tried && repsN === null ? t.numberRange : undefined}
            />
          ) : (
            <>
              <NumberField
                label={kind === "steps" ? t.stepsDone : t.roundsDone}
                value={rounds}
                onChange={setRounds}
                problem={tried && roundsN === null ? t.numberRange : undefined}
              />
              {kind === "as_many_rounds" ? (
                <NumberField
                  label={t.repsInto}
                  value={reps}
                  onChange={setReps}
                  problem={tried && !repsOptional && repsN === null ? t.numberRange : undefined}
                />
              ) : null}
            </>
          )}
          <TextField label={t.note} value={note} onChange={setNote} maxLength={LIMITS.noteLength} />
        </div>
      </Card>
      <p className="px-1 text-footnote text-ink-secondary">{t.logHint(day)}</p>
      <Button type="submit" full busy={status === "logging" ? t.logging : false}>
        {t.logIt}
      </Button>
      <Button variant="secondary" full onClick={onDone}>
        {t.done}
      </Button>
      <p className="px-1 text-footnote text-ink-secondary">{t.doneHint}</p>
    </form>
  );
}

/**
 * After "Log it": the workout as Today and History list it, with its line
 * while it waits on the phone (§53.2), and the ways on.
 */
export function TimerLoggedScreen({
  name,
  length,
  result,
  day,
  waiting,
  links,
}: {
  name: string;
  length: string;
  result: TimedResult;
  day: string;
  /** Kept on this phone until there is a connection. */
  waiting: boolean;
  links: { today: Target; another: Target };
}) {
  return (
    <>
      <Card>
        <h2 className="text-title3 font-bold">{t.logged}</h2>
        <p className="mt-1 text-body">{t.loggedLine(day)}</p>
      </Card>
      <Card flush>
        <Rows>
          <li>
            <AppLink
              link={links.today}
              className="transition-ff flex min-h-touch items-center gap-3 py-3 text-ink no-underline"
            >
              <Timer aria-hidden="true" size={20} className="flex-none text-ink-secondary" />
              <span className="min-w-0 flex-1">
                <span className="block text-body">
                  {t.workoutRow(name, length, resultLine(result))}
                </span>
                {waiting ? (
                  <span className="block text-footnote text-ink-secondary">{t.waiting}</span>
                ) : null}
              </span>
              <ChevronRight aria-hidden="true" size={20} className="flex-none text-ink-secondary" />
            </AppLink>
          </li>
        </Rows>
      </Card>
      <AppLink
        link={links.today}
        className="transition-ff inline-flex min-h-touch items-center px-1 font-semibold no-underline"
      >
        {t.toToday}
      </AppLink>
      <AppLink
        link={links.another}
        className="transition-ff inline-flex min-h-touch items-center px-1 font-semibold no-underline"
      >
        {t.another}
      </AppLink>
    </>
  );
}

// ---------------------------------------------------------------------------
// With a routine.

/**
 * A routine's timer, as the workout screen draws it above the exercises
 * (§51): the span, its time left, the round, Pause and End. Sets are ticked
 * below it as usual and no rest timer starts. At its end it holds the
 * result, which finishing the workout keeps; the numbers the member types
 * (rounds, reps) are changed in place.
 */
export function TimerPanel({
  record,
  now,
  result = null,
  ending = false,
  onSkip,
  onPause,
  onResume,
  onEnd,
  onKeepGoing,
  onConfirmEnd,
  onResult,
}: {
  record: TimerRecord;
  now: number;
  /** The result kept with the workout, once the timer has ended. */
  result?: TimedResult | null;
  /** The question after End is open. */
  ending?: boolean;
  onSkip?: () => void;
  onPause: () => void;
  onResume: () => void;
  /** End: a stopwatch's Finish ends it at once; any other kind asks first. */
  onEnd: () => void;
  onKeepGoing?: () => void;
  onConfirmEnd?: () => void;
  onResult?: (result: TimedResult) => void;
}) {
  const state = timerState(record, now);
  const { shape } = record;
  const stopwatch = shape.kind === "for_time";
  if (state.finished) {
    const shown = result ?? timerResult(record, now);
    const early = record.stoppedAt !== null && !state.capped && !stopwatch;
    return (
      <Card label={t.routineTimer}>
        <p className="text-subhead text-ink-secondary">{t.kinds[shape.kind]}</p>
        <p className="text-body font-semibold">
          {early ? t.endedEarly : state.capped ? t.capReached : t.doneTitle}
        </p>
        <p className="mt-1 text-body tabular-nums">{resultLine(shown)}</p>
        {onResult && shown.kind !== "time" ? (
          <PanelResult kind={shape.kind} result={shown} onResult={onResult} />
        ) : null}
        <p className="mt-2 text-footnote text-ink-secondary">{t.routineKept}</p>
      </Card>
    );
  }
  const time =
    state.phase === "lead_in"
      ? String(state.phaseLeftSeconds ?? 0)
      : stopwatch
        ? clock(state.elapsedSeconds)
        : clock(state.phaseLeftSeconds ?? 0);
  return (
    <Card label={t.routineTimer}>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-subhead text-ink-secondary">
            {t.kinds[shape.kind]}
            {state.rounds !== null && shape.kind !== "rest" && state.phase !== "lead_in"
              ? ` · ${shape.kind === "steps" ? t.stepOf(state.round, state.rounds) : t.roundOf(state.round, state.rounds)}`
              : ""}
          </p>
          <p className="text-body font-semibold">
            {state.phase === "lead_in" ? t.leadIn : phaseWords(state)}
            {state.paused ? ` · ${t.paused}` : ""}
          </p>
        </div>
        <p className="text-large font-bold tabular-nums" data-testid="timer-panel-time">
          {time}
        </p>
      </div>
      {state.phase === "lead_in" && onSkip ? (
        <Button
          variant="plain"
          full
          icon={<FastForward aria-hidden="true" size={20} />}
          onClick={onSkip}
        >
          {t.skip}
        </Button>
      ) : null}
      <div className="mt-3 grid grid-cols-2 gap-3">
        {state.paused ? (
          <Button
            variant="secondary"
            icon={<Play aria-hidden="true" size={20} />}
            onClick={onResume}
          >
            {t.resume}
          </Button>
        ) : (
          <Button
            variant="secondary"
            icon={<Pause aria-hidden="true" size={20} />}
            onClick={onPause}
          >
            {t.pause}
          </Button>
        )}
        <Button variant="secondary" icon={<Square aria-hidden="true" size={18} />} onClick={onEnd}>
          {stopwatch ? t.finish : t.end}
        </Button>
      </div>
      <p className="mt-2 text-footnote text-ink-secondary">{t.routineHint}</p>
      {ending && onKeepGoing && onConfirmEnd ? (
        <Sheet open onClose={onKeepGoing} title={t.endTitle}>
          <div className="flex flex-col gap-3 px-4">
            <p className="text-body">{t.endBody}</p>
            <Button full onClick={onConfirmEnd}>
              {t.endConfirm}
            </Button>
            <Button full variant="secondary" onClick={onKeepGoing}>
              {t.keepGoing}
            </Button>
          </div>
        </Sheet>
      ) : null}
    </Card>
  );
}

/** A routine timer's result, changed in place: each number kept as soon as it reads as one. */
function PanelResult({
  kind,
  result,
  onResult,
}: {
  kind: TimerKind;
  result: Exclude<TimedResult, { kind: "time" }>;
  onResult: (result: TimedResult) => void;
}) {
  const [rounds, setRounds] = useState(
    result.kind === "rounds" && (kind !== "as_many_rounds" || result.rounds > 0)
      ? String(result.rounds)
      : "",
  );
  const [reps, setReps] = useState(result.reps ? String(result.reps) : "");
  const roundsN = wholeNumber(rounds, 10_000);
  const repsN = wholeNumber(reps, LIMITS.setReps);
  const keep = (nextRounds: string, nextReps: string) => {
    const r = wholeNumber(nextRounds, 10_000);
    const p = wholeNumber(nextReps, LIMITS.setReps);
    if (result.kind === "capped") {
      if (p !== null) onResult({ kind: "capped", reps: p });
      return;
    }
    if (r === null) return;
    if (kind === "as_many_rounds") {
      if (nextReps.trim() === "") onResult({ kind: "rounds", rounds: r, reps: null });
      else if (p !== null) onResult({ kind: "rounds", rounds: r, reps: p });
      return;
    }
    onResult({ kind: "rounds", rounds: r, reps: null });
  };
  return (
    <div className="mt-3 flex flex-wrap gap-3">
      {result.kind === "capped" ? (
        <NumberField
          label={t.capReps}
          value={reps}
          onChange={(value) => {
            setReps(value);
            keep(rounds, value);
          }}
          problem={reps.trim() !== "" && repsN === null ? t.numberRange : undefined}
        />
      ) : (
        <>
          <NumberField
            label={kind === "steps" ? t.stepsDone : t.roundsDone}
            value={rounds}
            onChange={(value) => {
              setRounds(value);
              keep(value, reps);
            }}
            problem={rounds.trim() !== "" && roundsN === null ? t.numberRange : undefined}
          />
          {kind === "as_many_rounds" ? (
            <NumberField
              label={t.repsInto}
              value={reps}
              onChange={(value) => {
                setReps(value);
                keep(rounds, value);
              }}
              problem={reps.trim() !== "" && repsN === null ? t.numberRange : undefined}
            />
          ) : null}
        </>
      )}
    </div>
  );
}

/** The kinds' names, for a title. */
export function kindName(kind: TimerKind): string {
  return t.kinds[kind];
}
