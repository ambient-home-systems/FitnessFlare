import { ChevronRight, Plus } from "lucide-react";
import { strings } from "../../../strings";
import { AppLink } from "../../../ui/AppLink";
import { Button } from "../../../ui/Button";
import { Card, Rows, SectionTitle } from "../../../ui/Card";
import { ScreenProblem } from "../../../ui/ScreenProblem";
import { Skeleton } from "../../../ui/Skeleton";
import { resultLine } from "../TimerScreens";
import { lengthText, volumeText } from "./format";
import type { TrainingUnits, WorkoutSummary } from "./types";
import { SyncLine } from "./WorkoutParts";

const t = strings.workout.history;

/** What the list shows past the seven days the phone holds (§48). */
export type OlderState = "more" | "loading" | "needsConnection" | "end";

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
}: {
  workouts: WorkoutSummary[] | "failed";
  older: OlderState;
  units: TrainingUnits;
  onAdd: () => void;
  onRetry: () => void;
}) {
  if (workouts === "failed") {
    return <ScreenProblem title={t.failed} body={t.failedBody} onRetry={onRetry} />;
  }
  const days = [...new Set(workouts.map((workout) => workout.date))];
  return (
    <>
      <Button variant="secondary" full icon={<Plus aria-hidden="true" size={20} />} onClick={onAdd}>
        {t.add}
      </Button>
      {workouts.length === 0 ? (
        <Card>
          <p className="text-subhead text-ink-secondary">{t.empty}</p>
        </Card>
      ) : null}
      {days.map((date) => (
        <section key={date} aria-label={strings.today.longDay(date)}>
          <SectionTitle>{strings.today.longDay(date)}</SectionTitle>
          <Card flush className="mt-2">
            <Rows>
              {workouts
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
