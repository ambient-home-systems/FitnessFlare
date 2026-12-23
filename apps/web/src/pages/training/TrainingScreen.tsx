import {
  CalendarDays,
  ChevronRight,
  CloudUpload,
  Dumbbell,
  FileClock,
  Footprints,
  Gauge,
  History,
  ListChecks,
  Play,
  Route,
  Settings2,
  Timer,
} from "lucide-react";
import type { ReactNode } from "react";
import { strings } from "../../strings";
import { AppLink, type Target } from "../../ui/AppLink";
import { BUTTON_BASE, BUTTON_VARIANTS } from "../../ui/Button";
import { Card, Rows } from "../../ui/Card";

const t = strings.training.place;

function Row({
  target,
  icon,
  label,
  detail,
}: {
  target: Target;
  icon: ReactNode;
  label: string;
  detail?: string;
}) {
  return (
    <li>
      <AppLink
        link={target}
        className="transition-ff flex min-h-touch items-center gap-3 py-2 text-ink no-underline"
      >
        <span className="flex-none text-accent">{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-body">{label}</span>
          {detail ? <span className="block text-footnote text-ink-secondary">{detail}</span> : null}
        </span>
        <ChevronRight aria-hidden="true" size={20} className="flex-none text-ink-secondary" />
      </AppLink>
    </li>
  );
}

/**
 * The Training place (feature spec §39): "Start a workout", or "Resume" when
 * one is open; the workouts kept on this phone and waiting to be sent, when
 * there are any; then the rows to the rest of Training. Starting and resuming
 * work with no connection.
 */
export function TrainingScreen({
  open,
  planToday,
  waiting,
  links,
  toReview = null,
}: {
  /** The workout open on this phone: its name and the time gone, in words. */
  open: { name: string; minutes: string; resume: Target } | null;
  /** The plan's routine for today, when there is one and it has not been done. */
  planToday: { name: string; start: Target } | null;
  /** Workouts kept on this phone and not sent yet. */
  waiting: number;
  links: {
    start: Target;
    waiting: Target;
    routines: Target;
    plan: Target;
    history: Target;
    exercises: Target;
    timers: Target;
    settings: Target;
    /** Programs and Fitness tests (§61, T3.22): drawn only when given, until 3B is connected. */
    programs?: Target;
    tests?: Target;
    /** Shoes (3B, feature spec §61): drawn only when given. */
    shoes?: Target;
  };
  /** Files waiting for review (3B, §61): a row when there are any. */
  toReview?: { count: number; target: Target } | null;
}) {
  const icon = (Icon: typeof Play) => <Icon aria-hidden="true" size={22} />;
  return (
    <>
      {open ? (
        <Card>
          <p className="text-body font-semibold">{t.open(open.name, open.minutes)}</p>
          <AppLink
            link={open.resume}
            className={`${BUTTON_BASE} ${BUTTON_VARIANTS.primary} mt-3 w-full`}
          >
            <Play aria-hidden="true" size={20} />
            {t.resume}
          </AppLink>
        </Card>
      ) : (
        <Card>
          {planToday ? (
            <p className="mb-3 text-body font-semibold">{t.planToday(planToday.name)}</p>
          ) : null}
          <AppLink
            link={planToday ? planToday.start : links.start}
            className={`${BUTTON_BASE} ${BUTTON_VARIANTS.primary} w-full`}
          >
            <Play aria-hidden="true" size={20} />
            {planToday ? strings.training.routine.start : t.start}
          </AppLink>
          {planToday ? (
            <AppLink
              link={links.start}
              className={`${BUTTON_BASE} ${BUTTON_VARIANTS.plain} mt-2 w-full`}
            >
              {t.start}
            </AppLink>
          ) : null}
        </Card>
      )}
      {waiting > 0 ? (
        <Card flush>
          <Rows>
            <Row target={links.waiting} icon={icon(CloudUpload)} label={t.waiting(waiting)} />
          </Rows>
        </Card>
      ) : null}
      {toReview && toReview.count > 0 ? (
        <Card flush>
          <Rows>
            <Row
              target={toReview.target}
              icon={icon(FileClock)}
              label={strings.activities.today.toReview(toReview.count)}
            />
          </Rows>
        </Card>
      ) : null}
      <Card flush label={strings.training.place.title}>
        <Rows>
          <Row target={links.routines} icon={icon(ListChecks)} label={t.rows.routines} />
          <Row target={links.plan} icon={icon(CalendarDays)} label={t.rows.plan} />
          <Row target={links.history} icon={icon(History)} label={t.rows.history} />
          <Row target={links.exercises} icon={icon(Dumbbell)} label={t.rows.exercises} />
          <Row target={links.timers} icon={icon(Timer)} label={t.rows.timers} />
          {links.programs ? (
            <Row target={links.programs} icon={icon(Route)} label={t.rows.programs} />
          ) : null}
          {links.shoes ? (
            <Row
              target={links.shoes}
              icon={icon(Footprints)}
              label={strings.activities.shoes.row}
            />
          ) : null}
          {links.tests ? (
            <Row target={links.tests} icon={icon(Gauge)} label={t.rows.tests} />
          ) : null}
          <Row target={links.settings} icon={icon(Settings2)} label={t.rows.settings} />
        </Rows>
      </Card>
    </>
  );
}
