import type { LocalDate, LocalTime } from "@fitnessflare/schema";
import { ChevronRight, History, Pause, Play, Square, Timer, Trash2 } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { strings } from "../../strings";
import { AppLink, type Target } from "../../ui/AppLink";
import { Button } from "../../ui/Button";
import { Card, Rows, SectionTitle } from "../../ui/Card";
import { FIELD, FieldProblem, TextField } from "../../ui/Field";
import { Notice } from "../../ui/Notice";
import { ScreenProblem } from "../../ui/ScreenProblem";
import { Segmented } from "../../ui/Segmented";
import { Sheet } from "../../ui/Sheet";
import { Switch } from "../../ui/Switch";
import { duration } from "./format";
import { EmptyList, groupBy, ListLoading, OPEN_ROW, RowNote } from "./ListParts";
import { MINDFUL_KINDS, type MindfulKind, type MindfulSession, TIMER_LENGTHS } from "./types";
import { FutureDay, SheetProblems, type SheetStatus } from "./WeightSheet";

const t = strings.checkIn.mindful;
const tm = strings.checkIn.timer;
const c = strings.checkIn;

/** A session's length is 1 to 1,440 minutes (§18.7). */
const MINUTES = [1, 24 * 60] as const;

function minutesOf(typed: string): number | null {
  const n = Number(typed);
  return typed.trim() !== "" && Number.isInteger(n) && n >= MINUTES[0] && n <= MINUTES[1]
    ? n
    : null;
}

const kindOptions = MINDFUL_KINDS.map((kind) => ({ value: kind, label: t.kinds[kind] }));

/** What a session saves. */
export type SessionDraft = Omit<MindfulSession, "id" | "version" | "date">;

/**
 * A session's fields (§26.1): minutes, kind, the time it started and a
 * note. Shared by the typed sheet and the timer's last step.
 */
function SessionForm({
  date,
  today,
  now,
  session,
  draft,
  tried: triedAtFirst = false,
  status,
  offline,
  waiting = false,
  onSave,
  onDelete,
}: {
  date: LocalDate;
  today: LocalDate;
  now: LocalTime;
  session?: MindfulSession;
  draft?: Partial<SessionDraft>;
  tried?: boolean;
  status: SheetStatus;
  offline: boolean;
  /** A timed session kept on this screen until it can be saved. */
  waiting?: boolean;
  onSave: (session: SessionDraft) => void;
  onDelete?: () => void;
}) {
  const start = draft ?? session;
  const [minutes, setMinutes] = useState(start?.minutes ? String(start.minutes) : "");
  const [kind, setKind] = useState<MindfulKind>(start?.kind ?? "meditation");
  const [time, setTime] = useState(start?.time ?? (date === today ? now : ""));
  const [note, setNote] = useState(start?.note ?? "");
  const [tried, setTried] = useState(triedAtFirst);
  const timeId = useId();
  const length = minutesOf(minutes);
  const timeBad = time === "" || (date === today && time > now);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (length === null || timeBad) return;
    onSave({ minutes: length, kind, time, note: note.trim() === "" ? null : note.trim() });
  };
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <TextField
        label={t.minutes}
        inputMode="numeric"
        value={minutes}
        onChange={setMinutes}
        problem={tried && length === null ? t.minutesRange : undefined}
      />
      <div>
        <p className="mb-1 text-subhead font-semibold">{t.kind}</p>
        <Segmented label={t.kind} value={kind} options={kindOptions} onChange={setKind} />
      </div>
      <div>
        <label htmlFor={timeId} className="mb-1 block text-subhead font-semibold">
          {t.startedAt}
        </label>
        <input
          id={timeId}
          type="time"
          value={time}
          onChange={(event) => setTime(event.target.value)}
          aria-invalid={tried && timeBad ? true : undefined}
          className={FIELD}
        />
        {tried && timeBad ? (
          <FieldProblem>{time === "" ? t.timeNeeded : t.notLater}</FieldProblem>
        ) : date !== today && time === "" ? (
          <p className="mt-1 text-footnote text-ink-secondary">{t.timeNeeded}</p>
        ) : null}
      </div>
      <TextField label={t.note} value={note} onChange={setNote} maxLength={2000} />
      {waiting && offline ? (
        <Notice>{tm.waiting}</Notice>
      ) : waiting && status === "failed" ? (
        <Notice problem>{tm.saveFailed}</Notice>
      ) : (
        <SheetProblems status={status} offline={offline} />
      )}
      <Button
        type="submit"
        full
        busy={status === "saving" ? c.sheet.saving : false}
        disabled={offline}
      >
        {t.save}
      </Button>
      {session && onDelete ? (
        <Button
          variant="plain"
          className="self-start text-danger"
          icon={<Trash2 aria-hidden="true" size={20} />}
          disabled={offline}
          onClick={onDelete}
        >
          {t.delete}
        </Button>
      ) : null}
    </form>
  );
}

function SessionRow({ session, onOpen }: { session: MindfulSession; onOpen: () => void }) {
  return (
    <li>
      <button type="button" onClick={onOpen} className={OPEN_ROW}>
        <span className="sr-only">{t.open(session.time)}</span>
        <span className="w-14 flex-none self-start pt-px text-subhead text-ink-secondary tabular-nums">
          {session.time}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-body">
            {t.sessionLine(duration(session.minutes), t.kinds[session.kind])}
          </span>
          {session.note ? <RowNote>{session.note}</RowNote> : null}
        </span>
        <ChevronRight aria-hidden="true" size={20} className="flex-none text-ink-secondary" />
      </button>
    </li>
  );
}

/**
 * Mindfulness for a day (feature spec §26.1): a session typed in, the day's
 * sessions under it, and the way to the timer. Opened on a session, it
 * changes or deletes that one.
 */
export function MindfulSheet({
  date,
  today,
  now,
  sessions,
  session,
  draft,
  tried,
  status,
  offline,
  links,
  onSave,
  onOpen,
  onDelete,
  onClose,
}: {
  date: LocalDate;
  today: LocalDate;
  now: LocalTime;
  sessions: MindfulSession[];
  session?: MindfulSession;
  draft?: Partial<SessionDraft>;
  tried?: boolean;
  status: SheetStatus;
  offline: boolean;
  links: { timer: Target; history: Target };
  onSave: (session: SessionDraft) => void;
  onOpen: (session: MindfulSession) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  if (date > today) return <FutureDay title={t.title} onClose={onClose} />;
  const total = sessions.reduce((sum, s) => sum + s.minutes, 0);
  const others = sessions
    .filter((other) => other.id !== session?.id)
    .sort((a, b) => a.time.localeCompare(b.time));
  return (
    <Sheet open onClose={onClose} title={session ? t.sessionTitle : t.title}>
      <div className="flex flex-col gap-4 px-4">
        <p className="text-subhead text-ink-secondary">
          {c.sheet.forDay(strings.today.longDay(date))}
        </p>
        {session || date !== today ? null : (
          <AppLink
            link={links.timer}
            className="transition-ff inline-flex min-h-touch items-center gap-2 font-semibold no-underline"
          >
            <Timer aria-hidden="true" size={20} />
            <span>{t.useTimer}</span>
          </AppLink>
        )}
        <SessionForm
          date={date}
          today={today}
          now={now}
          session={session}
          draft={draft}
          tried={tried}
          status={status}
          offline={offline}
          onSave={onSave}
          onDelete={onDelete}
        />
        <section aria-labelledby="mindful-day" className="mt-2">
          <h3 id="mindful-day" className="text-body font-semibold">
            {t.dayTotal(duration(total))}
          </h3>
          {others.length > 0 ? (
            <ul className="divide-y divide-rule">
              {others.map((other) => (
                <SessionRow key={other.id} session={other} onOpen={() => onOpen(other)} />
              ))}
            </ul>
          ) : null}
          <AppLink
            link={links.history}
            className="transition-ff inline-flex min-h-touch items-center gap-2 text-subhead font-semibold no-underline"
          >
            <History aria-hidden="true" size={18} />
            <span>{t.history}</span>
          </AppLink>
        </section>
      </div>
    </Sheet>
  );
}

/**
 * Where the timer stands (§26.2). The time gone is worked out from the
 * clock by the page, never counted in ticks, so it is right after the phone
 * has slept. A running timer is kept on the phone only.
 */
export type TimerState =
  | { step: "before" }
  | {
      step: "running";
      length: number | null;
      kind: MindfulKind;
      goneSeconds: number;
      paused: boolean;
      /** The app was opened again and found it. */
      foundAgain?: boolean;
    }
  | { step: "done"; session: SessionDraft; date: LocalDate }
  | { step: "short" };

/** Seconds as a clock: "12:05", or "1:02:05" past an hour. */
function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  return hours > 0 ? tm.clockHours(hours, minutes, s % 60) : tm.clock(minutes, s % 60);
}

/**
 * The timer (feature spec §26.2): a plain timer, no paced breathing. Before:
 * a length and the kind. Running: the time gone, the time left when there
 * is a set length, Pause and End, and nothing else. Done: the session filled
 * in, to add a note to and save. Nothing is saved before that.
 */
export function TimerScreen({
  state,
  today,
  now,
  tone,
  cannot,
  status,
  offline,
  onTone,
  onStart,
  onPause,
  onResume,
  onEnd,
  onSave,
  onSaveOne,
  onDiscard,
}: {
  state: TimerState;
  today: LocalDate;
  now: LocalTime;
  tone: boolean;
  /** What this phone cannot do, said before the timer starts. */
  cannot: ("tone" | "awake")[];
  status: SheetStatus;
  offline: boolean;
  onTone: (on: boolean) => void;
  onStart: (timer: { length: number | null; kind: MindfulKind }) => void;
  onPause: () => void;
  onResume: () => void;
  onEnd: () => void;
  onSave: (session: SessionDraft) => void;
  onSaveOne: () => void;
  onDiscard: () => void;
}) {
  if (state.step === "before") {
    return <TimerBefore tone={tone} cannot={cannot} onTone={onTone} onStart={onStart} />;
  }
  if (state.step === "running") {
    const left = state.length === null ? null : state.length * 60 - state.goneSeconds;
    return (
      <>
        {state.foundAgain ? <Notice>{tm.foundAgain}</Notice> : null}
        <Card>
          <div className="flex flex-col items-center gap-2 py-6 text-center">
            <p className="text-subhead text-ink-secondary">{tm.gone}</p>
            <p className="text-large font-bold tabular-nums" aria-live="off">
              {clock(state.goneSeconds)}
            </p>
            {left === null ? null : (
              <p className="text-body tabular-nums">
                <span className="text-ink-secondary">{`${tm.left} `}</span>
                {clock(left)}
              </p>
            )}
            <p className="text-subhead text-ink-secondary">{t.kinds[state.kind]}</p>
            {state.paused ? <p className="text-body font-semibold">{tm.paused}</p> : null}
          </div>
        </Card>
        <div className="grid grid-cols-2 gap-3">
          {state.paused ? (
            <Button
              variant="secondary"
              icon={<Play aria-hidden="true" size={20} />}
              onClick={onResume}
            >
              {tm.resume}
            </Button>
          ) : (
            <Button
              variant="secondary"
              icon={<Pause aria-hidden="true" size={20} />}
              onClick={onPause}
            >
              {tm.pause}
            </Button>
          )}
          <Button icon={<Square aria-hidden="true" size={18} />} onClick={onEnd}>
            {tm.end}
          </Button>
        </div>
      </>
    );
  }
  if (state.step === "short") {
    return (
      <Card>
        <h2 className="text-title3 font-bold">{tm.short}</h2>
        <p className="mt-1 text-body">{tm.shortLine}</p>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <Button variant="secondary" onClick={onDiscard}>
            {tm.discard}
          </Button>
          <Button onClick={onSaveOne} disabled={offline}>
            {tm.saveOne}
          </Button>
        </div>
      </Card>
    );
  }
  return (
    <>
      <Card>
        <h2 className="text-title3 font-bold">{tm.done}</h2>
        <p className="mt-1 text-body">{tm.doneLine(duration(state.session.minutes))}</p>
      </Card>
      <Card>
        <SessionForm
          date={state.date}
          today={today}
          now={now}
          draft={state.session}
          status={status}
          offline={offline}
          waiting
          onSave={onSave}
        />
      </Card>
    </>
  );
}

function TimerBefore({
  tone,
  cannot,
  onTone,
  onStart,
}: {
  tone: boolean;
  cannot: ("tone" | "awake")[];
  onTone: (on: boolean) => void;
  onStart: (timer: { length: number | null; kind: MindfulKind }) => void;
}) {
  const [choice, setChoice] = useState<string>("10");
  const [typed, setTyped] = useState("");
  const [kind, setKind] = useState<MindfulKind>("meditation");
  const [tried, setTried] = useState(false);
  const typedLength = minutesOf(typed);
  const length = choice === "none" ? null : choice === "typed" ? typedLength : Number(choice);
  const bad = choice === "typed" && typedLength === null;
  const name = useId();
  const options = [
    ...TIMER_LENGTHS.map((n) => ({ key: String(n), label: tm.minutes(n) })),
    { key: "typed", label: tm.typed },
    { key: "none", label: tm.noLength },
  ];
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (!bad) onStart({ length, kind });
      }}
      className="flex flex-col gap-3"
    >
      <Card>
        <fieldset>
          <legend className="mb-1 text-subhead font-semibold">{tm.length}</legend>
          <div className="grid grid-cols-4 gap-2">
            {options.map((option) => (
              <label
                key={option.key}
                className={`transition-ff grid min-h-touch cursor-pointer place-items-center rounded-sm border px-2 text-center text-subhead font-semibold has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-focus ${
                  option.key === "none" ? "col-span-2" : option.key === "typed" ? "col-span-2" : ""
                } ${
                  option.key === choice
                    ? "border-accent bg-accent text-on-accent"
                    : "border-rule-strong bg-surface text-ink"
                }`}
              >
                <input
                  type="radio"
                  name={name}
                  checked={option.key === choice}
                  onChange={() => setChoice(option.key)}
                  className="sr-only"
                />
                {option.label}
              </label>
            ))}
          </div>
          {choice === "typed" ? (
            <TextField
              className="mt-3"
              label={tm.typed}
              inputMode="numeric"
              value={typed}
              onChange={setTyped}
              problem={tried && bad ? tm.lengthRange : undefined}
            />
          ) : null}
        </fieldset>
        <div className="mt-4">
          <p className="mb-1 text-subhead font-semibold">{t.kind}</p>
          <Segmented label={t.kind} value={kind} options={kindOptions} onChange={setKind} />
        </div>
        <div className="mt-4">
          <Switch
            label={tm.tone}
            checked={tone}
            onChange={onTone}
            hint={tone ? tm.toneOn : tm.toneOff}
          />
        </div>
      </Card>
      {cannot.includes("tone") && tone ? <Notice>{tm.noTone}</Notice> : null}
      {cannot.includes("awake") ? <Notice>{tm.noAwake}</Notice> : null}
      <Button type="submit" full icon={<Play aria-hidden="true" size={20} />}>
        {tm.start}
      </Button>
    </form>
  );
}

/** Every session (feature spec §26.3), by day, the newest first. */
export function MindfulHistoryScreen({
  sessions,
  onOpen,
  onRetry,
}: {
  sessions: MindfulSession[] | "loading" | "failed";
  onOpen: (session: MindfulSession) => void;
  onRetry: () => void;
}) {
  if (sessions === "loading") return <ListLoading words={t.loading} />;
  if (sessions === "failed") {
    return <ScreenProblem title={t.failed.title} body={t.failed.body} onRetry={onRetry} />;
  }
  if (sessions.length === 0) return <EmptyList title={t.historyEmpty} hint={t.historyHint} />;
  const sorted = [...sessions].sort(
    (a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time),
  );
  return (
    <>
      {groupBy(sorted, (s) => s.date).map(([date, items]) => (
        <section key={date} aria-label={strings.today.longDay(date)}>
          <SectionTitle>{strings.today.shortDay(date)}</SectionTitle>
          <Card flush>
            <Rows>
              {items.map((session) => (
                <SessionRow key={session.id} session={session} onOpen={() => onOpen(session)} />
              ))}
            </Rows>
          </Card>
        </section>
      ))}
    </>
  );
}
