import type { LocalDate } from "@fitnessflare/schema";
import {
  Apple,
  ChevronRight,
  Dumbbell,
  Footprints,
  Globe,
  Plus,
  ScanBarcode,
  Search,
  TriangleAlert,
} from "lucide-react";
import type { FormEvent, ReactNode } from "react";
import { strings } from "../../strings";
import { AppLink, type Target } from "../../ui/AppLink";
import { BUTTON_BASE, BUTTON_VARIANTS } from "../../ui/Button";
import { Card, Rows } from "../../ui/Card";
import { FIELD } from "../../ui/Field";
import { ScreenProblem } from "../../ui/ScreenProblem";
import { Segmented } from "../../ui/Segmented";
import { Select } from "../../ui/Select";
import { Skeleton } from "../../ui/Skeleton";
import type { TodayUnits } from "../today/types";
import { ChoiceRow, markName } from "./ChoiceRow";
import { LogSheet, type LogSheetStatus } from "./LogSheet";
import { MIN_SEARCH } from "./logging";
import type {
  Choice,
  FoodChoice,
  LogRequest,
  LogTarget,
  MealOption,
  Provider,
  ProviderAnswer,
} from "./types";

const t = strings.log;

export const LISTS = ["recent", "favourites", "meals"] as const;
export type ListName = (typeof LISTS)[number];

export const PROVIDERS: Provider[] = ["openFoodFacts", "usda"];

export type AddFoodLinks = {
  scan: Target;
  /** The food editor, with a name filled in when one was searched for. */
  newFood: (name?: string) => Target;
  /** A meal's own sheet (T1.4). */
  meal: (id: string) => Target;
};

/** Log's rows for Training (feature spec §39): a workout, and Foods in placement (b). */
function TrainingRows({
  workout,
  open,
  foods,
  activity,
}: {
  workout: Target;
  open: boolean;
  foods?: Target;
  /** "Activity", which opens the add sheet (3B, feature spec §61): drawn only when given. */
  activity?: Target;
}) {
  const w = strings.training.log;
  const row = (target: Target, icon: ReactNode, label: string, hint?: string) => (
    <li>
      <AppLink
        link={target}
        className="transition-ff flex min-h-touch items-center gap-3 py-2 text-ink no-underline"
      >
        <span className="flex-none text-accent">{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-body font-semibold">{label}</span>
          {hint ? <span className="block text-footnote text-ink-secondary">{hint}</span> : null}
        </span>
        <ChevronRight aria-hidden="true" size={20} className="flex-none text-ink-secondary" />
      </AppLink>
    </li>
  );
  return (
    <Card flush>
      <Rows>
        {row(
          workout,
          <Dumbbell aria-hidden="true" size={22} />,
          open ? w.resume : w.workout,
          open ? undefined : w.workoutHint,
        )}
        {activity
          ? row(
              activity,
              <Footprints aria-hidden="true" size={22} />,
              strings.activities.log.activity,
              strings.activities.log.activityHint,
            )
          : null}
        {foods ? row(foods, <Apple aria-hidden="true" size={22} />, w.foods, w.foodsHint) : null}
      </Rows>
    </Card>
  );
}

export type AddFoodActions = {
  onTarget: (target: LogTarget) => void;
  onQuery: (query: string) => void;
  onList: (list: ListName) => void;
  onSearchOnline: () => void;
  onRetryProvider: (provider: Provider) => void;
  onRetryLists: () => void;
  onPick: (choice: FoodChoice) => void;
  onLog: (request: LogRequest) => void;
  onSave: () => void;
  onStar: () => void;
  onCloseSheet: () => void;
};

function ListLoading() {
  return (
    <Card>
      <p className="sr-only">{strings.common.loading}</p>
      <div aria-hidden="true" className="flex flex-col gap-5">
        {[0, 1, 2, 3].map((n) => (
          <div key={n}>
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="mt-2 h-3 w-1/3" />
          </div>
        ))}
      </div>
    </Card>
  );
}

/** One provider's section of an online search: asking, down, nothing, or its foods. */
function ProviderSection({
  provider,
  answer,
  query,
  units,
  links,
  onPick,
  onRetry,
}: {
  provider: Provider;
  answer: ProviderAnswer;
  query: string;
  units: TodayUnits;
  links: AddFoodLinks;
  onPick: (choice: Choice) => void;
  onRetry: () => void;
}) {
  const name = markName(provider);
  const headingId = `provider-${provider}`;
  return (
    <section aria-labelledby={headingId} aria-busy={answer === "loading"}>
      <h2 id={headingId} className="px-1 pt-3 pb-2 text-subhead font-semibold text-ink-secondary">
        {t.results.source(name)}
      </h2>
      <Card flush>
        {answer === "loading" ? (
          <p className="p-4 text-subhead text-ink-secondary">{t.results.providerLoading(name)}</p>
        ) : answer === "failed" ? (
          <div role="status" className="flex flex-wrap items-center gap-3 p-4">
            <TriangleAlert aria-hidden="true" size={20} className="flex-none text-warn" />
            <p className="min-w-0 flex-1 basis-48 text-subhead">{t.results.providerDown(name)}</p>
            <button
              type="button"
              onClick={onRetry}
              className="transition-ff inline-flex min-h-touch items-center rounded-sm px-3 font-semibold text-accent hover:bg-surface-sunk"
            >
              {t.results.tryAgain}
            </button>
          </div>
        ) : answer.length === 0 ? (
          <p className="p-4 text-subhead text-ink-secondary">
            {t.results.providerNone(name, query)}
          </p>
        ) : (
          <Rows>
            {answer.map((choice) => (
              <li key={choice.id}>
                <ChoiceRow
                  choice={choice}
                  unit={units.energy}
                  onPick={onPick}
                  mealLink={links.meal}
                />
              </li>
            ))}
          </Rows>
        )}
      </Card>
    </section>
  );
}

/**
 * Add food (feature spec §4): where it will be logged, the search with Scan
 * beside it, and Recent, Favourites and Meals until something is typed. From
 * two characters the library is searched; online providers are asked only
 * when the member says so. Pressing a food opens the log sheet over it.
 *
 * Given everything as props: its page asks the library and the providers,
 * and the mock harness hands it fixtures.
 */
export function AddFoodScreen({
  meals,
  target,
  query,
  list,
  lists,
  library,
  online,
  offline,
  units,
  links,
  sheet,
  actions,
  training,
  foodOff,
}: {
  meals: MealOption[];
  target: LogTarget;
  query: string;
  list: ListName;
  lists: Record<ListName, Choice[] | "loading" | "failed">;
  /** The library's answer for the query; null when fewer than two characters are typed. */
  library: Choice[] | "loading" | null;
  /** Each provider's answer; null until the member asks online. */
  online: Record<Provider, ProviderAnswer> | null;
  offline: boolean;
  units: TodayUnits;
  links: AddFoodLinks;
  sheet: { choice: FoodChoice; status: LogSheetStatus } | null;
  actions: AddFoodActions;
  /**
   * Phase 3 (feature spec §39): "Workout" above the search, or "Resume
   * workout" while one is open; and in placement (b) of decision 4, Foods,
   * whose tab Training takes. Drawn on the mock screens until connected.
   */
  training?: { workout: Target; open: boolean; foods?: Target; activity?: Target };
  /**
   * For a member who does not track food (T3.12, feature spec §39): Log holds
   * the Workout row and a line saying where to turn food on, and nothing else.
   * Connected since the owner approved the mock screens (22 Dec 2026).
   */
  foodOff?: { settings: Target };
}) {
  if (foodOff) {
    return (
      <>
        {training ? <TrainingRows {...training} /> : null}
        <Card>
          <p className="text-body font-semibold">{strings.training.log.foodOff.title}</p>
          <p className="mt-1 text-footnote text-ink-secondary">
            {strings.training.log.foodOff.body}
          </p>
          <AppLink
            link={foodOff.settings}
            className="transition-ff mt-2 flex min-h-touch items-center font-semibold text-accent no-underline"
          >
            {strings.training.log.foodOff.turnOn}
          </AppLink>
        </Card>
      </>
    );
  }
  const searching = query.trim().length >= MIN_SEARCH;
  const shown = lists[list];
  const pick = (choice: Choice) => {
    if (choice.kind === "food") actions.onPick(choice);
  };
  const askOnline = (event?: FormEvent) => {
    event?.preventDefault();
    if (searching && !offline && online === null) actions.onSearchOnline();
  };
  const allAnswered =
    library !== null &&
    library !== "loading" &&
    online !== null &&
    PROVIDERS.every((p) => online[p] !== "loading");
  const nothing =
    allAnswered &&
    library.length === 0 &&
    PROVIDERS.every((p) => online?.[p] === "failed" || online?.[p]?.length === 0);

  return (
    <>
      {training ? <TrainingRows {...training} /> : null}
      <Card label={t.target.label}>
        <div className="grid grid-cols-2 gap-3">
          <Select
            label={t.target.meal}
            value={target.mealId}
            onChange={(mealId) => actions.onTarget({ ...target, mealId })}
            options={meals.map((m) => ({ value: m.id, label: m.name }))}
          />
          <div>
            <label htmlFor="add-food-day" className="mb-1 block text-subhead font-semibold">
              {t.target.day}
            </label>
            <input
              id="add-food-day"
              type="date"
              value={target.date}
              onChange={(event) => {
                if (event.target.value) {
                  actions.onTarget({ ...target, date: event.target.value as LocalDate });
                }
              }}
              className={FIELD}
            />
          </div>
        </div>
      </Card>

      <form onSubmit={askOnline} className="flex items-end gap-2">
        <div className="relative min-w-0 flex-1">
          <label htmlFor="add-food-search" className="sr-only">
            {t.search.label}
          </label>
          <Search
            aria-hidden="true"
            size={20}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-secondary"
          />
          <input
            id="add-food-search"
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            value={query}
            placeholder={t.search.label}
            onChange={(event) => actions.onQuery(event.target.value)}
            className={`${FIELD} pl-10`}
          />
        </div>
        <AppLink
          link={links.scan}
          aria-label={t.search.scanLabel}
          className={`${BUTTON_BASE} ${BUTTON_VARIANTS.secondary} flex-none`}
        >
          <ScanBarcode aria-hidden="true" size={20} />
          <span aria-hidden="true">{t.search.scan}</span>
        </AppLink>
      </form>

      {searching ? (
        <>
          <section aria-labelledby="library-results" aria-busy={library === "loading"}>
            <h2
              id="library-results"
              className="px-1 pb-2 text-subhead font-semibold text-ink-secondary"
            >
              {t.results.library}
            </h2>
            {library === "loading" || library === null ? (
              <Card>
                <p className="text-subhead text-ink-secondary">{t.results.searching}</p>
              </Card>
            ) : (
              <Card flush>
                <Rows>
                  {library.map((choice) => (
                    <li key={choice.id}>
                      <ChoiceRow
                        choice={choice}
                        unit={units.energy}
                        onPick={pick}
                        mealLink={links.meal}
                      />
                    </li>
                  ))}
                  {library.length === 0 ? (
                    <li className="py-3 text-subhead text-ink-secondary">
                      {t.results.noLibrary(query.trim())}
                    </li>
                  ) : null}
                  {online === null ? (
                    <li>
                      <button
                        type="button"
                        onClick={() => askOnline()}
                        disabled={offline}
                        aria-describedby={offline ? "online-needs-connection" : undefined}
                        className="transition-ff flex min-h-touch w-full items-center gap-3 py-3 text-left font-semibold text-accent disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Globe aria-hidden="true" size={20} />
                        <span>{t.results.online(query.trim())}</span>
                      </button>
                      {offline ? (
                        <p
                          id="online-needs-connection"
                          className="-mt-1 pb-3 text-footnote text-ink-secondary"
                        >
                          {t.results.onlineNeedsConnection}
                        </p>
                      ) : null}
                    </li>
                  ) : null}
                </Rows>
              </Card>
            )}
          </section>

          {online
            ? PROVIDERS.map((provider) => (
                <ProviderSection
                  key={provider}
                  provider={provider}
                  answer={online[provider]}
                  query={query.trim()}
                  units={units}
                  links={links}
                  onPick={pick}
                  onRetry={() => actions.onRetryProvider(provider)}
                />
              ))
            : null}

          {nothing ? (
            <Card>
              <p className="text-body font-bold">{t.results.nothing(query.trim())}</p>
              <div className="mt-3 flex flex-col gap-2">
                <AppLink
                  link={links.scan}
                  className={`${BUTTON_BASE} ${BUTTON_VARIANTS.secondary} w-full`}
                >
                  <ScanBarcode aria-hidden="true" size={20} />
                  {t.search.scanLabel}
                </AppLink>
                <AppLink
                  link={links.newFood(query.trim())}
                  className={`${BUTTON_BASE} ${BUTTON_VARIANTS.secondary} w-full`}
                >
                  <Plus aria-hidden="true" size={20} />
                  {t.newFoodNamed(query.trim())}
                </AppLink>
              </div>
            </Card>
          ) : null}
        </>
      ) : (
        <>
          <Segmented
            label={t.lists.label}
            value={list}
            options={LISTS.map((name) => ({ value: name, label: t.lists[name] }))}
            onChange={actions.onList}
          />

          {shown === "loading" ? (
            <ListLoading />
          ) : shown === "failed" ? (
            <ScreenProblem
              title={t.lists[list]}
              body={strings.today.loadFailed.body}
              onRetry={actions.onRetryLists}
            />
          ) : shown.length === 0 ? (
            <Card>
              <p className="text-subhead text-ink-secondary">{t.lists.empty[list]}</p>
            </Card>
          ) : (
            <Card flush label={t.lists[list]}>
              <Rows>
                {shown.map((choice) => (
                  <li key={choice.id}>
                    <ChoiceRow
                      choice={choice}
                      unit={units.energy}
                      showLast={list === "recent"}
                      onPick={pick}
                      mealLink={links.meal}
                    />
                  </li>
                ))}
              </Rows>
            </Card>
          )}
        </>
      )}

      <AppLink link={links.newFood()} className={`${BUTTON_BASE} ${BUTTON_VARIANTS.plain} w-full`}>
        <Plus aria-hidden="true" size={20} />
        {t.newFood}
      </AppLink>

      {sheet ? (
        <LogSheet
          key={sheet.choice.id}
          choice={sheet.choice}
          meals={meals}
          target={target}
          units={units}
          status={sheet.status}
          offline={offline}
          onLog={actions.onLog}
          onSave={actions.onSave}
          onStar={actions.onStar}
          onClose={actions.onCloseSheet}
        />
      ) : null}
    </>
  );
}
