import type { LocalDate } from "@fitnessflare/schema";
import { ChevronRight, Copy, Target as TargetIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { strings } from "../../strings";
import { AppLink, type Target } from "../../ui/AppLink";
import { Card, Rows } from "../../ui/Card";
import { ScreenProblem } from "../../ui/ScreenProblem";
import { Skeleton } from "../../ui/Skeleton";
import { BreakdownSheet } from "./BreakdownSheet";
import { CopyDaySheet, type CopyMeal, UndoBand } from "./DayParts";
import { EnergyCard } from "./EnergyCard";
import { type EntryChange, EntrySheet, type EntrySheetStatus } from "./EntrySheet";
import { settingFor, waterAmount } from "./format";
import { MealCard } from "./MealCard";
import { NutrientRow } from "./NutrientRow";
import { dayAmounts, dayName, entryCount, findEntry, mealOf, tense, waterButtons } from "./reading";
import type { DiaryEntry, TodayDay, WaterContainer } from "./types";
import { WaterCard } from "./WaterCard";
import { WaterAmountSheet, WaterEntriesSheet } from "./WaterSheets";

const t = strings.today;

/** Today's large title (feature spec §3.1): Today, Yesterday, Tomorrow, or the weekday. */
export function todayTitle(date: LocalDate, today: LocalDate): string {
  const name = dayName(date, today);
  return name === "weekday" ? t.weekday(date) : t.titles[name];
}

/** The sheet open over Today, and where it stands. */
export type TodaySheet =
  | { kind: "entry"; id: string; status: EntrySheetStatus; confirmDiscard?: boolean }
  | { kind: "water"; editing?: string; busy?: boolean }
  | { kind: "waterEntries" }
  | {
      kind: "copy";
      from: LocalDate;
      meals: CopyMeal[] | "loading";
      status: "ready" | "copying" | "failed";
    }
  | { kind: "breakdown" };

/** What the band at the foot offers to undo. */
export type TodayUndo =
  | { kind: "entry"; name: string }
  | { kind: "meal"; name: string }
  | { kind: "water"; ml: number }
  /** A Check-in row deleted from its sheet (§18.1): the words are Check-in's own. */
  | { kind: "checkIn"; message: string };

export type TodayLinks = {
  /** Add food, for a meal on this day. */
  addFood: (mealId: string) => Target;
  profile: Target;
  /** The goal editor, from today on. */
  goal: Target;
  /** The goal editor, for this one day. */
  dayGoal: Target;
  allNutrients: Target;
  /** The food an entry was logged from, when it still exists and the member can see it. */
  food: (entry: DiaryEntry) => Target | null;
  /** Goals, from the energy card's header, once Goals is under More (Phase 2, feature spec §19). */
  goals?: Target;
};

export type TodayActions = {
  onRetry: () => void;
  onOpenSheet: (sheet: TodaySheet) => void;
  onCloseSheet: () => void;
  onSaveEntry: (id: string, change: EntryChange) => void;
  onDeleteEntry: (id: string) => void;
  onDeleteMeal: (id: string) => void;
  onAddWater: (container: WaterContainer) => void;
  /** Another amount, in millilitres; with `editing`, a change to that entry. */
  onWaterAmount: (ml: number, editing?: string) => void;
  onDeleteWater: (id: string) => void;
  onCopyFrom: (date: LocalDate) => void;
  onCopy: (from: LocalDate, mealIds: string[]) => void;
  onUndo: () => void;
  /** The entry sheet asked to close with changes: keep the sheet. */
  onKeepEditing: () => void;
};

function TodayLoading() {
  return (
    <div aria-busy="true" className="flex flex-col gap-3">
      <p className="sr-only">{t.loading}</p>
      <Card>
        <div className="flex items-center gap-5">
          <Skeleton className="size-[132px] flex-none rounded-pill" />
          <div className="flex flex-1 flex-col gap-4">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-full" />
          </div>
        </div>
        <div className="mt-5 grid grid-cols-3 gap-4">
          <Skeleton className="h-8" />
          <Skeleton className="h-8" />
          <Skeleton className="h-8" />
        </div>
      </Card>
      {[0, 1].map((n) => (
        <Card key={n}>
          <Skeleton className="h-5 w-40" />
          <Skeleton className="mt-5 h-4 w-3/4" />
          <Skeleton className="mt-4 h-4 w-1/2" />
        </Card>
      ))}
    </div>
  );
}

/**
 * Today (feature spec §3): what is left of the day, then what has been
 * logged. From the top: the energy card, a card per meal type, water,
 * nutrients, and the day's actions; and the sheet open over them.
 *
 * Given everything as props: its page feeds it the day view, and the mock
 * harness feeds it fixtures in each state. The title and the date stepper
 * belong to the shell around it.
 */
export function TodayScreen({
  day,
  offline,
  sheet,
  undo,
  openMeals = [],
  checkIn,
  training,
  food = true,
  links,
  actions,
}: {
  day: TodayDay | "loading" | "failed";
  offline: boolean;
  sheet: TodaySheet | null;
  undo: TodayUndo | null;
  /** Logged meals shown open when the screen is drawn. */
  openMeals?: string[];
  /** Check-in (Phase 2, feature spec §20), drawn under Water and above Nutrients. */
  checkIn?: ReactNode;
  /** Training (Phase 3, feature spec §40), drawn under the meal cards and above Water. */
  training?: ReactNode;
  /**
   * False for a member who does not track food (T3.12, feature spec §39):
   * no energy card, meals or nutrients; Training, Water and Check-in stay.
   * Connected since the owner approved the mock screens (22 Dec 2026).
   */
  food?: boolean;
  links: TodayLinks;
  actions: TodayActions;
}) {
  const [open, setOpen] = useState(openMeals);

  if (day === "loading") {
    return <TodayLoading />;
  }
  if (day === "failed") {
    return (
      <ScreenProblem
        title={t.loadFailed.title}
        body={t.loadFailed.body}
        onRetry={actions.onRetry}
      />
    );
  }

  const eaten = dayAmounts(day.meals);
  const empty = entryCount(day.meals) === 0;
  const when = tense(day.date, day.today);
  const waterMl = day.water.entries.reduce((sum, entry) => sum + entry.amountMl, 0);
  const shown = day.shown
    .map((key) => settingFor(day.nutrients, key))
    .filter((setting) => setting !== undefined);
  const entry = sheet?.kind === "entry" ? findEntry(day.meals, sheet.id) : undefined;
  const editingWater =
    sheet?.kind === "water" && sheet.editing
      ? day.water.entries.find((w) => w.id === sheet.editing)
      : undefined;

  const undoBand = undo ? (
    <UndoBand
      message={
        undo.kind === "checkIn"
          ? undo.message
          : undo.kind === "water"
            ? t.undo.water(waterAmount(undo.ml, day.units.water))
            : undo.kind === "meal"
              ? t.undo.meal(undo.name)
              : t.undo.entry(undo.name)
      }
      onUndo={actions.onUndo}
    />
  ) : null;

  if (!food) {
    return (
      <>
        {training}
        <WaterCard
          entries={day.water.entries}
          goalMl={day.water.goalMl}
          containers={day.water.containers}
          unit={day.units.water}
          offline={offline}
          onAdd={actions.onAddWater}
          onOther={() => actions.onOpenSheet({ kind: "water" })}
          onEntries={() => actions.onOpenSheet({ kind: "waterEntries" })}
        />
        {checkIn}
        {sheet?.kind === "water" ? (
          <WaterAmountSheet
            unit={day.units.water}
            more={waterButtons(day.water.containers, day.units.water).more}
            editing={editingWater?.amountMl}
            busy={sheet.busy ?? false}
            offline={offline}
            onAdd={(ml) => actions.onWaterAmount(ml, sheet.editing)}
            onAddContainer={actions.onAddWater}
            onClose={actions.onCloseSheet}
          />
        ) : null}
        {sheet?.kind === "waterEntries" ? (
          <WaterEntriesSheet
            entries={day.water.entries}
            unit={day.units.water}
            timeZone={day.timeZone}
            offline={offline}
            onChange={(id) => actions.onOpenSheet({ kind: "water", editing: id })}
            onDelete={actions.onDeleteWater}
            onClose={actions.onCloseSheet}
          />
        ) : null}
        {undoBand}
      </>
    );
  }

  return (
    <>
      <EnergyCard
        eaten={eaten}
        waterMl={waterMl}
        target={day.target}
        goals={day.goals}
        units={day.units}
        nutrients={day.nutrients}
        coach={empty ? null : day.coach}
        tense={when}
        links={{ profile: links.profile, goal: links.goal, goals: links.goals }}
        onGoal={day.breakdown ? () => actions.onOpenSheet({ kind: "breakdown" }) : undefined}
        exerciseKcal={
          day.breakdown?.source.kind === "calculated"
            ? day.breakdown.exercise?.addedKcal
            : undefined
        }
      />

      {day.meals.map((meal) => (
        <MealCard
          key={meal.id}
          meal={meal}
          unit={day.units.energy}
          addFood={links.addFood(meal.id)}
          open={open}
          onToggle={(id) =>
            setOpen((now) => (now.includes(id) ? now.filter((x) => x !== id) : [...now, id]))
          }
          onOpenEntry={(id) => actions.onOpenSheet({ kind: "entry", id, status: "ready" })}
          onDeleteMeal={actions.onDeleteMeal}
        />
      ))}

      {training}

      <WaterCard
        entries={day.water.entries}
        goalMl={day.water.goalMl}
        containers={day.water.containers}
        unit={day.units.water}
        offline={offline}
        onAdd={actions.onAddWater}
        onOther={() => actions.onOpenSheet({ kind: "water" })}
        onEntries={() => actions.onOpenSheet({ kind: "waterEntries" })}
      />

      {checkIn}

      <Card flush>
        <h2 className="px-4 pt-4 text-body font-bold">{t.nutrients.title}</h2>
        <Rows>
          {shown.map((setting) => (
            <li key={setting.key}>
              <NutrientRow
                setting={setting}
                eaten={eaten}
                goals={day.goals}
                energy={day.units.energy}
                empty={empty}
              />
            </li>
          ))}
          <li>
            <AppLink
              link={links.allNutrients}
              className="transition-ff flex min-h-touch items-center justify-between gap-3 py-3 font-semibold no-underline"
            >
              <span>{t.nutrients.all}</span>
              <ChevronRight aria-hidden="true" size={20} className="text-ink-secondary" />
            </AppLink>
          </li>
        </Rows>
      </Card>

      <Card label={t.actions.title} flush>
        <Rows>
          <li>
            <button
              type="button"
              disabled={offline}
              aria-describedby={offline ? "copy-needs-connection" : undefined}
              onClick={() =>
                actions.onOpenSheet({
                  kind: "copy",
                  from: day.date,
                  meals: "loading",
                  status: "ready",
                })
              }
              className="transition-ff flex min-h-touch w-full items-center gap-3 py-3 text-left font-semibold text-accent disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Copy aria-hidden="true" size={20} />
              <span className="flex-1">{t.actions.copy}</span>
            </button>
            {offline ? (
              <p id="copy-needs-connection" className="-mt-1 pb-3 text-footnote text-ink-secondary">
                {t.actions.copyNeedsConnection}
              </p>
            ) : null}
          </li>
          <li>
            <AppLink
              link={links.dayGoal}
              className="transition-ff flex min-h-touch items-center gap-3 py-3 font-semibold no-underline"
            >
              <TargetIcon aria-hidden="true" size={20} />
              <span className="flex-1">{t.actions.goal}</span>
              <ChevronRight aria-hidden="true" size={20} className="text-ink-secondary" />
            </AppLink>
          </li>
        </Rows>
      </Card>

      {sheet?.kind === "entry" && entry ? (
        <EntrySheet
          key={`${entry.id}-${entry.version}`}
          entry={entry}
          mealId={mealOf(day.meals, entry.id)?.id ?? ""}
          meals={day.meals.map((meal) => ({ id: meal.id, name: meal.name }))}
          units={day.units}
          status={sheet.status}
          confirmDiscard={sheet.confirmDiscard}
          offline={offline}
          foodLink={links.food(entry)}
          onSave={(change) => actions.onSaveEntry(entry.id, change)}
          onDelete={() => actions.onDeleteEntry(entry.id)}
          onClose={actions.onCloseSheet}
          onAskDiscard={() => actions.onOpenSheet({ ...sheet, confirmDiscard: true })}
          onKeepEditing={actions.onKeepEditing}
        />
      ) : null}
      {sheet?.kind === "water" ? (
        <WaterAmountSheet
          unit={day.units.water}
          more={waterButtons(day.water.containers, day.units.water).more}
          editing={editingWater?.amountMl}
          busy={sheet.busy ?? false}
          offline={offline}
          onAdd={(ml) => actions.onWaterAmount(ml, sheet.editing)}
          onAddContainer={actions.onAddWater}
          onClose={actions.onCloseSheet}
        />
      ) : null}
      {sheet?.kind === "waterEntries" ? (
        <WaterEntriesSheet
          entries={day.water.entries}
          unit={day.units.water}
          timeZone={day.timeZone}
          offline={offline}
          onChange={(id) => actions.onOpenSheet({ kind: "water", editing: id })}
          onDelete={actions.onDeleteWater}
          onClose={actions.onCloseSheet}
        />
      ) : null}
      {sheet?.kind === "copy" ? (
        <CopyDaySheet
          from={sheet.from}
          meals={sheet.meals}
          unit={day.units.energy}
          status={sheet.status}
          offline={offline}
          onFrom={actions.onCopyFrom}
          onCopy={(ids) => actions.onCopy(sheet.from, ids)}
          onClose={actions.onCloseSheet}
        />
      ) : null}
      {sheet?.kind === "breakdown" && day.breakdown && day.target !== null ? (
        <BreakdownSheet
          breakdown={day.breakdown}
          target={day.target}
          units={day.units}
          onClose={actions.onCloseSheet}
        />
      ) : null}

      {undoBand}
    </>
  );
}

/** For the copy sheet: a day's meals as it lists them. */
export function copyMealsOf(day: TodayDay): CopyMeal[] {
  return day.meals
    .map((meal) => {
      const amounts = dayAmounts([meal]);
      return {
        id: meal.id,
        name: meal.name,
        entries: entryCount([meal]),
        energy: amounts.energy ?? 0,
      };
    })
    .filter((meal) => meal.entries > 0);
}
