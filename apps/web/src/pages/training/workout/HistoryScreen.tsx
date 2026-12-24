import { ChevronRight, Plus } from "lucide-react";
import { useState } from "react";
import { strings } from "../../../strings";
import { AppLink } from "../../../ui/AppLink";
import { Button } from "../../../ui/Button";
import { Card, Rows, SectionTitle } from "../../../ui/Card";
import { ScreenProblem } from "../../../ui/ScreenProblem";
import { Segmented } from "../../../ui/Segmented";
import { Skeleton } from "../../../ui/Skeleton";
import { fileLine } from "../activities/AddActivitySheet";
import { clockText, distanceText, paceText } from "../activities/format";
import type { ActivitySummary, PendingFile } from "../activities/types";
import { resultLine } from "../TimerScreens";
import { lengthText, volumeText } from "./format";
import type { TrainingUnits, WorkoutSummary } from "./types";
import { SyncLine } from "./WorkoutParts";

const t = strings.workout.history;

/** What the list shows past the seven days the phone holds (§48). */
export type OlderState = "more" | "loading" | "needsConnection" | "end";

/** Which of the two kinds History lists (3B, feature spec §62). */
export type HistoryFilter = "all" | "workouts" | "activities";

const a = strings.activities;

/** An activity's row in History: its sport, distance, time and pace or speed (§62). */
function ActivityRow({ activity, unit }: { activity: ActivitySummary; unit: "mi" | "km" }) {
  return (
    <li>
      <AppLink
        link={activity.link}
        className="transition-ff flex min-h-touch items-center gap-3 py-3 text-ink no-underline"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-body font-semibold">{activity.name}</span>
          <span className="block text-footnote text-ink-secondary">
            {a.historyLine(
              activity.distanceM === null ? null : distanceText(activity.distanceM, unit),
              clockText(activity.movingS),
              paceText(activity.sport, activity.distanceM, activity.movingS, unit),
            )}
          </span>
        </span>
        <ChevronRight aria-hidden="true" size={20} className="flex-none text-ink-secondary" />
      </AppLink>
    </li>
  );
}

/**
 * History (§48): the member's workouts by day, the newest first, each with
 * its name, length, sets and volume. The last seven days are on the phone;
 * older ones load a month at a time as the list is scrolled.
 */
export function WorkoutHistoryScreen({
  workouts,
  older,
  units,
  onAdd,
  onRetry,
  activities,
  toReview = [],
  expired = false,
  firstFilter = "all",
  onAddActivity,
}: {
  workouts: WorkoutSummary[] | "failed";
  older: OlderState;
  units: TrainingUnits;
  onAdd: () => void;
  onRetry: () => void;
  /** Activities, listed with the workouts (3B): the choices All, Workouts, Activities show only when given. */
  activities?: ActivitySummary[];
  /** Files waiting for review, listed first. */
  toReview?: PendingFile[];
  /** A file left unreviewed for seven days was removed: said once. */
  expired?: boolean;
  /** The choice the list opens on, for the mock harness. */
  firstFilter?: HistoryFilter;
  /** "Add an activity" beside "Add a past workout" (T3.24, feature spec §62): drawn only when given. */
  onAddActivity?: () => void;
}) {
  const [filter, setFilter] = useState<HistoryFilter>(firstFilter);
  if (workouts === "failed") {
    return <ScreenProblem title={t.failed} body={t.failedBody} onRetry={onRetry} />;
  }
  const shownWorkouts = filter === "activities" ? [] : workouts;
  const shownActivities = filter === "workouts" ? [] : (activities ?? []);
  const days = [...new Set([...shownWorkouts, ...shownActivities].map((item) => item.date))].sort(
    (x, y) => (x < y ? 1 : x > y ? -1 : 0),
  );
  return (
    <>
      <Button variant="secondary" full icon={<Plus aria-hidden="true" size={20} />} onClick={onAdd}>
        {t.add}
      </Button>
      {onAddActivity ? (
        <Button
          variant="secondary"
          full
          icon={<Plus aria-hidden="true" size={20} />}
          onClick={onAddActivity}
        >
          {a.today.addActivity}
        </Button>
      ) : null}
      {activities ? (
        <Segmented
          label={a.history.filter}
          value={filter}
          options={(["all", "workouts", "activities"] as const).map((value) => ({
            value,
            label: a.history.filters[value],
          }))}
          onChange={setFilter}
        />
      ) : null}
      {expired ? (
        <p className="px-1 text-footnote text-ink-secondary">{a.history.expired}</p>
      ) : null}
      {toReview.length > 0 && filter !== "workouts" ? (
        <section aria-label={a.history.toReview}>
          <SectionTitle>{a.history.toReview}</SectionTitle>
          <Card flush className="mt-2">
            <Rows>
              {toReview.map((file) => (
                <li key={file.id}>
                  {file.state === "ready" || file.state === "duplicate" ? (
                    <AppLink
                      link={file.link}
                      className="transition-ff flex min-h-touch items-center gap-3 py-3 text-ink no-underline"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-body">{file.name}</span>
                        <span className="block text-footnote text-ink-secondary">
                          {fileLine(file)}
                        </span>
                      </span>
                      <ChevronRight
                        aria-hidden="true"
                        size={20}
                        className="flex-none text-ink-secondary"
                      />
                    </AppLink>
                  ) : (
                    <div className="flex min-h-touch flex-col justify-center py-3">
                      <span className="block truncate text-body">{file.name}</span>
                      <span className="block text-footnote text-ink-secondary">
                        {fileLine(file)}
                      </span>
                    </div>
                  )}
                </li>
              ))}
            </Rows>
          </Card>
        </section>
      ) : null}
      {shownWorkouts.length === 0 && shownActivities.length === 0 ? (
        <Card>
          <p className="text-subhead text-ink-secondary">
            {filter === "activities" ? a.history.emptyActivities : t.empty}
          </p>
        </Card>
      ) : null}
      {days.map((date) => (
        <section key={date} aria-label={strings.today.longDay(date)}>
          <SectionTitle>{strings.today.longDay(date)}</SectionTitle>
          <Card flush className="mt-2">
            <Rows>
              {shownActivities
                .filter((activity) => activity.date === date)
                .map((activity) => (
                  <ActivityRow key={activity.id} activity={activity} unit={units.distance} />
                ))}
              {shownWorkouts
                .filter((workout) => workout.date === date)
                .map((workout) => (
                  <li key={workout.id}>
                    <AppLink
                      link={workout.link}
                      className="transition-ff flex min-h-touch items-center gap-3 py-3 text-ink no-underline"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-body font-semibold">{workout.name}</span>
                        <span className="block text-footnote text-ink-secondary">
                          {workout.durationS === null
                            ? t.open
                            : workout.result
                              ? t.timedLine(
                                  lengthText(workout.durationS),
                                  resultLine(workout.result),
                                )
                              : t.line(
                                  lengthText(workout.durationS),
                                  workout.setsDone,
                                  volumeText(workout.volumeKg, units.weight),
                                )}
                        </span>
                        <SyncLine sync={workout.sync} compact />
                      </span>
                      <ChevronRight
                        aria-hidden="true"
                        size={20}
                        className="flex-none text-ink-secondary"
                      />
                    </AppLink>
                  </li>
                ))}
            </Rows>
          </Card>
        </section>
      ))}
      {older === "loading" ? (
        <Card>
          <span className="sr-only">{strings.common.loading}</span>
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="mt-2 h-4 w-1/2" />
        </Card>
      ) : null}
      {older === "needsConnection" ? (
        <p className="px-1 text-footnote text-ink-secondary">{t.olderOffline}</p>
      ) : null}
    </>
  );
}
