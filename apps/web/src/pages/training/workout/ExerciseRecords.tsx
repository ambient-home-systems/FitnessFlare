import type { LocalDate } from "@fitnessflare/schema";
import { ChevronRight } from "lucide-react";
import { strings } from "../../../strings";
import { AppLink, type Target } from "../../../ui/AppLink";
import { Card, Rows } from "../../../ui/Card";
import { ScreenProblem } from "../../../ui/ScreenProblem";
import { Skeleton } from "../../../ui/Skeleton";
import {
  addedText,
  clockText,
  distanceText,
  estimateText,
  liftText,
  setText,
  volumeText,
} from "./format";
import type { ExerciseHistory, HeldRecord, TrainingUnits } from "./types";

const t = strings.workout.exerciseHistory;

/** A record's value in the member's units. */
function recordValue(record: HeldRecord, units: TrainingUnits): string {
  switch (record.kind) {
    case "heaviest":
      return liftText(record.value, units.weight);
    // An estimate is shown whole, and volume too (§47), as the workout's summary shows it.
    case "one_rep":
      return estimateText(record.value, units.weight);
    case "workout_volume":
      return volumeText(record.value, units.weight);
    case "most_added":
    case "least_assistance":
      return addedText(record.value, units.weight);
    case "reps":
    case "workout_reps":
      return t.reps(record.value);
    case "longest_time":
      return clockText(record.value);
    case "longest_distance":
      return distanceText(record.value, units.distance);
  }
}

/**
 * An exercise's records and history (§47, §48), the part the exercise
 * screen holds between the member's settings and its actions. Each record
 * names the day it was made and opens that workout. Records are worked out
 * when read, so nothing here can go stale. The member's own history only.
 */
export function ExerciseRecords({
  history,
  units,
  tested,
  onRetry = () => undefined,
}: {
  history: ExerciseHistory | "loading" | "failed" | "offline";
  /** Asks again after a failure. */
  onRetry?: () => void;
  units: TrainingUnits;
  /**
   * The latest tested one-rep maximum (feature spec §69, T3.22): shown beside
   * the estimate, never one of the sets, and opening the test.
   */
  tested?: { kg: number; day: LocalDate; link: Target };
}) {
  if (history === "loading") {
    return (
      <Card>
        <span className="sr-only">{strings.common.loading}</span>
        <Skeleton className="h-5 w-1/3" />
        <Skeleton className="mt-3 h-4 w-2/3" />
        <Skeleton className="mt-2 h-4 w-1/2" />
      </Card>
    );
  }
  if (history === "failed") {
    return <ScreenProblem title={t.failed} body={t.failedBody} onRetry={onRetry} />;
  }
  if (history === "offline") {
    return (
      <Card>
        <h2 className="text-body font-bold">{t.records}</h2>
        <p className="mt-1 text-subhead text-ink-secondary">{t.offline}</p>
      </Card>
    );
  }

  const weighted = history.records === "weighted_reps";
  return (
    <>
      <Card flush>
        <h2 className="px-4 pt-4 text-body font-bold">{t.records}</h2>
        {history.held.length === 0 ? (
          <p className="px-4 pt-1 pb-4 text-subhead text-ink-secondary">{t.none}</p>
        ) : (
          <Rows>
            {history.held.map((record) => (
              <li key={record.kind}>
                <AppLink
                  link={record.link}
                  className="transition-ff flex min-h-touch items-center gap-3 py-3 text-ink no-underline"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-body">
                      {record.kind === "one_rep"
                        ? t.kind.one_rep(t.formula[history.formula])
                        : t.kind[record.kind]}
                    </span>
                    <span className="block text-footnote text-ink-secondary">
                      {strings.today.shortDay(record.date)}
                    </span>
                  </span>
                  <span className="text-body font-semibold tabular-nums">
                    {recordValue(record, units)}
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
        )}
        {history.records === "weight_reps" && history.held.length > 0 ? (
          <p className="px-4 pb-3 text-footnote text-ink-secondary">{t.estimateLine}</p>
        ) : null}
        {tested ? (
          <div className="border-t border-rule px-4 pb-3">
            <AppLink
              link={tested.link}
              className="transition-ff flex min-h-touch items-center gap-3 text-ink no-underline"
            >
              <span className="min-w-0 flex-1 text-body">
                {strings.fitnessTests.tested(
                  liftText(tested.kg, units.weight),
                  strings.today.shortDay(tested.day),
                )}
              </span>
              <ChevronRight aria-hidden="true" size={20} className="flex-none text-ink-secondary" />
            </AppLink>
            <p className="text-footnote text-ink-secondary">{strings.fitnessTests.testedHint}</p>
          </div>
        ) : null}
      </Card>

      {history.repsAtWeight.length > 0 ? (
        <Card>
          <table className="w-full text-subhead tabular-nums">
            <caption className="pb-2 text-left text-body font-bold">
              {weighted ? t.repsAtAdded : t.repsAtWeight}
            </caption>
            <thead>
              <tr className="text-footnote text-ink-secondary">
                <th scope="col" className="py-1 text-left font-normal">
                  {weighted ? t.added : t.weight}
                </th>
                <th scope="col" className="py-1 text-right font-normal">
                  {t.mostReps}
                </th>
                <th scope="col" className="py-1 text-right font-normal">
                  {t.day}
                </th>
              </tr>
            </thead>
            <tbody>
              {history.repsAtWeight.map((row) => (
                <tr key={row.weightKg} className="border-t border-rule">
                  <td className="py-2">
                    {weighted
                      ? addedText(row.weightKg, units.weight)
                      : liftText(row.weightKg, units.weight)}
                  </td>
                  <td className="py-2 text-right">{row.reps}</td>
                  <td className="py-2 text-right text-ink-secondary">
                    {strings.today.shortDay(row.date)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : null}

      <Card flush>
        <h2 className="px-4 pt-4 text-body font-bold">{t.history}</h2>
        {history.workouts.length === 0 ? (
          <p className="px-4 pt-1 pb-4 text-subhead text-ink-secondary">{t.noHistory}</p>
        ) : (
          <Rows>
            {history.workouts.map((workout) => (
              <li key={workout.id}>
                <AppLink
                  link={workout.link}
                  className="transition-ff flex min-h-touch items-center gap-3 py-3 text-ink no-underline"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-body">
                      {t.workoutLine(strings.today.shortDay(workout.date), workout.name)}
                    </span>
                    <span className="block text-footnote text-ink-secondary tabular-nums">
                      {strings.workout.setList(
                        workout.sets.map((set) =>
                          set.kind === "warmup" || set.kind === "drop"
                            ? t.markedSet(
                                strings.workout.set.mark[set.kind],
                                setText(set, history.records, units),
                              )
                            : setText(set, history.records, units),
                        ),
                      )}
                    </span>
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
        )}
      </Card>
    </>
  );
}
