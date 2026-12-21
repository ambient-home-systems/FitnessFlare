import { LIMITS, WEEKDAYS, type Weekday } from "@fitnessflare/schema";
import { CalendarPlus, Copy, Pencil, Square } from "lucide-react";
import { type FormEvent, type ReactNode, useEffect, useState } from "react";
import { strings } from "../../../strings";
import { AppLink, type Target } from "../../../ui/AppLink";
import { BUTTON_BASE, BUTTON_VARIANTS, Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { TextField } from "../../../ui/Field";
import { Notice } from "../../../ui/Notice";
import { ScreenProblem } from "../../../ui/ScreenProblem";
import { Select } from "../../../ui/Select";
import { Sheet } from "../../../ui/Sheet";
import { DiscardSheet } from "../../foods/FoodEditorScreen";
import { ListLoading } from "../library/LibraryScreen";
import type { EditorStatus, PlanDraft, PlanView } from "../types";

const t = strings.training;
const p = t.plan;
const e = t.planEditor;
const DAYS = strings.goals.weekdays;

/** "Stop this plan?" (§50). */
function StopSheet({ onKeep, onStop }: { onKeep: () => void; onStop: () => void }) {
  return (
    <Sheet open onClose={onKeep} title={p.stopSheet.title}>
      <div className="flex flex-col gap-3 px-4">
        <p className="text-subhead text-ink-secondary">{p.stopSheet.body}</p>
        <Button variant="danger" full onClick={onStop}>
          {p.stopSheet.confirm}
        </Button>
        <Button variant="secondary" full onClick={onKeep}>
          {p.stopSheet.cancel}
        </Button>
      </div>
    </Sheet>
  );
}

/** One week of the cycle: seven rows, Monday first, today's marked in the week it falls in. */
function WeekCard({
  title,
  week,
  today,
}: {
  title: string | null;
  week: Record<Weekday, string | null>;
  today: Weekday | null;
}) {
  return (
    <Card flush label={title ?? p.title}>
      {title ? <h2 className="px-4 pt-4 text-body font-bold">{title}</h2> : null}
      <ul className="[&>li+li]:border-t [&>li+li]:border-rule [&>li]:ml-4 [&>li]:pr-4">
        {WEEKDAYS.map((day) => {
          const routine = week[day];
          const isToday = day === today;
          return (
            <li
              key={day}
              aria-current={isToday ? "date" : undefined}
              className="flex min-h-touch items-center justify-between gap-3 py-2"
            >
              <span className={`text-body ${isToday ? "font-bold text-accent" : ""}`}>
                {DAYS[day]}
                {isToday ? <span className="ml-2 text-footnote">{p.today}</span> : null}
              </span>
              <span
                className={`text-right text-body ${routine ? "" : "text-ink-secondary"} ${isToday ? "font-semibold" : ""}`}
              >
                {routine ?? p.nothing}
              </span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/**
 * The plan in force (feature spec §50): its name, the week of the cycle it is
 * in, and each week as seven rows with today's marked. With none, a line on
 * what a plan is for. A planned routine not done is simply not done.
 */
export function PlanScreen({
  plan,
  offline,
  confirmStop = false,
  links,
  onAskStop,
  onStop,
  onKeep,
  onRetry,
}: {
  plan: PlanView | null | "loading" | "failed";
  offline: boolean;
  confirmStop?: boolean;
  links: { make: Target; edit: Target };
  onAskStop: () => void;
  onStop: () => void;
  onKeep: () => void;
  onRetry: () => void;
}) {
  if (plan === "loading") return <ListLoading />;
  if (plan === "failed") {
    return <ScreenProblem title={p.loadFailed.title} body={p.loadFailed.body} onRetry={onRetry} />;
  }
  const action = (target: Target, label: string, icon: ReactNode, primary = false) =>
    offline ? (
      <Button variant={primary ? "primary" : "secondary"} full disabled icon={icon}>
        {label}
      </Button>
    ) : (
      <AppLink
        link={target}
        className={`${BUTTON_BASE} ${primary ? BUTTON_VARIANTS.primary : BUTTON_VARIANTS.secondary} w-full`}
      >
        {icon}
        {label}
      </AppLink>
    );
  if (plan === null) {
    return (
      <>
        <Card>
          <p className="text-subhead text-ink-secondary">{p.empty}</p>
        </Card>
        {action(links.make, p.makePlan, <CalendarPlus aria-hidden="true" size={20} />, true)}
        {offline ? <p className="px-1 text-footnote text-ink-secondary">{p.offline}</p> : null}
      </>
    );
  }
  const cycle = plan.weeks.length;
  return (
    <>
      <Card>
        <h2 className="text-title3 font-bold">{plan.name}</h2>
        {cycle > 1 && plan.currentWeek !== null ? (
          <p className="mt-1 text-body font-semibold">{p.weekOf(plan.currentWeek, cycle)}</p>
        ) : null}
        <p className="mt-1 text-subhead text-ink-secondary">
          {plan.currentWeek === null
            ? p.startsOn(strings.formatDay(plan.startsOn))
            : p.began(strings.formatDay(plan.startsOn))}
          {plan.endsOn ? ` · ${p.endsOn(strings.formatDay(plan.endsOn))}` : ""}
        </p>
      </Card>
      {plan.routineDeleted ? <Notice>{p.routineDeleted}</Notice> : null}
      {plan.weeks.map((week, index) => (
        <WeekCard
          // biome-ignore lint/suspicious/noArrayIndexKey: a week is its place in the cycle
          key={index}
          title={cycle > 1 ? p.week(index + 1) : null}
          week={week}
          today={plan.currentWeek === index + 1 ? plan.today : null}
        />
      ))}
      {offline ? <p className="px-1 text-footnote text-ink-secondary">{p.offline}</p> : null}
      {action(links.edit, p.edit, <Pencil aria-hidden="true" size={20} />)}
      <Button
        variant="secondary"
        full
        className="text-danger"
        disabled={offline}
        icon={<Square aria-hidden="true" size={20} />}
        onClick={onAskStop}
      >
        {p.stop}
      </Button>
      {confirmStop ? <StopSheet onKeep={onKeep} onStop={onStop} /> : null}
    </>
  );
}

const emptyWeek = (): Record<Weekday, string | null> =>
  Object.fromEntries(WEEKDAYS.map((day) => [day, null])) as Record<Weekday, string | null>;

/**
 * The plan editor (feature spec §50): a name, the cycle's length, a routine
 * or nothing on each weekday of each week, the day it starts (today or
 * later) and an optional last day. Saving makes it the plan from its start.
 */
export function PlanEditorScreen({
  initial,
  isNew,
  routines,
  today,
  status,
  offline,
  confirmDiscard = false,
  onChange,
  onSave,
  onKeepEditing,
  onDiscard,
}: {
  initial: PlanDraft;
  isNew: boolean;
  /** The member's routines, to choose from. */
  routines: { id: string; name: string }[];
  /** The phone's today: the earliest a plan may start. */
  today: string;
  status: EditorStatus;
  offline: boolean;
  confirmDiscard?: boolean;
  onChange?: (draft: PlanDraft) => void;
  onSave: (draft: PlanDraft) => void;
  onKeepEditing: () => void;
  onDiscard: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [tried, setTried] = useState(false);
  useEffect(() => onChange?.(draft), [draft, onChange]);
  const name = draft.name.trim();
  const setWeeks = (count: number) =>
    setDraft((d) => ({
      ...d,
      weeks: Array.from({ length: count }, (_, i) => d.weeks[i] ?? emptyWeek()),
    }));
  const setDay = (week: number, day: Weekday, routine: string | null) =>
    setDraft((d) => ({
      ...d,
      weeks: d.weeks.map((w, i) => (i === week ? { ...w, [day]: routine } : w)),
    }));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (name === "" || offline) return;
    onSave(draft);
  };
  const NOTHING = "";
  const options = [
    { value: NOTHING, label: e.nothing },
    ...routines.map((routine) => ({ value: routine.id, label: routine.name })),
  ];
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      {status === "conflict" ? <Notice problem>{e.conflict}</Notice> : null}
      {status === "failed" ? <Notice problem>{e.failed}</Notice> : null}
      {isNew ? null : <Notice>{e.changeHint}</Notice>}
      {routines.length === 0 ? <Notice>{e.noRoutines}</Notice> : null}
      <Card>
        <div className="flex flex-col gap-4">
          <TextField
            label={e.name}
            value={draft.name}
            onChange={(value) => setDraft((d) => ({ ...d, name: value }))}
            maxLength={200}
            autoComplete="off"
            problem={tried && name === "" ? e.nameMissing : undefined}
          />
          <div>
            <Select
              label={e.weeks}
              value={String(draft.weeks.length)}
              onChange={(value) => setWeeks(Number(value))}
              options={Array.from({ length: LIMITS.planWeeks }, (_, i) => ({
                value: String(i + 1),
                label: e.weekCount(i + 1),
              }))}
            />
            <p className="mt-1 text-footnote text-ink-secondary">{e.weeksHint}</p>
          </div>
        </div>
      </Card>
      {draft.weeks.map((week, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a week is its place in the cycle
        <Card key={index}>
          {draft.weeks.length > 1 ? (
            <h2 className="mb-2 text-body font-bold">{p.week(index + 1)}</h2>
          ) : null}
          <div className="flex flex-col gap-3">
            {WEEKDAYS.map((day) => (
              <Select
                key={day}
                label={DAYS[day]}
                value={week[day] ?? NOTHING}
                onChange={(value) => setDay(index, day, value === NOTHING ? null : value)}
                options={options}
              />
            ))}
          </div>
          {index === 0 && draft.weeks.length > 1 ? (
            <Button
              variant="plain"
              className="mt-2 -ml-4"
              icon={<Copy aria-hidden="true" size={20} />}
              onClick={() =>
                setDraft((d) => ({
                  ...d,
                  weeks: d.weeks.map(() => ({ ...(d.weeks[0] ?? emptyWeek()) })),
                }))
              }
            >
              {e.copyWeek}
            </Button>
          ) : null}
        </Card>
      ))}
      <Card>
        <div className="flex flex-col gap-4">
          <TextField
            label={e.startsOn}
            type="date"
            min={today}
            value={draft.startsOn}
            onChange={(value) => setDraft((d) => ({ ...d, startsOn: value }))}
            hint={e.startsHint}
          />
          <TextField
            label={e.endsOn}
            type="date"
            min={draft.startsOn}
            value={draft.endsOn}
            onChange={(value) => setDraft((d) => ({ ...d, endsOn: value }))}
            hint={e.endsHint}
          />
        </div>
      </Card>
      {offline ? <p className="px-1 text-footnote text-ink-secondary">{e.offline}</p> : null}
      <Button type="submit" full disabled={offline} busy={status === "saving" && e.saving}>
        {e.save}
      </Button>
      {confirmDiscard ? <DiscardSheet onKeep={onKeepEditing} onDiscard={onDiscard} /> : null}
    </form>
  );
}
