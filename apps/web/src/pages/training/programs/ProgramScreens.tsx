import {
  DAYS_A_WEEK,
  type LocalDate,
  PROGRAM_KEYS,
  type ProgramKey,
  programOf,
  type SessionKey,
  sessionKey,
  sessionPlace,
  sortWeekdays,
  WEEKDAYS,
  type Weekday,
  weeksToBeginAt,
} from "@fitnessflare/schema";
import {
  ArrowUpDown,
  Check,
  ChevronRight,
  CircleDashed,
  Play,
  RotateCcw,
  SkipForward,
  Square,
  Timer,
} from "lucide-react";
import { type FormEvent, type ReactNode, useState } from "react";
import { strings } from "../../../strings";
import { AppLink, type Target } from "../../../ui/AppLink";
import { BUTTON_BASE, BUTTON_VARIANTS, Button } from "../../../ui/Button";
import { Card, Rows, SectionTitle } from "../../../ui/Card";
import { ChoiceList } from "../../../ui/ChoiceList";
import { FieldProblem, TextField } from "../../../ui/Field";
import { Notice } from "../../../ui/Notice";
import { Segmented } from "../../../ui/Segmented";
import { Sheet } from "../../../ui/Sheet";
import {
  itemLine,
  programName,
  programWeeks,
  sameSessions,
  sessionLength,
  sessionLine,
  weekAsks,
  weeksAtDays,
} from "./format";

const p = strings.programs;
const DAYS = strings.goals.weekdays;

/*
 * Run programs (feature spec §70): the list, a program written out in full,
 * starting at a week of the member's choosing on two or three weekdays
 * (§70.6), moving to another week, a session with its steps and the ways to
 * mark it, and the end of a session's timer. Given everything as props; the
 * mock feeds them now and T3.25 connects them. A program is general and says
 * so; nothing here says late, missed or behind (§60.4, §70.3).
 */

/** How a session was marked, as a screen shows it. */
export type SessionMarkView =
  | { kind: "activity"; day: LocalDate; name: string; link: Target }
  | { kind: "tick"; day: LocalDate }
  | { kind: "skipped"; day: LocalDate }
  /** Before the week the member began at, or moved past (§70.6). */
  | { kind: "passed"; day: LocalDate };

/** A member on a program. */
export type EnrolmentView = {
  startsOn: LocalDate;
  /** The week they began at: the first with a session not passed over. */
  firstWeek: number;
  weekdays: Weekday[];
  marks: Partial<Record<SessionKey, SessionMarkView>>;
  /** The next session and the day it falls on; null once every session is marked. */
  next: { key: SessionKey; day: LocalDate } | null;
};

/** A program stopped or finished, under Earlier programs (§70.4). */
export type EarlierProgram = {
  key: ProgramKey;
  from: LocalDate;
  to: LocalDate;
  done: number;
  of: number;
};

export type ProgramStatus = "ready" | "saving" | "failed" | "conflict";

const day = (date: LocalDate) => strings.today.shortDay(date);

function linkButton(target: Target, label: string, icon: ReactNode, primary = false) {
  return (
    <AppLink
      link={target}
      className={`${BUTTON_BASE} ${primary ? BUTTON_VARIANTS.primary : BUTTON_VARIANTS.secondary} w-full`}
    >
      {icon}
      {label}
    </AppLink>
  );
}

function RowLink({
  target,
  label,
  detail,
  trailing,
}: {
  target: Target;
  label: string;
  detail?: string;
  trailing?: string;
}) {
  return (
    <li>
      <AppLink
        link={target}
        className="transition-ff flex min-h-touch items-center gap-3 py-2 pr-4 text-ink no-underline"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-body">{label}</span>
          {detail ? <span className="block text-footnote text-ink-secondary">{detail}</span> : null}
        </span>
        {trailing ? (
          <span className="flex-none text-subhead text-ink-secondary">{trailing}</span>
        ) : null}
        <ChevronRight aria-hidden="true" size={20} className="flex-none text-ink-secondary" />
      </AppLink>
    </li>
  );
}

// ---------------------------------------------------------------------------
// The list (§70.1).

/**
 * Programs: the one in progress first with where the member is, then every
 * program with who it is for and its length, then earlier ones.
 */
export function ProgramsScreen({
  current,
  earlier,
  offline,
  links,
}: {
  /** The program in progress, and its next session; `next` null once every session is marked. */
  current: { key: ProgramKey; next: { week: number; session: number } | null } | null;
  earlier: EarlierProgram[];
  offline: boolean;
  links: { program: (key: ProgramKey) => Target };
}) {
  return (
    <>
      <p className="px-1 text-subhead text-ink-secondary">{p.intro}</p>
      {current ? null : (
        <Card>
          <h2 className="text-body font-bold">{p.chooseTitle}</h2>
          <ul className="mt-1 flex flex-col gap-1 text-subhead">
            {p.choose.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </Card>
      )}
      {current ? (
        <>
          <SectionTitle>{p.inProgress}</SectionTitle>
          <Card flush>
            <Rows>
              <RowLink
                target={links.program(current.key)}
                label={programName(current.key)}
                detail={
                  current.next ? p.whereNext(current.next.week, current.next.session) : p.allDone
                }
              />
            </Rows>
          </Card>
        </>
      ) : null}
      <SectionTitle>{p.listAll}</SectionTitle>
      <Card flush>
        <Rows>
          {PROGRAM_KEYS.filter((key) => key !== current?.key).map((key) => (
            <RowLink
              key={key}
              target={links.program(key)}
              label={programName(key)}
              detail={`${p.programs[key].forWhom} ${p.lengthAtDays(programWeeks(key), 3)}.`}
            />
          ))}
        </Rows>
      </Card>
      {earlier.length > 0 ? (
        <>
          <SectionTitle>{p.earlier}</SectionTitle>
          <Card flush>
            <Rows>
              {earlier.map((program) => (
                <RowLink
                  key={`${program.key}-${program.from}`}
                  target={links.program(program.key)}
                  label={programName(program.key)}
                  detail={p.earlierLine(
                    day(program.from),
                    day(program.to),
                    program.done,
                    program.of,
                  )}
                />
              ))}
            </Rows>
          </Card>
        </>
      ) : null}
      {offline ? <p className="px-1 text-footnote text-ink-secondary">{p.offlineList}</p> : null}
    </>
  );
}

// ---------------------------------------------------------------------------
// Choosing two or three weekdays.

type DaysAWeek = (typeof DAYS_A_WEEK)[number];

function WeekdayPicker({
  want,
  value,
  onChange,
}: {
  want: number;
  value: Weekday[];
  onChange: (days: Weekday[]) => void;
}) {
  return (
    <fieldset>
      <legend className="text-subhead font-semibold">{p.weekdaysLabel(want)}</legend>
      <ul className="mt-2 grid grid-cols-4 gap-2">
        {WEEKDAYS.map((weekday) => {
          const on = value.includes(weekday);
          return (
            <li key={weekday}>
              <label
                className={`transition-ff flex min-h-touch cursor-pointer items-center justify-center rounded-pill border text-subhead font-semibold has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-focus ${
                  on ? "border-accent bg-accent text-on-accent" : "border-rule-strong text-ink"
                }`}
              >
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={on}
                  aria-label={DAYS[weekday]}
                  onChange={() =>
                    onChange(on ? value.filter((d) => d !== weekday) : [...value, weekday])
                  }
                />
                <span aria-hidden="true">{p.weekdayShort[weekday]}</span>
              </label>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-footnote text-ink-secondary">{p.weekdaysHint}</p>
    </fieldset>
  );
}

/** Two or three days a week, and what that makes of the program's length (§70.6). */
function DaysAWeekPicker({
  value,
  onChange,
  line,
}: {
  value: DaysAWeek;
  onChange: (n: DaysAWeek) => void;
  line: string;
}) {
  return (
    <div>
      <p className="text-subhead font-semibold" aria-hidden="true">
        {p.daysLabel}
      </p>
      <div className="mt-2">
        <Segmented
          label={p.daysLabel}
          value={String(value)}
          options={[...DAYS_A_WEEK]
            .reverse()
            .map((n) => ({ value: String(n), label: p.daysOption(n) }))}
          onChange={(v) => onChange(Number(v) as DaysAWeek)}
        />
      </div>
      <p className="mt-2 text-footnote text-ink-secondary" aria-live="polite">
        {line}
      </p>
    </div>
  );
}

/** What the member chose when starting, for the mock to open the sheet part way. */
export type StartDraft = { week: number; daysAWeek: DaysAWeek; weekdays: Weekday[] };

/**
 * "Start this program" (§70.1, §70.6): the week to begin at, each with what
 * it asks; two or three days a week; the day to begin and the weekdays.
 */
function StartSheet({
  programKey,
  today,
  distanceUnit,
  draft,
  status,
  onStart,
  onClose,
}: {
  programKey: ProgramKey;
  today: LocalDate;
  distanceUnit: "mi" | "km";
  draft: StartDraft;
  status: ProgramStatus;
  onStart: (startsOn: LocalDate, weekdays: Weekday[], firstWeek: number) => void;
  onClose: () => void;
}) {
  const program = programOf(programKey);
  const [startsOn, setStartsOn] = useState(today);
  const [week, setWeek] = useState(draft.week);
  const [daysAWeek, setDaysAWeek] = useState<DaysAWeek>(draft.daysAWeek);
  const [days, setDays] = useState<Weekday[]>(draft.weekdays);
  const [tried, setTried] = useState(false);
  const ok = days.length === daysAWeek;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (ok) onStart(startsOn, sortWeekdays(days), week);
  };
  return (
    <Sheet open onClose={onClose} title={p.startTitle}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4 px-4">
        {status === "failed" ? <Notice problem>{p.failed}</Notice> : null}
        <div>
          <p className="text-subhead font-semibold" aria-hidden="true">
            {p.beginAt}
          </p>
          <p className="mt-1 text-footnote text-ink-secondary">{p.beginAtHint}</p>
          <ChoiceList
            label={p.beginAt}
            value={String(week)}
            options={weeksToBeginAt(program).map((w) => ({
              value: String(w),
              label: w === 1 ? p.weekOptionFirst : p.weekOption(w),
              detail: weekAsks(program.weeks[w - 1] ?? [], distanceUnit),
            }))}
            onChange={(v) => setWeek(Number(v))}
          />
        </div>
        <DaysAWeekPicker
          value={daysAWeek}
          onChange={setDaysAWeek}
          line={p.daysLine(daysAWeek, weeksAtDays(programKey, week, daysAWeek))}
        />
        <TextField
          label={p.startOn}
          type="date"
          value={startsOn}
          min={today}
          onChange={(value) => setStartsOn(value as LocalDate)}
        />
        <WeekdayPicker want={daysAWeek} value={days} onChange={setDays} />
        <div aria-live="polite">
          {tried && !ok ? (
            <FieldProblem>{p.weekdaysCount(days.length, daysAWeek)}</FieldProblem>
          ) : (
            <p className="text-footnote text-ink-secondary">
              {p.weekdaysCount(days.length, daysAWeek)}
            </p>
          )}
        </div>
        <Button type="submit" full busy={status === "saving" ? p.saving : false}>
          {p.startConfirm}
        </Button>
        <Button variant="secondary" full onClick={onClose}>
          {p.cancel}
        </Button>
      </form>
    </Sheet>
  );
}

/** Changing the days of a program in progress: two or three, and which (§70.6). */
function WeekdaysSheet({
  programKey,
  fromWeek,
  initial,
  status,
  onSave,
  onClose,
}: {
  programKey: ProgramKey;
  /** The week the member is in, for the length line. */
  fromWeek: number;
  initial: Weekday[];
  status: ProgramStatus;
  onSave: (weekdays: Weekday[]) => void;
  onClose: () => void;
}) {
  const [days, setDays] = useState<Weekday[]>(initial);
  const [daysAWeek, setDaysAWeek] = useState<DaysAWeek>(initial.length === 2 ? 2 : 3);
  const ok = days.length === daysAWeek;
  return (
    <Sheet open onClose={onClose} title={p.changeWeekdays}>
      <div className="flex flex-col gap-4 px-4">
        <DaysAWeekPicker
          value={daysAWeek}
          onChange={setDaysAWeek}
          line={p.daysLine(daysAWeek, weeksAtDays(programKey, fromWeek, daysAWeek))}
        />
        <WeekdayPicker want={daysAWeek} value={days} onChange={setDays} />
        <p className="text-footnote text-ink-secondary" aria-live="polite">
          {p.weekdaysCount(days.length, daysAWeek)} {p.weekdaysChangeHint}
        </p>
        <Button
          full
          disabled={!ok}
          busy={status === "saving" ? p.saving : false}
          onClick={() => onSave(sortWeekdays(days))}
        >
          {p.saveWeekdays}
        </Button>
        <Button variant="secondary" full onClick={onClose}>
          {p.cancel}
        </Button>
      </div>
    </Sheet>
  );
}

function AskSheet({
  title,
  body,
  confirm,
  cancel,
  danger = false,
  onConfirm,
  onClose,
}: {
  title: string;
  body: string;
  confirm: string;
  cancel: string;
  danger?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet open onClose={onClose} title={title}>
      <div className="flex flex-col gap-3 px-4">
        <p className="text-body">{body}</p>
        <Button variant={danger ? "danger" : "primary"} full onClick={onConfirm}>
          {confirm}
        </Button>
        <Button variant="secondary" full onClick={onClose}>
          {cancel}
        </Button>
      </div>
    </Sheet>
  );
}

/**
 * "Move to another week" (§70.6): every week with what it asks, the one the
 * member is in marked, and what moving there does before it is done.
 */
function MoveWeekSheet({
  programKey,
  current,
  initial,
  distanceUnit,
  status,
  onMove,
  onClose,
}: {
  programKey: ProgramKey;
  current: number;
  initial: number;
  distanceUnit: "mi" | "km";
  status: ProgramStatus;
  onMove: (week: number) => void;
  onClose: () => void;
}) {
  const program = programOf(programKey);
  const last = program.weeks.length;
  const [week, setWeek] = useState(initial);
  const consequence =
    week < current
      ? p.moveBack(week, current)
      : week > current
        ? p.moveForward(current, week - 1)
        : null;
  return (
    <Sheet open onClose={onClose} title={p.moveTitle}>
      <div className="flex flex-col gap-4 px-4">
        {status === "failed" ? <Notice problem>{p.failed}</Notice> : null}
        <p className="text-footnote text-ink-secondary">{p.moveHint}</p>
        <ChoiceList
          label={p.moveTitle}
          value={String(week)}
          options={Array.from({ length: last }, (_, i) => i + 1).map((w) => ({
            value: String(w),
            label: p.weekOption(w),
            detail:
              w === current
                ? `${p.weekHere} · ${weekAsks(program.weeks[w - 1] ?? [], distanceUnit)}`
                : weekAsks(program.weeks[w - 1] ?? [], distanceUnit),
          }))}
          onChange={(v) => setWeek(Number(v))}
        />
        <p className="text-body" aria-live="polite">
          {consequence}
        </p>
        <Button
          full
          disabled={week === current}
          busy={status === "saving" ? p.saving : false}
          onClick={() => onMove(week)}
        >
          {p.moveConfirm(week)}
        </Button>
        <Button variant="secondary" full onClick={onClose}>
          {p.cancel}
        </Button>
      </div>
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
// A program (§70.1, §70.3, §70.4).

function markWords(mark: SessionMarkView | undefined): string | undefined {
  if (!mark) return undefined;
  return mark.kind === "skipped"
    ? p.marks.skipped
    : mark.kind === "passed"
      ? p.marks.passed
      : p.marks.done;
}

export type ProgramSheet = "start" | "switch" | "stop" | "weekdays" | "move" | null;

const FIRST_DRAFT: StartDraft = {
  week: 1,
  daysAWeek: 3,
  weekdays: ["monday", "wednesday", "friday"],
};

/**
 * A program opened: what it is and who it is for, where to begin, every week
 * and session written out, and the paragraph every program carries. With the
 * member on it: where they are, their days, the next session, Repeat this
 * week and Stop; once every session is marked, one plain line and what could
 * follow.
 */
export function ProgramScreen({
  programKey,
  enrolment,
  other,
  today,
  distanceUnit,
  sheet,
  startDraft = FIRST_DRAFT,
  moveTo,
  status,
  offline,
  links,
  onAskStart,
  onStart,
  onAskStop,
  onStop,
  onAskWeekdays,
  onSaveWeekdays,
  onRepeatWeek,
  onAskMove,
  onMove,
  onClose,
}: {
  programKey: ProgramKey;
  /** The member's progress on this program; null when they are not on it. */
  enrolment: EnrolmentView | null;
  /** Another program in progress, which starting this one would stop. */
  other: { key: ProgramKey; week: number } | null;
  today: LocalDate;
  distanceUnit: "mi" | "km";
  sheet: ProgramSheet;
  /** What the start sheet opens with: week 1, three days, Monday, Wednesday and Friday unless given. */
  startDraft?: StartDraft;
  /** The week the move sheet opens on; the member's own week unless given. */
  moveTo?: number;
  status: ProgramStatus;
  offline: boolean;
  links: { session: (key: SessionKey) => Target; program: (key: ProgramKey) => Target };
  onAskStart: () => void;
  onStart: (startsOn: LocalDate, weekdays: Weekday[], firstWeek: number) => void;
  onAskStop: () => void;
  onStop: () => void;
  onAskWeekdays: () => void;
  onSaveWeekdays: (weekdays: Weekday[]) => void;
  onRepeatWeek: () => void;
  onAskMove: () => void;
  onMove: (week: number) => void;
  onClose: () => void;
}) {
  const program = programOf(programKey);
  const words = p.programs[programKey];
  const marks = enrolment?.marks ?? {};
  const markList = Object.values(marks);
  const done = markList.filter((m) => m && (m.kind === "tick" || m.kind === "activity")).length;
  const passed = markList.filter((m) => m?.kind === "passed").length;
  const total = program.weeks.reduce((sum, week) => sum + week.length, 0) - passed;
  const nextPlace = enrolment?.next ? sessionPlace(program, enrolment.next.key) : null;
  const finished = enrolment !== null && enrolment.next === null;
  const currentWeek = nextPlace?.week ?? program.weeks.length;
  // A week just finished (§70.6): the next session opens a week, and the week
  // before it was the member's own, not passed over.
  const justDone =
    enrolment !== null &&
    nextPlace !== null &&
    nextPlace.session === 1 &&
    nextPlace.week - 1 >= enrolment.firstWeek &&
    (program.weeks[nextPlace.week - 2] ?? []).some((_, s) => {
      const mark = marks[sessionKey(nextPlace.week - 1, s + 1)];
      return mark !== undefined && mark.kind !== "passed";
    })
      ? nextPlace.week - 1
      : null;
  const nextWhen =
    enrolment?.next === undefined || enrolment.next === null
      ? null
      : enrolment.next.day === today
        ? p.nextToday
        : enrolment.next.day < today
          ? p.nextWaiting
          : p.nextOn(day(enrolment.next.day));
  return (
    <>
      {status === "conflict" ? <Notice problem>{p.conflict}</Notice> : null}
      {status === "failed" && sheet === null ? <Notice problem>{p.failed}</Notice> : null}
      <Card>
        <p className="text-body font-semibold">{words.forWhom}</p>
        <p className="mt-1 text-body">{words.begin}</p>
        <p className="mt-1 text-subhead text-ink-secondary">{words.length}</p>
        <p className="mt-3 text-body">{words.shape}</p>
        {words.notes.map((note) => (
          <p key={note} className="mt-2 text-body">
            {note}
          </p>
        ))}
      </Card>

      {enrolment ? (
        <Card>
          <h2 className="text-title3 font-bold">{p.inProgress}</h2>
          <p className="mt-1 text-body">{p.progress(done, total)}</p>
          <p className="mt-1 text-subhead text-ink-secondary">
            {p.weekdaysNow(p.dayList(enrolment.weekdays.map((d) => DAYS[d])))}
          </p>
          {enrolment.firstWeek > 1 ? (
            <p className="mt-1 text-subhead text-ink-secondary">{p.beganAt(enrolment.firstWeek)}</p>
          ) : null}
          {justDone !== null ? (
            <div className="mt-3 rounded-sm bg-surface-sunk p-3">
              <p className="text-body">
                {p.weekDone(justDone, weekAsks(program.weeks[justDone] ?? [], distanceUnit))}
              </p>
              <p className="mt-1 text-subhead text-ink-secondary">{p.weekDoneHint(justDone)}</p>
              <div className="mt-2">
                <Button
                  variant="secondary"
                  full
                  onClick={onRepeatWeek}
                  disabled={offline}
                  icon={<RotateCcw aria-hidden="true" size={18} />}
                >
                  {p.repeatWeekN(justDone)}
                </Button>
              </div>
            </div>
          ) : null}
          {finished ? (
            <p className="mt-3 text-body font-semibold">{p.finished(words.name)}</p>
          ) : null}
          {enrolment.next && nextPlace ? (
            <div className="mt-3">
              {linkButton(
                links.session(enrolment.next.key),
                `${p.sessionTitle(nextPlace.week, nextPlace.session)} · ${sessionLength(nextPlace.steps, distanceUnit)}`,
                <Play aria-hidden="true" size={20} />,
                true,
              )}
              {nextWhen ? <p className="mt-2 text-subhead text-ink-secondary">{nextWhen}</p> : null}
            </div>
          ) : null}
          <div className="mt-2 flex flex-col gap-1">
            <Button variant="plain" onClick={onAskWeekdays} disabled={offline}>
              {p.changeWeekdays}
            </Button>
            {finished || justDone !== null ? null : (
              <>
                <Button
                  variant="plain"
                  onClick={onRepeatWeek}
                  disabled={offline}
                  icon={<RotateCcw aria-hidden="true" size={18} />}
                >
                  {p.repeatWeek}
                </Button>
                <p className="text-footnote text-ink-secondary">{p.repeatWeekHint}</p>
              </>
            )}
            {finished ? null : (
              <Button
                variant="plain"
                onClick={onAskMove}
                disabled={offline}
                icon={<ArrowUpDown aria-hidden="true" size={18} />}
              >
                {p.moveWeek}
              </Button>
            )}
          </div>
        </Card>
      ) : null}

      {finished && program.next.length > 0 ? (
        <>
          <SectionTitle>{p.followOn}</SectionTitle>
          <Card flush>
            <Rows>
              {program.next.map((key) => (
                <RowLink
                  key={key}
                  target={links.program(key)}
                  label={programName(key)}
                  detail={p.programs[key].forWhom}
                />
              ))}
            </Rows>
          </Card>
        </>
      ) : null}

      <Notice>{p.general}</Notice>

      <Card>
        <h2 className="text-body font-bold">{p.effortTitle}</h2>
        <ul className="mt-1 flex flex-col gap-1 text-subhead">
          <li>{p.effort.walk}</li>
          <li>{p.effort.run}</li>
          <li>{p.effort.steady}</li>
        </ul>
      </Card>

      {program.weeks.map((week, w) => {
        const weekNumber = w + 1;
        const collapse = enrolment === null && sameSessions(week);
        return (
          <Card key={weekNumber} flush label={p.weekTitle(weekNumber)}>
            <h2 className="px-4 pt-4 text-body font-bold">{p.weekTitle(weekNumber)}</h2>
            <Rows>
              {collapse ? (
                <RowLink
                  target={links.session(sessionKey(weekNumber, 1))}
                  label={p.everySession}
                  detail={sessionLine(week[0] ?? [], distanceUnit)}
                  trailing={sessionLength(week[0] ?? [], distanceUnit)}
                />
              ) : (
                week.map((session, s) => {
                  const key = sessionKey(weekNumber, s + 1);
                  const isNext = enrolment?.next?.key === key;
                  return (
                    <RowLink
                      key={key}
                      target={links.session(key)}
                      label={`${p.sessionShort(s + 1)}${isNext ? ` · ${p.marks.next}` : ""}`}
                      detail={sessionLine(session, distanceUnit)}
                      trailing={markWords(marks[key]) ?? sessionLength(session, distanceUnit)}
                    />
                  );
                })
              )}
            </Rows>
          </Card>
        );
      })}

      {offline ? <p className="px-1 text-footnote text-ink-secondary">{p.offline}</p> : null}
      {/*
       * Two buttons, never one changed into the other: React would otherwise
       * keep the element and its colours would fade from Start's to Stop's
       * when the member's program arrives.
       */}
      {enrolment ? (
        <Button
          key="stop"
          variant="secondary"
          full
          className="text-danger"
          disabled={offline}
          icon={<Square aria-hidden="true" size={18} />}
          onClick={onAskStop}
        >
          {p.stop}
        </Button>
      ) : (
        <Button
          key="start"
          full
          disabled={offline}
          icon={<Play aria-hidden="true" size={20} />}
          onClick={onAskStart}
        >
          {p.start}
        </Button>
      )}

      {sheet === "start" ? (
        <StartSheet
          programKey={programKey}
          today={today}
          distanceUnit={distanceUnit}
          draft={startDraft}
          status={status}
          onStart={onStart}
          onClose={onClose}
        />
      ) : null}
      {sheet === "switch" && other ? (
        <AskSheet
          title={p.switchTitle}
          body={p.switchBody(programName(other.key), other.week)}
          confirm={p.switchConfirm}
          cancel={p.switchKeep(programName(other.key))}
          onConfirm={onAskStart}
          onClose={onClose}
        />
      ) : null}
      {sheet === "stop" ? (
        <AskSheet
          title={p.stopTitle}
          body={p.stopBody}
          confirm={p.stopConfirm}
          cancel={p.keep}
          danger
          onConfirm={onStop}
          onClose={onClose}
        />
      ) : null}
      {sheet === "weekdays" && enrolment ? (
        <WeekdaysSheet
          programKey={programKey}
          fromWeek={currentWeek}
          initial={enrolment.weekdays}
          status={status}
          onSave={onSaveWeekdays}
          onClose={onClose}
        />
      ) : null}
      {sheet === "move" && enrolment ? (
        <MoveWeekSheet
          programKey={programKey}
          current={currentWeek}
          initial={moveTo ?? currentWeek}
          distanceUnit={distanceUnit}
          status={status}
          onMove={onMove}
          onClose={onClose}
        />
      ) : null}
    </>
  );
}

// ---------------------------------------------------------------------------
// A session (§70.2).

/** A forecast hour, its words already in the member's units (§75.2). */
export type ForecastHour = { time: string; line: string };

/** Where a session stands against the member's progress. */
export type SessionPlace =
  /** The next session, on or after the day it falls on. */
  | "due"
  /** The next session, waiting from an earlier day: said with no word about the days. */
  | "waiting"
  /** The next session, ahead of its day: it can be done early. */
  | "early"
  /** A later session, or the member is not on this program: read only. */
  | "later"
  /** Done or skipped. */
  | "marked";

export type SessionSheet = "done" | "activity" | null;

/** An activity that can do the session. */
export type SessionActivity = { id: string; name: string; line: string };

/**
 * A session: its steps in order, repeats written once with their count, and
 * its whole length; the timer, or the stopwatch for a step by distance; and
 * Mark as done, Use an activity, and Skip. A done session shows its day and
 * activity, with Not done. The app never checks what was done against the
 * steps.
 */
export function SessionScreen({
  programKey,
  sessionKey: key,
  place,
  mark,
  today,
  distanceUnit,
  sheet,
  activities,
  forecast,
  status,
  offline,
  links,
  onAskDone,
  onDone,
  onAskActivity,
  onUseActivity,
  onSkip,
  onNotDone,
  onClose,
}: {
  programKey: ProgramKey;
  sessionKey: SessionKey;
  place: SessionPlace;
  mark: SessionMarkView | null;
  today: LocalDate;
  distanceUnit: "mi" | "km";
  sheet: SessionSheet;
  activities: SessionActivity[];
  /** The next six hours, with weather on and an activity with a track; "failed" when the service did not answer. */
  forecast?: ForecastHour[] | "failed";
  status: ProgramStatus;
  offline: boolean;
  links: { timer: Target; program: Target };
  onAskDone: () => void;
  onDone: (day: LocalDate) => void;
  onAskActivity: () => void;
  onUseActivity: (id: string) => void;
  onSkip: () => void;
  onNotDone: () => void;
  onClose: () => void;
}) {
  const program = programOf(programKey);
  const found = sessionPlace(program, key);
  const [doneOn, setDoneOn] = useState(today);
  if (!found) return null;
  const byTime = found.steps.every((item) =>
    "times" in item ? item.steps.every((s) => s.seconds !== undefined) : item.seconds !== undefined,
  );
  const canMark = place === "due" || place === "waiting" || place === "early";
  return (
    <>
      {status === "failed" && sheet === null ? <Notice problem>{p.failed}</Notice> : null}
      {status === "conflict" ? <Notice problem>{p.conflict}</Notice> : null}
      <Card>
        <p className="text-subhead text-ink-secondary">
          {p.sessionOf(programName(programKey), found.week, found.session)}
        </p>
        <ol className="mt-3 flex flex-col gap-2">
          {found.steps.map((item, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a step is its place in the session
            <li key={i} className="flex items-start gap-3 text-body">
              <span className="w-6 flex-none text-right text-ink-secondary tabular-nums">
                {i + 1}
              </span>
              <span>{itemLine(item, distanceUnit)}</span>
            </li>
          ))}
        </ol>
        <p className="mt-3 border-t border-rule pt-3 text-body font-semibold">
          {byTime
            ? p.whole(sessionLength(found.steps, distanceUnit))
            : p.wholeDistance(sessionLength(found.steps, distanceUnit))}
        </p>
      </Card>

      {forecast ? <ForecastCard forecast={forecast} /> : null}

      {mark?.kind === "passed" ? (
        <Card>
          <p className="flex items-center gap-2 text-body font-semibold">
            <SkipForward aria-hidden="true" size={20} className="text-ink-secondary" />
            {p.marks.passed}
          </p>
          <p className="mt-1 text-subhead text-ink-secondary">{p.passedHint}</p>
        </Card>
      ) : mark ? (
        <Card>
          <p className="flex items-center gap-2 text-body font-semibold">
            {mark.kind === "skipped" ? (
              <SkipForward aria-hidden="true" size={20} className="text-ink-secondary" />
            ) : (
              <Check aria-hidden="true" size={20} className="text-accent" />
            )}
            {mark.kind === "skipped" ? p.skippedOn(day(mark.day)) : p.doneOn(day(mark.day))}
          </p>
          {mark.kind === "activity" ? (
            <AppLink
              link={mark.link}
              className="mt-1 inline-flex min-h-touch items-center font-semibold no-underline"
            >
              {p.doneBy(mark.name)}
            </AppLink>
          ) : null}
          <div className="mt-2">
            <Button variant="secondary" full disabled={offline} onClick={onNotDone}>
              {p.notDone}
            </Button>
            <p className="mt-1 text-footnote text-ink-secondary">{p.notDoneHint}</p>
          </div>
        </Card>
      ) : null}

      {canMark ? (
        <>
          {place === "waiting" ? <Notice>{p.waitingHint}</Notice> : null}
          {place === "early" ? (
            <p className="px-1 text-subhead text-ink-secondary">{p.earlyHint}</p>
          ) : null}
          {linkButton(
            links.timer,
            byTime ? p.startTimer : p.stopwatch,
            <Timer aria-hidden="true" size={20} />,
            true,
          )}
          <p className="px-1 text-footnote text-ink-secondary">
            {byTime ? p.timerHint : p.stopwatchHint}
          </p>
          <Button
            variant="secondary"
            full
            disabled={offline}
            icon={<Check aria-hidden="true" size={20} />}
            onClick={onAskDone}
          >
            {p.markDone}
          </Button>
          <Button
            variant="secondary"
            full
            disabled={offline}
            icon={<CircleDashed aria-hidden="true" size={20} />}
            onClick={onAskActivity}
          >
            {p.useActivity}
          </Button>
          <Button
            variant="plain"
            full
            disabled={offline}
            icon={<SkipForward aria-hidden="true" size={20} />}
            onClick={onSkip}
          >
            {p.skip}
          </Button>
          <p className="px-1 text-footnote text-ink-secondary">{p.skipHint}</p>
        </>
      ) : null}

      {offline ? <p className="px-1 text-footnote text-ink-secondary">{p.offline}</p> : null}
      <AppLink
        link={links.program}
        className="inline-flex min-h-touch items-center px-1 font-semibold no-underline"
      >
        {programName(programKey)}
      </AppLink>

      {sheet === "done" ? (
        <Sheet open onClose={onClose} title={p.markDoneTitle}>
          <div className="flex flex-col gap-4 px-4">
            {status === "failed" ? <Notice problem>{p.failed}</Notice> : null}
            <TextField
              label={p.markDoneOn}
              type="date"
              value={doneOn}
              max={today}
              onChange={(value) => setDoneOn(value as LocalDate)}
            />
            <Button
              full
              busy={status === "saving" ? p.saving : false}
              onClick={() => onDone(doneOn)}
            >
              {p.markDone}
            </Button>
            <Button variant="secondary" full onClick={onClose}>
              {p.cancel}
            </Button>
          </div>
        </Sheet>
      ) : null}
      {sheet === "activity" ? (
        <Sheet open onClose={onClose} title={p.useActivityTitle}>
          <div className="flex flex-col gap-3 px-4">
            <p className="text-subhead text-ink-secondary">{p.useActivityHint}</p>
            {activities.length === 0 ? (
              <p className="text-body">{p.noActivities}</p>
            ) : (
              <ul className="[&>li+li]:border-t [&>li+li]:border-rule">
                {activities.map((activity) => (
                  <li key={activity.id}>
                    <button
                      type="button"
                      onClick={() => onUseActivity(activity.id)}
                      className="transition-ff flex min-h-touch w-full items-center gap-3 py-2 text-left"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-body">{activity.name}</span>
                        <span className="block text-footnote text-ink-secondary">
                          {activity.line}
                        </span>
                      </span>
                      <ChevronRight
                        aria-hidden="true"
                        size={20}
                        className="flex-none text-ink-secondary"
                      />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <Button variant="secondary" full onClick={onClose}>
              {p.cancel}
            </Button>
          </div>
        </Sheet>
      ) : null}
    </>
  );
}

/** The next six hours, on a session's screen alone (§75.2). */
export function ForecastCard({ forecast }: { forecast: ForecastHour[] | "failed" }) {
  const w = strings.weather;
  return (
    <Card>
      <h2 className="text-body font-bold">{p.forecastTitle}</h2>
      {forecast === "failed" ? (
        <p className="mt-1 text-subhead text-ink-secondary">{p.forecastFailed}</p>
      ) : (
        <>
          <ul className="mt-2 flex flex-col gap-1">
            {forecast.map((hour) => (
              <li key={hour.time} className="flex gap-3 text-subhead">
                <span className="w-12 flex-none font-semibold tabular-nums">
                  {w.hour(hour.time)}
                </span>
                <span>{hour.line}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-footnote text-ink-secondary">{p.forecastWhere}</p>
        </>
      )}
      <p className="mt-1 text-footnote text-ink-secondary">{w.credit}</p>
    </Card>
  );
}

/**
 * The end of a session's timer (§70.2): Done marks the session done; "Add it
 * as an activity" opens a typed run or walk filled in. With no connection the
 * result stays on this screen until there is one.
 */
export function SessionEndScreen({
  programKey,
  sessionKey: key,
  seconds,
  status,
  offline,
  links,
  onDone,
}: {
  programKey: ProgramKey;
  sessionKey: SessionKey;
  /** The time on the timer. */
  seconds: number;
  status: ProgramStatus;
  offline: boolean;
  links: { activity: Target };
  onDone: () => void;
}) {
  const found = sessionPlace(programOf(programKey), key);
  const minutes = p.minutes(String(Math.round(seconds / 60)));
  return (
    <>
      <Card>
        <h2 className="text-title3 font-bold">{p.endTitle}</h2>
        {found ? (
          <p className="mt-1 text-subhead text-ink-secondary">
            {p.sessionOf(programName(programKey), found.week, found.session)}
          </p>
        ) : null}
        <p className="mt-2 text-body">{p.endLine(minutes)}</p>
      </Card>
      {status === "failed" ? <Notice problem>{p.failed}</Notice> : null}
      {offline ? <Notice>{p.endOffline}</Notice> : null}
      <Button
        full
        disabled={offline}
        busy={status === "saving" ? p.saving : false}
        icon={<Check aria-hidden="true" size={20} />}
        onClick={onDone}
      >
        {p.endDone}
      </Button>
      <p className="px-1 text-footnote text-ink-secondary">{p.endDoneHint}</p>
      {offline ? (
        <Button variant="secondary" full disabled>
          {p.endActivity}
        </Button>
      ) : (
        linkButton(links.activity, p.endActivity, null)
      )}
      <p className="px-1 text-footnote text-ink-secondary">{p.endActivityHint}</p>
      <p className="px-1 text-footnote text-ink-secondary">{p.endWatchHint}</p>
    </>
  );
}
