import type { LocalDate } from "@fitnessflare/schema";
import { Check, ChevronRight, FileClock, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { strings } from "../../../strings";
import { AppLink, type Target } from "../../../ui/AppLink";
import { Button } from "../../../ui/Button";
import { Card, Rows } from "../../../ui/Card";
import { rowText } from "../activities/format";
import type { ActivitySummary } from "../activities/types";
import { resultLine } from "../TimerScreens";
import { lengthText, minutesGone } from "./format";
import type { WorkoutSummary } from "./types";
import { SyncLine } from "./WorkoutParts";

const t = strings.workout.today;

/** Training's part of a day on Today (§40): from its own answer and the phone's store. */
export type TrainingDay = {
  date: LocalDate;
  today: LocalDate;
  /** The plan's routine for the day, by name, until a workout from it is finished that day. */
  planned: string | null;
  /** The workout open on this phone. */
  open: { name: string; startedAt: string; link: Target } | null;
  /** The day's finished workouts, and any kept on this phone. */
  workouts: WorkoutSummary[];
  /** The day's answer did not arrive: the card shows what the phone holds, and says so. */
  failed?: boolean;
  /** The day's activities (3B, feature spec §62), listed with the workouts in the order they started. */
  activities?: ActivitySummary[];
  /** Files being read or waiting for review: one row, on today only, whatever day they are of. */
  toReview?: { count: number; reading: boolean; link: Target } | null;
  /** The run program's session falling on this day or waiting from an earlier one, or done on it. */
  session?: SessionRow | null;
};

/** A program session on the card (§62): "First 5K · Week 3, session 2". */
export type SessionRow = {
  program: string;
  week: number;
  session: number;
  minutes: number;
  done: boolean;
  /** The activity that did it, by name, when one did. */
  doneBy: string | null;
  link: Target;
};

const a = strings.activities.today;

function CardRow({
  link,
  icon,
  line,
  under,
}: {
  link: Target;
  icon?: ReactNode;
  line: string;
  under?: ReactNode;
}) {
  return (
    <AppLink
      link={link}
      className="transition-ff flex min-h-touch items-center gap-3 py-3 text-ink no-underline"
    >
      {icon ? <span className="flex-none">{icon}</span> : null}
      <span className="min-w-0 flex-1">
        <span className="block text-body">{line}</span>
        {under}
      </span>
      <ChevronRight aria-hidden="true" size={20} className="flex-none text-ink-secondary" />
    </AppLink>
  );
}

/**
 * The Training card on Today (§40), under the meals and above Water: at most
 * a few rows, words and numbers, no chart. No word says a day was missed.
 */
export function TrainingCard({
  day,
  now,
  links,
  onStart,
  onAdd,
  onRetry,
  distanceUnit = "mi",
  onAddActivity,
  activityOffline = false,
}: {
  day: TrainingDay;
  now: string;
  links: { training: Target };
  onStart: () => void;
  onAdd: () => void;
  onRetry: () => void;
  /** The member's distance unit, for activities' rows. */
  distanceUnit?: "mi" | "km";
  /** "Add activity" (§62): drawn only when given. */
  onAddActivity?: () => void;
  /** With no connection an activity cannot be added, and the button says so. */
  activityOffline?: boolean;
}) {
  const isToday = day.date === day.today;
  const past = day.date < day.today;
  const future = day.date > day.today;
  const header = (
    <div className="flex items-center justify-between gap-3 pt-2 pr-1 pl-4">
      <h2 className="py-2 text-body font-bold">{t.title}</h2>
      <AppLink
        link={links.training}
        className="transition-ff inline-flex min-h-touch items-center gap-1 rounded-sm px-3 text-subhead font-semibold no-underline"
      >
        {t.place}
        <ChevronRight aria-hidden="true" size={18} />
      </AppLink>
    </div>
  );

  const workoutRows = day.workouts.map((workout) => ({
    key: workout.startedAt ?? "",
    row: (
      <li key={workout.id}>
        <AppLink
          link={workout.link}
          className="transition-ff flex min-h-touch items-center gap-3 py-3 text-ink no-underline"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-body">
              {workout.durationS === null
                ? workout.name
                : workout.result
                  ? t.timedRow(
                      workout.name,
                      lengthText(workout.durationS),
                      resultLine(workout.result),
                    )
                  : t.row(workout.name, lengthText(workout.durationS), workout.setsDone)}
            </span>
            <SyncLine sync={workout.sync} compact />
          </span>
          <ChevronRight aria-hidden="true" size={20} className="flex-none text-ink-secondary" />
        </AppLink>
      </li>
    ),
  }));
  const activityRows = (day.activities ?? []).map((activity) => ({
    key: activity.startedAt,
    row: (
      <li key={activity.id}>
        <CardRow
          link={activity.link}
          line={rowText(activity.name, activity.distanceM, activity.movingS, distanceUnit)}
        />
      </li>
    ),
  }));
  const rows = [...workoutRows, ...activityRows]
    .sort((x, y) => (x.key < y.key ? -1 : x.key > y.key ? 1 : 0))
    .map((item) => item.row);
  if (isToday && day.toReview && day.toReview.count > 0) {
    rows.push(
      <li key="review">
        <CardRow
          link={day.toReview.link}
          icon={<FileClock aria-hidden="true" size={20} className="text-accent" />}
          line={a.toReview(day.toReview.count)}
          under={
            day.toReview.reading ? (
              <span className="block text-footnote text-ink-secondary">{a.reading}</span>
            ) : undefined
          }
        />
      </li>,
    );
  }
  if (day.session) {
    const session = day.session;
    rows.push(
      <li key="session">
        <CardRow
          link={session.link}
          icon={
            session.done ? (
              <Check aria-hidden="true" size={20} className="text-accent" />
            ) : undefined
          }
          line={a.session(session.program, session.week, session.session)}
          under={
            <span className="block text-footnote text-ink-secondary">
              {session.done
                ? session.doneBy
                  ? a.sessionDoneBy(session.doneBy)
                  : a.sessionDone
                : a.sessionLength(session.minutes)}
            </span>
          }
        />
      </li>,
    );
  }

  const action = (() => {
    if (day.open && isToday) {
      const minutes = minutesGone(day.open.startedAt, now);
      return (
        <div className="flex items-center gap-3 py-3">
          <span className="min-w-0 flex-1">
            <span className="block text-body font-semibold">{day.open.name}</span>
            <span className="block text-footnote text-ink-secondary">
              {t.going(strings.workout.length(Math.floor(minutes / 60), minutes % 60))}
            </span>
          </span>
          <AppLink
            link={day.open.link}
            className="transition-ff inline-flex min-h-touch items-center rounded-sm bg-accent px-4 font-semibold text-on-accent no-underline"
          >
            {t.resume}
          </AppLink>
        </div>
      );
    }
    if (isToday && day.planned) {
      return (
        <div className="flex items-center gap-3 py-3">
          <span className="min-w-0 flex-1">
            <span className="block text-body font-semibold">{day.planned}</span>
            <span className="block text-footnote text-ink-secondary">{t.fromPlan}</span>
          </span>
          <Button onClick={onStart}>{t.start}</Button>
        </div>
      );
    }
    if (isToday) {
      return (
        <Button variant="plain" full className="justify-start px-0" onClick={onStart}>
          {t.startWorkout}
        </Button>
      );
    }
    if (future) {
      return day.planned ? (
        <p className="py-3 text-subhead">
          <span className="font-semibold">{day.planned}</span>
          <span className="text-ink-secondary"> · {t.planned}</span>
        </p>
      ) : null;
    }
    if (past && day.workouts.length === 0) {
      return (
        <Button variant="plain" full className="justify-start px-0" onClick={onAdd}>
          {t.add}
        </Button>
      );
    }
    return null;
  })();

  const addActivity =
    onAddActivity && !future ? (
      <div>
        <Button
          variant="plain"
          full
          className="justify-start px-0"
          disabled={activityOffline}
          onClick={onAddActivity}
        >
          {a.addActivity}
        </Button>
        {activityOffline ? (
          <p className="pb-2 text-footnote text-ink-secondary">{a.needsConnection}</p>
        ) : null}
      </div>
    ) : null;

  const body = [
    ...rows,
    ...(action ? [<li key="action">{action}</li>] : []),
    ...(addActivity ? [<li key="add-activity">{addActivity}</li>] : []),
  ];

  return (
    <Card flush>
      {header}
      {day.failed ? (
        <div role="alert" className="flex items-start gap-3 px-4 pb-2">
          <TriangleAlert aria-hidden="true" size={20} className="mt-0.5 flex-none text-warn" />
          <div className="min-w-0 flex-1">
            <p className="text-subhead font-semibold">{t.failed}</p>
            <Button variant="plain" className="px-0" onClick={onRetry}>
              {strings.common.tryAgain}
            </Button>
          </div>
        </div>
      ) : null}
      {body.length > 0 ? <Rows>{body}</Rows> : <div className="pb-2" />}
    </Card>
  );
}
