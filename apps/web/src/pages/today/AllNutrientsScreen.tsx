import { strings } from "../../strings";
import { Card, Rows, SectionTitle } from "../../ui/Card";
import { ScreenProblem } from "../../ui/ScreenProblem";
import { Skeleton } from "../../ui/Skeleton";
import { NutrientRow } from "./NutrientRow";
import { dayAmounts, entryCount } from "./reading";
import type { NutrientSetting, TodayDay } from "./types";

const t = strings.today;

type Group = NutrientSetting["group"];

/** The groups in the order the list shows them; energy sits with the macros. */
const GROUP_ORDER: Group[] = ["macro", "fat", "carb", "mineral", "vitamin", "other", "custom"];
const groupOf = (setting: NutrientSetting): Group =>
  setting.group === "energy" ? "macro" : setting.group;

/**
 * Every nutrient for the day (feature spec §3.7), the member's own included,
 * in their settings order, each with its amount and goal. Opened from
 * Today's nutrients card.
 */
export function AllNutrientsScreen({
  day,
  onRetry,
}: {
  day: TodayDay | "loading" | "failed";
  onRetry: () => void;
}) {
  if (day === "loading") {
    return (
      <Card>
        <p className="sr-only">{strings.common.loading}</p>
        <div aria-hidden="true" className="flex flex-col gap-5">
          {[0, 1, 2, 3, 4].map((n) => (
            <Skeleton key={n} className="h-4 w-full" />
          ))}
        </div>
      </Card>
    );
  }
  if (day === "failed") {
    return <ScreenProblem title={t.loadFailed.title} body={t.loadFailed.body} onRetry={onRetry} />;
  }
  const eaten = dayAmounts(day.meals);
  const empty = entryCount(day.meals) === 0;
  return (
    <>
      <p className="px-1 text-subhead text-ink-secondary">{t.longDay(day.date)}</p>
      {empty ? (
        <Card>
          <p className="text-subhead text-ink-secondary">{t.nutrients.noEntries}</p>
        </Card>
      ) : null}
      {GROUP_ORDER.map((group) => {
        const list = day.nutrients.filter((setting) => groupOf(setting) === group);
        if (list.length === 0) return null;
        const id = `nutrients-${group}`;
        return (
          <section key={group} aria-labelledby={id} className="flex flex-col gap-3">
            <SectionTitle id={id}>{t.nutrients.groups[group]}</SectionTitle>
            <Card flush>
              <Rows>
                {list.map((setting) => (
                  <li key={setting.key}>
                    <NutrientRow
                      setting={setting}
                      eaten={eaten}
                      goals={day.target === null ? day.goals : { ...day.goals, energy: day.target }}
                      energy={day.units.energy}
                      empty={empty}
                    />
                  </li>
                ))}
              </Rows>
            </Card>
          </section>
        );
      })}
    </>
  );
}
