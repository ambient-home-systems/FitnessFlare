import { addDays, type LocalDate, type LocalTime } from "@fitnessflare/schema";
import { ChevronRight, History, Pencil, Trash2 } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { strings } from "../../strings";
import { AppLink, type Target } from "../../ui/AppLink";
import { Button } from "../../ui/Button";
import { Card, Rows, SectionTitle } from "../../ui/Card";
import { FIELD, FieldProblem, TextField } from "../../ui/Field";
import { ScreenProblem } from "../../ui/ScreenProblem";
import { Sheet } from "../../ui/Sheet";
import { duration, localOf, minutesBetween, momentOf, timeIn } from "./format";
import { EmptyList, groupBy, ListLoading, OPEN_ROW, RowNote } from "./ListParts";
import type { SleepSession, SleepStage } from "./types";
import { FutureDay, SheetProblems, type SheetStatus } from "./WeightSheet";

const t = strings.checkIn.sleep;
const c = strings.checkIn;

/** A sleep is at most 24 hours (§18.7). */
const MAX_MINUTES = 24 * 60;

/** The stages from the top of the strip to its foot: awake highest, deep lowest. */
const STAGE_ROWS: SleepStage[] = ["awake", "rem", "light", "deep"];

/** Minutes of each stage in a night. */
export function stageMinutes(session: SleepSession): Record<SleepStage, number> {
  const totals: Record<SleepStage, number> = { awake: 0, rem: 0, light: 0, deep: 0 };
  for (const span of session.stages ?? []) totals[span.stage] += span.minutes;
  return totals;
}

/** Time asleep (§27): the whole span for a typed session; less time awake with stages. */
export function asleepMinutes(session: SleepSession): number {
  const span = minutesBetween(session.bedAt, session.wakeAt);
  return session.stages ? span - stageMinutes(session).awake : span;
}

/** Bedtime to wake time as two times: "23:10 to 06:50". */
function spanText(session: SleepSession, timeZone: string): string {
  return t.session(timeIn(session.bedAt, timeZone), timeIn(session.wakeAt, timeZone));
}

/**
 * Where a new session's times begin (§27): the wake day is the day on
 * screen, and the bedtime is the day before when its time is later than
 * the wake time.
 */
export function startingTimes(
  date: LocalDate,
  usual: { bed: LocalTime; wake: LocalTime },
): { bed: string; wake: string } {
  const bedDay = usual.bed > usual.wake ? addDays(date, -1) : date;
  return { bed: `${bedDay}T${usual.bed}`, wake: `${date}T${usual.wake}` };
}

function MomentField({
  label,
  value,
  problem,
  onChange,
}: {
  label: string;
  value: string;
  problem?: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-subhead font-semibold">
        {label}
      </label>
      <input
        id={id}
        type="datetime-local"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={problem ? true : undefined}
        className={FIELD}
      />
      {problem ? <FieldProblem>{problem}</FieldProblem> : null}
    </div>
  );
}

function SessionRow({
  session,
  timeZone,
  onOpen,
}: {
  session: SleepSession;
  timeZone: string;
  onOpen: () => void;
}) {
  const from = timeIn(session.bedAt, timeZone);
  const to = timeIn(session.wakeAt, timeZone);
  return (
    <li>
      <button type="button" onClick={onOpen} className={OPEN_ROW}>
        <span className="sr-only">{t.open(from, to)}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-body">{t.session(from, to)}</span>
          {session.stages ? <RowNote>{t.withStages}</RowNote> : null}
          {session.note ? <RowNote>{session.note}</RowNote> : null}
        </span>
        <span className="text-body font-semibold">
          {duration(minutesBetween(session.bedAt, session.wakeAt))}
        </span>
        <ChevronRight aria-hidden="true" size={20} className="flex-none text-ink-secondary" />
      </button>
    </li>
  );
}

/**
 * A sleep session (feature spec §27): bedtime and wake time, each a day and
 * a time, and a note. The length shows as the times change. A session that
 * overlaps another says which, and can still be saved. Changing a time of a
 * night with stages removes them, which the sheet says before saving.
 */
export function SleepSheet({
  date,
  today,
  now,
  timeZone,
  usual,
  sessions,
  session,
  draft,
  tried: triedAtFirst = false,
  status,
  offline,
  links,
  onSave,
  onOpen,
  onDelete,
  onClose,
}: {
  /** The day on screen: the day woken. */
  date: LocalDate;
  today: LocalDate;
  now: string;
  timeZone: string;
  /** The member's last session's times, or 23:00 and 07:00 for a first one. */
  usual: { bed: LocalTime; wake: LocalTime };
  /** The member's sessions around the day, for the day's list and the overlap line. */
  sessions: SleepSession[];
  session?: SleepSession;
  /** Times already typed, as local dates and times. */
  draft?: { bed: string; wake: string };
  tried?: boolean;
  status: SheetStatus;
  offline: boolean;
  links: { history: Target };
  onSave: (session: { bedAt: string; wakeAt: string; note: string | null }) => void;
  onOpen: (session: SleepSession) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const begin =
    draft ??
    (session
      ? { bed: localOf(session.bedAt, timeZone), wake: localOf(session.wakeAt, timeZone) }
      : startingTimes(date, usual));
  const [bed, setBed] = useState(begin.bed);
  const [wake, setWake] = useState(begin.wake);
  const [note, setNote] = useState(session?.note ?? "");
  const [tried, setTried] = useState(triedAtFirst);
  if (date > today) return <FutureDay title={t.title} onClose={onClose} />;

  const bedAt = bed === "" ? null : momentOf(bed, timeZone);
  const wakeAt = wake === "" ? null : momentOf(wake, timeZone);
  const length = bedAt && wakeAt ? minutesBetween(bedAt, wakeAt) : null;
  const problem =
    length === null || length <= 0
      ? t.wakeAfterBed
      : length > MAX_MINUTES
        ? t.tooLong
        : wakeAt !== null && wakeAt > now
          ? t.notLater
          : null;
  const overlap =
    problem === null && bedAt && wakeAt
      ? sessions.find(
          (other) => other.id !== session?.id && other.bedAt < wakeAt && other.wakeAt > bedAt,
        )
      : undefined;
  const moved =
    session !== undefined &&
    session.stages !== null &&
    (bed !== localOf(session.bedAt, timeZone) || wake !== localOf(session.wakeAt, timeZone));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (problem !== null || !bedAt || !wakeAt) return;
    onSave({ bedAt, wakeAt, note: note.trim() === "" ? null : note.trim() });
  };
  const day = sessions
    .filter((other) => other.date === date && other.id !== session?.id)
    .sort((a, b) => a.wakeAt.localeCompare(b.wakeAt));

  return (
    <Sheet open onClose={onClose} title={t.title}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4 px-4">
        <MomentField label={t.bedtime} value={bed} onChange={setBed} />
        <MomentField
          label={t.wake}
          value={wake}
          problem={tried && problem ? problem : undefined}
          onChange={setWake}
        />
        {length !== null && length > 0 ? (
          <p className="text-body font-semibold">{t.length(duration(length))}</p>
        ) : null}
        {overlap ? (
          <p className="text-subhead">
            {t.overlap(timeIn(overlap.bedAt, timeZone), timeIn(overlap.wakeAt, timeZone))}
          </p>
        ) : null}
        {moved ? <p className="text-subhead">{t.stagesGo}</p> : null}
        <TextField label={t.note} value={note} onChange={setNote} maxLength={2000} />
        <SheetProblems status={status} offline={offline} />
        <Button
          type="submit"
          full
          busy={status === "saving" ? c.sheet.saving : false}
          disabled={offline}
        >
          {t.save}
        </Button>
        {session ? (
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
      <section aria-label={strings.today.longDay(date)} className="mt-4 px-4">
        {day.length > 0 ? (
          <ul className="divide-y divide-rule">
            {day.map((other) => (
              <SessionRow
                key={other.id}
                session={other}
                timeZone={timeZone}
                onOpen={() => onOpen(other)}
              />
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
    </Sheet>
  );
}

const STRIP_WIDTH = 320;
const ROW_HEIGHT = 18;

/**
 * The night as a strip of its spans (§27), one row per stage: awake at the
 * top, deep at the foot. Each stage is named beside its row, so position
 * and words carry it, not colour. The table under it holds the same spans.
 */
function StageStrip({ session }: { session: SleepSession }) {
  const start = Date.parse(session.bedAt);
  const total = Date.parse(session.wakeAt) - start;
  const totals = stageMinutes(session);
  const summary = t.stripSummary(
    STAGE_ROWS.map((stage) => t.stagePart(t.stages[stage], duration(totals[stage]))),
  );
  return (
    <figure className="flex gap-2">
      <div aria-hidden="true" className="flex flex-none flex-col">
        {STAGE_ROWS.map((stage) => (
          <span
            key={stage}
            className="flex items-center text-caption text-ink-secondary"
            style={{ height: ROW_HEIGHT }}
          >
            {t.stages[stage]}
          </span>
        ))}
      </div>
      <svg
        role="img"
        aria-label={t.stripLabel(summary)}
        viewBox={`0 0 ${STRIP_WIDTH} ${ROW_HEIGHT * STAGE_ROWS.length}`}
        preserveAspectRatio="none"
        className="min-w-0 flex-1"
        style={{ height: ROW_HEIGHT * STAGE_ROWS.length }}
      >
        {STAGE_ROWS.map((stage, row) => (
          <line
            key={stage}
            x1={0}
            x2={STRIP_WIDTH}
            y1={row * ROW_HEIGHT + ROW_HEIGHT / 2}
            y2={row * ROW_HEIGHT + ROW_HEIGHT / 2}
            className="stroke-rule"
            strokeWidth={1}
          />
        ))}
        {(session.stages ?? []).map((span) => {
          const row = STAGE_ROWS.indexOf(span.stage);
          const x = ((Date.parse(span.startedAt) - start) / total) * STRIP_WIDTH;
          const width = ((span.minutes * 60_000) / total) * STRIP_WIDTH;
          return (
            <rect
              key={span.startedAt}
              x={x}
              y={row * ROW_HEIGHT + 3}
              width={Math.max(width, 1)}
              height={ROW_HEIGHT - 6}
              rx={2}
              className="fill-accent"
            />
          );
        })}
      </svg>
    </figure>
  );
}

/**
 * A night (feature spec §27). Typed: its times and length. With stages,
 * which only an import brings: time asleep and awake, the minutes of each
 * stage, the strip and its table. Stages cannot be edited; the times and the
 * note can.
 */
export function NightScreen({
  session,
  timeZone,
  offline,
  onChange,
}: {
  session: SleepSession;
  timeZone: string;
  offline: boolean;
  onChange: () => void;
}) {
  const span = minutesBetween(session.bedAt, session.wakeAt);
  const totals = stageMinutes(session);
  return (
    <>
      <Card>
        <p className="text-large font-bold">{duration(span)}</p>
        <p className="mt-1 text-subhead">{spanText(session, timeZone)}</p>
        {session.note ? <p className="mt-3 text-subhead">{session.note}</p> : null}
      </Card>
      {session.stages ? (
        <>
          <Card>
            <dl className="grid grid-cols-2 gap-3">
              <div>
                <dt className="text-footnote text-ink-secondary">{t.asleep}</dt>
                <dd className="text-title3 font-bold">{duration(asleepMinutes(session))}</dd>
              </div>
              <div>
                <dt className="text-footnote text-ink-secondary">{t.awake}</dt>
                <dd className="text-title3 font-bold">{duration(totals.awake)}</dd>
              </div>
            </dl>
            <h2 className="mt-4 text-subhead font-semibold">{t.stageMinutes}</h2>
            <dl className="mt-1 grid grid-cols-3 gap-3">
              {(["light", "deep", "rem"] as const).map((stage) => (
                <div key={stage}>
                  <dt className="text-footnote text-ink-secondary">{t.stages[stage]}</dt>
                  <dd className="text-body font-semibold">{duration(totals[stage])}</dd>
                </div>
              ))}
            </dl>
          </Card>
          <SectionTitle>{t.strip}</SectionTitle>
          <Card>
            <StageStrip session={session} />
            <p className="mt-3 text-footnote text-ink-secondary">{t.fromImport}</p>
          </Card>
          <SectionTitle>{t.table}</SectionTitle>
          <Card flush>
            <table className="w-full text-left text-subhead">
              <thead>
                <tr className="border-b border-rule">
                  <th scope="col" className="py-2 pl-4 font-semibold">
                    {t.tableFrom}
                  </th>
                  <th scope="col" className="py-2 font-semibold">
                    {t.tableStage}
                  </th>
                  <th scope="col" className="py-2 pr-4 text-right font-semibold">
                    {t.tableLength}
                  </th>
                </tr>
              </thead>
              <tbody>
                {(session.stages ?? []).map((spanRow) => (
                  <tr key={spanRow.startedAt} className="border-b border-rule last:border-0">
                    <td className="py-2 pl-4 tabular-nums">
                      {timeIn(spanRow.startedAt, timeZone)}
                    </td>
                    <td className="py-2">{t.stages[spanRow.stage]}</td>
                    <td className="py-2 pr-4 text-right">{duration(spanRow.minutes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </>
      ) : null}
      <Button
        variant="secondary"
        full
        icon={<Pencil aria-hidden="true" size={20} />}
        disabled={offline}
        onClick={onChange}
      >
        {t.change}
      </Button>
    </>
  );
}

/**
 * Every sleep (feature spec §27), by the day woken, the newest first: each
 * session's bedtime, wake time and length, and a day's total when it has
 * several.
 */
export function SleepHistoryScreen({
  sessions,
  timeZone,
  onOpen,
  onRetry,
}: {
  sessions: SleepSession[] | "loading" | "failed";
  timeZone: string;
  onOpen: (session: SleepSession) => void;
  onRetry: () => void;
}) {
  if (sessions === "loading") return <ListLoading words={t.loading} />;
  if (sessions === "failed") {
    return <ScreenProblem title={t.failed.title} body={t.failed.body} onRetry={onRetry} />;
  }
  if (sessions.length === 0) return <EmptyList title={t.historyEmpty} hint={t.historyHint} />;
  const sorted = [...sessions].sort(
    (a, b) => b.date.localeCompare(a.date) || b.wakeAt.localeCompare(a.wakeAt),
  );
  return (
    <>
      {groupBy(sorted, (s) => s.date).map(([date, items]) => {
        const total = items.reduce((sum, s) => sum + minutesBetween(s.bedAt, s.wakeAt), 0);
        return (
          <section key={date} aria-label={strings.today.longDay(date)}>
            <SectionTitle>{strings.today.shortDay(date)}</SectionTitle>
            <Card flush>
              <Rows>
                {items.map((session) => (
                  <SessionRow
                    key={session.id}
                    session={session}
                    timeZone={timeZone}
                    onOpen={() => onOpen(session)}
                  />
                ))}
              </Rows>
              {items.length > 1 ? (
                <p className="border-t border-rule px-4 py-3 text-subhead font-semibold">
                  {t.total(duration(total), items.length)}
                </p>
              ) : null}
            </Card>
          </section>
        );
      })}
    </>
  );
}
