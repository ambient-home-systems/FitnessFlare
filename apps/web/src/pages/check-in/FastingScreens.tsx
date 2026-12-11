import { FAST_MAX_HOURS, FAST_TARGET_HOURS, type LocalDate } from "@fitnessflare/schema";
import { ChevronRight, Pencil, Plus, Trash2 } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { strings } from "../../strings";
import { Button } from "../../ui/Button";
import { Card, Rows } from "../../ui/Card";
import { FIELD, FieldProblem, TextField } from "../../ui/Field";
import { ScreenProblem } from "../../ui/ScreenProblem";
import { Segmented } from "../../ui/Segmented";
import { Sheet } from "../../ui/Sheet";
import {
  dateIn,
  dayTime,
  duration,
  fastMinutes,
  fastShare,
  fastTargetAt,
  localOf,
  momentOf,
  timeIn,
} from "./format";
import { EmptyList, ListLoading } from "./ListParts";
import { FAST_STEPS, type Fast } from "./types";
import { SheetProblems, type SheetStatus } from "./WeightSheet";

const t = strings.checkIn.fast;
const c = strings.checkIn;

/** What a target choice holds: a number of hours, "other" while typing, or no target. */
type TargetDraft =
  | { kind: "hours"; hours: number }
  | { kind: "other"; typed: string }
  | { kind: "none" };

function draftOf(hours: number | null): TargetDraft {
  if (hours === null) return { kind: "none" };
  if ((FAST_STEPS as readonly number[]).includes(hours)) return { kind: "hours", hours };
  return { kind: "other", typed: String(hours) };
}

/** The target in hours a draft names, null for none, or NaN when the typed one is wrong. */
function targetOf(draft: TargetDraft): number | null {
  if (draft.kind === "none") return null;
  if (draft.kind === "hours") return draft.hours;
  const n = Number(draft.typed);
  return Number.isInteger(n) && n >= FAST_TARGET_HOURS[0] && n <= FAST_TARGET_HOURS[1]
    ? n
    : Number.NaN;
}

const pill =
  "transition-ff grid min-h-touch cursor-pointer place-items-center rounded-sm border px-2 text-center text-subhead font-semibold has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-focus";

/**
 * The target (§24.1): the steps, "Other" in whole hours, or "No target",
 * as radio buttons in a grid. The usual target is where it starts.
 */
function TargetChoice({
  value,
  tried,
  onChange,
}: {
  value: TargetDraft;
  tried: boolean;
  onChange: (draft: TargetDraft) => void;
}) {
  const name = useId();
  const options: { key: string; label: string; draft: TargetDraft }[] = [
    ...FAST_STEPS.map((hours) => ({
      key: String(hours),
      label: t.hours(hours),
      draft: { kind: "hours", hours } as const,
    })),
    {
      key: "other",
      label: t.other,
      draft: { kind: "other", typed: value.kind === "other" ? value.typed : "" },
    },
    { key: "none", label: t.noTarget, draft: { kind: "none" } },
  ];
  const chosen = value.kind === "hours" ? String(value.hours) : value.kind;
  const bad = value.kind === "other" && Number.isNaN(targetOf(value));
  return (
    <fieldset>
      <legend className="mb-1 text-subhead font-semibold">{t.target}</legend>
      <div className="grid grid-cols-4 gap-2">
        {options.map((option) => (
          <label
            key={option.key}
            className={`${pill} ${option.key === "none" ? "col-span-2" : ""} ${
              option.key === chosen
                ? "border-accent bg-accent text-on-accent"
                : "border-rule-strong bg-surface text-ink"
            }`}
          >
            <input
              type="radio"
              name={name}
              checked={option.key === chosen}
              onChange={() => onChange(option.draft)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
      {value.kind === "other" ? (
        <TextField
          className="mt-3"
          label={t.otherHours}
          inputMode="numeric"
          value={value.typed}
          onChange={(typed) => onChange({ kind: "other", typed })}
          problem={tried && bad ? t.targetRange : undefined}
        />
      ) : null}
    </fieldset>
  );
}

/** A local date and time field, as the iPhone's own picker shows it. */
function MomentField({
  label,
  value,
  max,
  problem,
  onChange,
}: {
  label: string;
  value: string;
  max?: string;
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
        max={max}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={problem ? true : undefined}
        className={FIELD}
      />
      {problem ? <FieldProblem>{problem}</FieldProblem> : null}
    </div>
  );
}

/** Now, or an earlier time: two segments, and the time field when it is earlier. */
function NowOrEarlier({
  label,
  timeLabel,
  earlier,
  value,
  nowLocal,
  problem,
  onEarlier,
  onChange,
}: {
  label: string;
  timeLabel: string;
  earlier: boolean;
  value: string;
  nowLocal: string;
  problem?: string;
  onEarlier: (earlier: boolean) => void;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-subhead font-semibold">{label}</p>
      <Segmented
        label={label}
        value={earlier ? "earlier" : "now"}
        options={[
          { value: "now", label: t.now },
          { value: "earlier", label: t.earlier },
        ]}
        onChange={(next) => onEarlier(next === "earlier")}
      />
      {earlier ? (
        <MomentField
          label={timeLabel}
          value={value}
          max={nowLocal}
          problem={problem}
          onChange={onChange}
        />
      ) : null}
    </div>
  );
}

/**
 * Starting a fast (feature spec §24.1): now or an earlier time, never a
 * later one, and a target. While a fast is open, the sheet shows that one
 * instead; under 18 it says fasting is not offered.
 */
export function StartFastSheet({
  now,
  timeZone,
  usualTarget,
  open,
  under18,
  draft,
  tried: triedAtFirst = false,
  status,
  offline,
  onStart,
  onOpenFast,
  onClose,
}: {
  now: string;
  timeZone: string;
  usualTarget: number;
  /** The fast already under way, if there is one. */
  open: Fast | null;
  under18: boolean;
  /** What the fields start at when something is already chosen. */
  draft?: { earlier?: string; target?: number | null; otherTyped?: string };
  tried?: boolean;
  status: SheetStatus;
  offline: boolean;
  onStart: (fast: { startedAt: string; targetHours: number | null }) => void;
  onOpenFast: () => void;
  onClose: () => void;
}) {
  const nowLocal = localOf(now, timeZone);
  const [earlier, setEarlier] = useState(draft?.earlier !== undefined);
  const [start, setStart] = useState(draft?.earlier ?? nowLocal);
  const [target, setTarget] = useState<TargetDraft>(
    draft?.otherTyped !== undefined
      ? { kind: "other", typed: draft.otherTyped }
      : draftOf(draft?.target === undefined ? usualTarget : draft.target),
  );
  const [tried, setTried] = useState(triedAtFirst);

  if (under18) {
    return (
      <Sheet open onClose={onClose} title={t.startTitle}>
        <p className="px-4 text-body">{t.under18}</p>
      </Sheet>
    );
  }
  if (open) {
    return (
      <Sheet open onClose={onClose} title={t.startTitle}>
        <div className="flex flex-col gap-3 px-4">
          <p className="text-body font-semibold">{t.alreadyOpen}</p>
          <p className="text-subhead text-ink-secondary">
            {t.openSince(dayTime(open.startedAt, timeZone))}
          </p>
          <p className="text-body">
            {open.targetHours === null
              ? duration(fastMinutes(open, now))
              : t.ofTarget(duration(fastMinutes(open, now)), duration(open.targetHours * 60))}
          </p>
          <Button full onClick={onOpenFast}>
            {t.openIt}
          </Button>
        </div>
      </Sheet>
    );
  }

  const later = earlier && (start === "" || start > nowLocal);
  const hours = targetOf(target);
  const bad = later || Number.isNaN(hours);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (bad) return;
    onStart({ startedAt: earlier ? momentOf(start, timeZone) : now, targetHours: hours });
  };
  return (
    <Sheet open onClose={onClose} title={t.startTitle}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-5 px-4">
        <NowOrEarlier
          label={t.started}
          timeLabel={t.startTime}
          earlier={earlier}
          value={start}
          nowLocal={nowLocal}
          problem={tried && later ? t.notLater : undefined}
          onEarlier={setEarlier}
          onChange={setStart}
        />
        <TargetChoice value={target} tried={tried} onChange={setTarget} />
        <SheetProblems status={status} offline={offline} />
        <Button
          type="submit"
          full
          busy={status === "saving" ? t.starting : false}
          disabled={offline}
        >
          {t.start}
        </Button>
      </form>
    </Sheet>
  );
}

/** What the fast's screen has open over it. */
export type FastSheet = "end" | "change" | null;

/**
 * A fast (feature spec §24.2): the time gone and its target, a plain bar,
 * when it started and when it reaches its target. Worked out from the start
 * each time it is drawn, so it is right after the phone has slept; the page
 * draws it again each minute. "Target reached" is the only such word.
 */
export function FastScreen({
  fast,
  now,
  timeZone,
  sheet,
  draft,
  tried,
  status,
  offline,
  onOpenSheet,
  onEnd,
  onChange,
  onDelete,
  onCloseSheet,
}: {
  fast: Fast;
  now: string;
  timeZone: string;
  sheet: FastSheet;
  /** For the end sheet: an earlier end already typed. */
  draft?: { end?: string };
  tried?: boolean;
  status: SheetStatus;
  offline: boolean;
  onOpenSheet: (sheet: Exclude<FastSheet, null>) => void;
  onEnd: (endedAt: string) => void;
  onChange: (fast: {
    startedAt: string;
    endedAt: string | null;
    targetHours: number | null;
    note: string | null;
  }) => void;
  onDelete: () => void;
  onCloseSheet: () => void;
}) {
  const gone = duration(fastMinutes(fast, now));
  const share = fastShare(fast, now);
  const targetAt = fastTargetAt(fast);
  const reached = targetAt !== null && targetAt <= (fast.endedAt ?? now);
  const target = fast.targetHours === null ? null : duration(fast.targetHours * 60);
  const open = fast.endedAt === null;

  return (
    <>
      <Card>
        <p className="text-large font-bold tabular-nums">
          {target === null ? gone : t.ofTarget(gone, target)}
        </p>
        {target === null ? null : (
          <div aria-hidden="true" className="mt-3 h-2 overflow-hidden rounded-pill bg-surface-sunk">
            <div className="h-full rounded-pill bg-accent" style={{ width: `${share * 100}%` }} />
          </div>
        )}
        <dl className="mt-4 flex flex-col gap-1 text-subhead">
          <div>
            <dt className="sr-only">{t.started}</dt>
            <dd>{t.startedAt(dayTime(fast.startedAt, timeZone))}</dd>
          </div>
          {fast.endedAt ? (
            <div>
              <dt className="sr-only">{t.ended}</dt>
              <dd>{`${t.ended} ${dayTime(fast.endedAt, timeZone)}`}</dd>
            </div>
          ) : null}
          <div>
            <dt className="sr-only">{t.target}</dt>
            <dd className="text-ink-secondary">
              {targetAt === null || target === null
                ? t.noTargetLine
                : reached
                  ? t.reached(timeIn(targetAt, timeZone))
                  : t.reaches(target, timeIn(targetAt, timeZone))}
            </dd>
          </div>
        </dl>
        {fast.note ? <p className="mt-3 text-subhead">{fast.note}</p> : null}
      </Card>
      {open && offline ? (
        <p className="px-1 text-footnote text-ink-secondary">{t.offline}</p>
      ) : null}
      <div className="flex flex-col gap-2">
        {open ? (
          <Button full disabled={offline} onClick={() => onOpenSheet("end")}>
            {t.end}
          </Button>
        ) : null}
        <div className="flex flex-wrap justify-between gap-2">
          <Button
            variant="plain"
            icon={<Pencil aria-hidden="true" size={20} />}
            disabled={offline}
            onClick={() => onOpenSheet("change")}
          >
            {t.change}
          </Button>
          <Button
            variant="plain"
            className="text-danger"
            icon={<Trash2 aria-hidden="true" size={20} />}
            disabled={offline}
            onClick={onDelete}
          >
            {t.delete}
          </Button>
        </div>
      </div>
      {sheet === "end" ? (
        <EndFastSheet
          fast={fast}
          now={now}
          timeZone={timeZone}
          draft={draft?.end}
          tried={tried}
          status={status}
          offline={offline}
          onEnd={onEnd}
          onClose={onCloseSheet}
        />
      ) : null}
      {sheet === "change" ? (
        <FastTimesSheet
          title={t.changeTitle}
          fast={fast}
          now={now}
          timeZone={timeZone}
          tried={tried}
          status={status}
          offline={offline}
          onSave={onChange}
          onClose={onCloseSheet}
        />
      ) : null}
    </>
  );
}

/** Ending a fast (§24.2): now, or an earlier time after its start. */
function EndFastSheet({
  fast,
  now,
  timeZone,
  draft,
  tried: triedAtFirst = false,
  status,
  offline,
  onEnd,
  onClose,
}: {
  fast: Fast;
  now: string;
  timeZone: string;
  draft?: string;
  tried?: boolean;
  status: SheetStatus;
  offline: boolean;
  onEnd: (endedAt: string) => void;
  onClose: () => void;
}) {
  const nowLocal = localOf(now, timeZone);
  const startLocal = localOf(fast.startedAt, timeZone);
  const [earlier, setEarlier] = useState(draft !== undefined);
  const [end, setEnd] = useState(draft ?? nowLocal);
  const [tried, setTried] = useState(triedAtFirst);
  const problem = !earlier
    ? null
    : end === "" || end <= startLocal
      ? t.endBeforeStart
      : end > nowLocal
        ? t.endNotLater
        : null;
  const endedAt = earlier && end !== "" ? momentOf(end, timeZone) : now;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (problem === null) onEnd(endedAt);
  };
  return (
    <Sheet open onClose={onClose} title={t.endTitle}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-5 px-4">
        <p className="text-subhead text-ink-secondary">
          {t.startedAt(dayTime(fast.startedAt, timeZone))}
        </p>
        <NowOrEarlier
          label={t.ended}
          timeLabel={t.endTime}
          earlier={earlier}
          value={end}
          nowLocal={nowLocal}
          problem={tried && problem ? problem : undefined}
          onEarlier={setEarlier}
          onChange={setEnd}
        />
        {problem === null ? (
          <p className="text-body">
            {t.lengthOf(duration(fastMinutes({ ...fast, endedAt }, now)))}
          </p>
        ) : null}
        <SheetProblems status={status} offline={offline} />
        <Button type="submit" full busy={status === "saving" ? t.ending : false} disabled={offline}>
          {t.end}
        </Button>
      </form>
    </Sheet>
  );
}

/**
 * A fast's times, target and note (§24.2, §24.3): changing one, or adding a
 * past one. An open fast has no end to change. A fast ends after it starts
 * and is at most 30 days long.
 */
export function FastTimesSheet({
  title,
  fast,
  now,
  timeZone,
  usualTarget = 16,
  draft,
  tried: triedAtFirst = false,
  status,
  offline,
  onSave,
  onClose,
}: {
  title: string;
  /** The fast changed; absent when a past one is added. */
  fast?: Fast;
  now: string;
  timeZone: string;
  usualTarget?: number;
  draft?: { start?: string; end?: string };
  tried?: boolean;
  status: SheetStatus;
  offline: boolean;
  onSave: (fast: {
    startedAt: string;
    endedAt: string | null;
    targetHours: number | null;
    note: string | null;
  }) => void;
  onClose: () => void;
}) {
  const nowLocal = localOf(now, timeZone);
  const open = fast !== undefined && fast.endedAt === null;
  const [start, setStart] = useState(
    draft?.start ?? (fast ? localOf(fast.startedAt, timeZone) : ""),
  );
  const [end, setEnd] = useState(
    draft?.end ?? (fast?.endedAt ? localOf(fast.endedAt, timeZone) : ""),
  );
  const [target, setTarget] = useState<TargetDraft>(draftOf(fast ? fast.targetHours : usualTarget));
  const [note, setNote] = useState(fast?.note ?? "");
  const [tried, setTried] = useState(triedAtFirst);

  const startProblem = start === "" || start > nowLocal ? t.notLater : null;
  const endMoment = !open && end !== "" ? momentOf(end, timeZone) : null;
  const startMoment = start !== "" ? momentOf(start, timeZone) : null;
  const length =
    startMoment && endMoment ? (Date.parse(endMoment) - Date.parse(startMoment)) / 3_600_000 : null;
  const endProblem = open
    ? null
    : end === "" || (startMoment !== null && length !== null && length <= 0)
      ? t.endBeforeStart
      : end > nowLocal
        ? t.endNotLater
        : length !== null && length > FAST_MAX_HOURS
          ? t.tooLong
          : null;
  const hours = targetOf(target);
  const bad = startProblem !== null || endProblem !== null || Number.isNaN(hours);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (bad || startMoment === null) return;
    onSave({
      startedAt: startMoment,
      endedAt: open ? null : endMoment,
      targetHours: hours,
      note: note.trim() === "" ? null : note.trim(),
    });
  };
  return (
    <Sheet open onClose={onClose} title={title}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-5 px-4">
        <MomentField
          label={t.startTime}
          value={start}
          max={nowLocal}
          problem={tried && startProblem ? startProblem : undefined}
          onChange={setStart}
        />
        {open ? null : (
          <MomentField
            label={t.endTime}
            value={end}
            max={nowLocal}
            problem={tried && endProblem ? endProblem : undefined}
            onChange={setEnd}
          />
        )}
        {length !== null && length > 0 && endProblem === null ? (
          <p className="text-body">{t.lengthOf(duration(length * 60))}</p>
        ) : null}
        <TargetChoice value={target} tried={tried} onChange={setTarget} />
        <TextField label={t.note} value={note} onChange={setNote} maxLength={2000} />
        <SheetProblems status={status} offline={offline} />
        <Button
          type="submit"
          full
          busy={status === "saving" ? c.sheet.saving : false}
          disabled={offline}
        >
          {fast ? t.save : t.add}
        </Button>
      </form>
    </Sheet>
  );
}

/**
 * Every fast (feature spec §24.3), the newest first: the day it started, its
 * length and its target. No fast is marked as failed or short. "Add a past
 * fast" takes a start and an end.
 */
export function FastHistoryScreen({
  fasts,
  now,
  timeZone,
  offline,
  onOpen,
  onAddPast,
  onRetry,
}: {
  fasts: Fast[] | "loading" | "failed";
  now: string;
  timeZone: string;
  offline: boolean;
  onOpen: (id: string) => void;
  onAddPast: () => void;
  onRetry: () => void;
}) {
  if (fasts === "loading") return <ListLoading words={t.loading} />;
  if (fasts === "failed") {
    return <ScreenProblem title={t.failed.title} body={t.failed.body} onRetry={onRetry} />;
  }
  const sorted = [...fasts].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  return (
    <>
      <Button
        variant="secondary"
        full
        icon={<Plus aria-hidden="true" size={20} />}
        disabled={offline}
        onClick={onAddPast}
      >
        {t.addPast}
      </Button>
      {sorted.length === 0 ? (
        <EmptyList title={t.historyEmpty} hint={t.historyHint} />
      ) : (
        <Card flush>
          <Rows>
            {sorted.map((fast) => {
              const day: LocalDate = dateIn(fast.startedAt, timeZone);
              const length = duration(fastMinutes(fast, now));
              return (
                <li key={fast.id}>
                  <button
                    type="button"
                    onClick={() => onOpen(fast.id)}
                    className="transition-ff flex min-h-touch w-full items-center gap-3 py-2 text-left hover:bg-surface-sunk"
                  >
                    <span className="sr-only">{t.openFast(strings.today.longDay(day))}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-body">{strings.today.shortDay(day)}</span>
                      {fast.endedAt === null ? (
                        <span className="block text-footnote font-semibold text-accent">
                          {t.underWay}
                        </span>
                      ) : null}
                      {fast.note ? (
                        <span className="block text-footnote text-ink-secondary">{fast.note}</span>
                      ) : null}
                    </span>
                    <span className="text-right text-body font-semibold">
                      {fast.targetHours === null
                        ? length
                        : t.ofTarget(length, duration(fast.targetHours * 60))}
                    </span>
                    <ChevronRight
                      aria-hidden="true"
                      size={20}
                      className="flex-none text-ink-secondary"
                    />
                  </button>
                </li>
              );
            })}
          </Rows>
        </Card>
      )}
    </>
  );
}
