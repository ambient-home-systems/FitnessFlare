import type { LocalDate } from "@fitnessflare/schema";
import { CalendarSearch, WifiOff } from "lucide-react";
import { Fragment, type ReactNode, useState } from "react";
import { strings } from "../../strings";
import { AppLink, type Target } from "../../ui/AppLink";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { BarChart } from "../../ui/charts/BarChart";
import { ChartReadout } from "../../ui/charts/ChartFrame";
import { DayStrip } from "../../ui/charts/DayStrip";
import { LineChart } from "../../ui/charts/LineChart";
import { RangeBarChart } from "../../ui/charts/RangeBarChart";
import { LayerKey, StackedBarChart } from "../../ui/charts/StackedBarChart";
import { FieldProblem, TextField } from "../../ui/Field";
import { ScreenProblem } from "../../ui/ScreenProblem";
import { Segmented } from "../../ui/Segmented";
import { Select } from "../../ui/Select";
import { Skeleton } from "../../ui/Skeleton";
import { Switch } from "../../ui/Switch";
import { nutrientName } from "../today/format";
import {
  type ChartModel,
  type Context,
  choiceName,
  energySection,
  fastingSection,
  measureSection,
  mindfulSection,
  moodSection,
  nutrientSection,
  type SectionModel,
  sleepSection,
  waterSection,
  weightSection,
} from "./sections";
import { type TrainingSectionModel, trainingModel } from "./trainingSections";
import { TRAINING_SECTIONS, type TrainingSectionKey } from "./trainingTypes";
import { dayCount } from "./trends";
import {
  type CustomRange,
  RANGES,
  SECTIONS,
  type SectionKey,
  type TrendRange,
  type TrendSections,
  type TrendsLinks,
  type TrendsView,
} from "./types";

const t = strings.trends;

/** The next longer range to try when a range holds nothing (§30.1). */
const LONGER: Partial<Record<TrendRange, TrendRange>> = {
  "7": "30",
  "30": "90",
  "90": "year",
  year: "all",
};

/** The slot holding a day, for a chart marked from outside (the mock's "under a finger"). */
function slotOf(chart: ChartModel, date: LocalDate | undefined): number | null {
  if (!date) return null;
  const i = chart.slots.findIndex((slot) => slot.start <= date && date <= slot.end);
  return i === -1 ? null : i;
}

/** One chart with the line above it, which shows the headline or the slot under a finger. */
export function ChartBlock({
  chart,
  marked,
  ruled,
}: {
  chart: ChartModel;
  marked?: LocalDate;
  /** A hairline above it, for a chart under another in the same card. */
  ruled: boolean;
}) {
  const [mark, setMark] = useState<number | null>(() => slotOf(chart, marked));
  const shown = mark === null ? chart.headline : chart.readout(mark);
  const base = {
    summary: chart.summary,
    dates: chart.dates,
    mark,
    onMark: setMark,
    height: chart.height,
    tick: chart.tick,
  };
  const series = chart.series;
  return (
    <div className={ruled ? "mt-5 border-t border-rule pt-4" : ""}>
      {chart.name ? <h3 className="text-subhead font-semibold">{chart.name}</h3> : null}
      <ChartReadout
        number={shown.number}
        unit={shown.unit}
        words={shown.words}
        more={mark === null ? shown.more : null}
        small={chart.small}
      />
      <div className="mt-2">
        {series.kind === "bars" ? (
          <BarChart
            {...base}
            values={series.values}
            goals={series.goals}
            targets={series.targets}
            tone={series.tone}
          />
        ) : series.kind === "line" ? (
          <LineChart
            {...base}
            points={series.points}
            smooth={series.smooth}
            goal={series.goal}
            fixed={series.fixed}
            gutter={series.gutter}
          />
        ) : series.kind === "pair" ? (
          <RangeBarChart {...base} pairs={series.pairs} />
        ) : (
          <StackedBarChart {...base} stacks={series.stacks} layers={series.layers} />
        )}
      </div>
    </div>
  );
}

/** A section's card (§30.1): its name, a picker where it has one, its charts, and its table. */
function SectionCard({
  section,
  picker,
  table,
  marked,
}: {
  section: SectionModel;
  picker?: ReactNode;
  table: TrendsLinks["table"];
  marked?: LocalDate;
}) {
  const id = `trends-${section.key}`;
  return (
    <section aria-labelledby={id} className="rounded-md bg-surface p-4 shadow-card">
      <h2 id={id} className="text-title3 font-bold">
        {section.title}
      </h2>
      {picker ? <div className="mt-3">{picker}</div> : null}
      {section.charts.map((chart, i) => (
        <div key={chart.key} className="mt-3">
          <ChartBlock chart={chart} marked={marked} ruled={i > 0} />
        </div>
      ))}
      {section.layers ? <LayerKey layers={section.layers} label={t.stagesKey} /> : null}
      {section.note ? <p className="mt-3 text-subhead text-ink-secondary">{section.note}</p> : null}
      <AppLink
        link={table(section.key)}
        aria-label={t.showTableLabel(section.title)}
        className="mt-2 inline-flex min-h-touch items-center font-semibold no-underline"
      >
        {t.showTable}
      </AppLink>
    </section>
  );
}

function SectionLoading({ name }: { name: string }) {
  return (
    <Card>
      <h2 className="text-title3 font-bold">{name}</h2>
      <div className="mt-3 flex flex-col gap-2" aria-busy="true">
        <Skeleton className="h-8 w-32" />
        <Skeleton className="h-4 w-48" />
        <Skeleton className="mt-2 h-[160px] w-full" />
        <span className="sr-only">{t.sectionLoading(name)}</span>
      </div>
    </Card>
  );
}

const LETTERS = {
  monday: "M",
  tuesday: "T",
  wednesday: "W",
  thursday: "T",
  friday: "F",
  saturday: "S",
  sunday: "S",
} as const;

/** A training section's card (§72): its strip or charts, the muscles list, its key and table. */
function TrainingSectionCard({
  section,
  picker,
  table,
  marked,
  weekStart,
}: {
  section: TrainingSectionModel;
  picker?: ReactNode;
  table?: Target;
  marked?: LocalDate;
  weekStart: "sunday" | "monday";
}) {
  const id = `trends-${section.key}`;
  const x = strings.trainingTrends;
  return (
    <section aria-labelledby={id} className="rounded-md bg-surface p-4 shadow-card">
      <h2 id={id} className="text-title3 font-bold">
        {section.title}
      </h2>
      {picker ? <div className="mt-3">{picker}</div> : null}
      {section.strip ? (
        <div className="mt-3">
          <ChartReadout
            number={section.strip.headline.number}
            unit={section.strip.headline.unit}
            words={section.strip.headline.words}
            more={section.strip.headline.more}
          />
          <div className="mt-2">
            <DayStrip
              from={section.strip.model.from}
              to={section.strip.model.to}
              trained={section.strip.model.trained}
              weekStart={weekStart}
              letters={LETTERS}
              summary={section.strip.model.summary}
            />
          </div>
        </div>
      ) : null}
      {section.charts.map((chart, i) => (
        <div key={chart.key} className="mt-3">
          <ChartBlock chart={chart} marked={marked} ruled={i > 0 || Boolean(section.strip)} />
        </div>
      ))}
      {section.muscles ? (
        <div className="mt-5 border-t border-rule pt-4">
          <h3 className="text-subhead font-semibold">{x.musclesName}</h3>
          <ul className="mt-2 flex flex-col gap-2">
            {section.muscles.map((muscle) => (
              <li key={muscle.key} className="text-subhead">
                <div className="flex justify-between gap-3">
                  <span>{muscle.name}</span>
                  <span className="text-ink-secondary tabular-nums">{muscle.value}</span>
                </div>
                <div aria-hidden="true" className="mt-1 h-1.5 rounded-pill bg-surface-sunk">
                  <div
                    className="h-1.5 rounded-pill bg-rule-strong"
                    style={{ width: `${Math.round(muscle.share * 100)}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-footnote text-ink-secondary">{x.musclesHint}</p>
        </div>
      ) : null}
      {section.layers ? <LayerKey layers={section.layers} label={x.zonesKey} /> : null}
      {section.note ? <p className="mt-3 text-subhead text-ink-secondary">{section.note}</p> : null}
      {table ? (
        <AppLink
          link={table}
          aria-label={t.showTableLabel(section.title)}
          className="mt-2 inline-flex min-h-touch items-center font-semibold no-underline"
        >
          {t.showTable}
        </AppLink>
      ) : null}
    </section>
  );
}

/** Each section's card, or nothing when the range has nothing for it. */
function sectionModel(
  key: SectionKey,
  view: TrendsView,
  ctx: Context,
): SectionModel | "loading" | "failed" | null {
  const data = view.sections[key];
  if (data === "loading" || data === "failed") return data;
  switch (key) {
    case "energy":
      return energySection(data as Exclude<TrendSections["energy"], string>, ctx);
    case "nutrients":
      return nutrientSection(
        data as Exclude<TrendSections["nutrients"], string>,
        view.nutrient.picked,
        ctx,
      );
    case "water":
      return waterSection(data as Exclude<TrendSections["water"], string>, ctx);
    case "weight":
      return weightSection(data as Exclude<TrendSections["weight"], string>, ctx);
    case "measurements":
      return view.measure
        ? measureSection(
            data as Exclude<TrendSections["measurements"], string>,
            view.measure.picked,
            ctx,
          )
        : null;
    case "sleep":
      return sleepSection(data as Exclude<TrendSections["sleep"], string>, ctx);
    case "mood":
      return moodSection(data as Exclude<TrendSections["mood"], string>, ctx);
    case "fasting":
      return fastingSection(data as Exclude<TrendSections["fasting"], string>, ctx);
    case "mindfulness":
      return mindfulSection(data as Exclude<TrendSections["mindfulness"], string>, ctx);
  }
}

/** Choosing two dates for a custom range (§30.1): at most ten years, ending today or before. */
function CustomRangeCard({
  custom,
  onChange,
  onShow,
}: {
  custom: CustomRange;
  onChange: (from: string, to: string) => void;
  onShow: () => void;
}) {
  const problem = custom.problem ? t.custom[custom.problem] : undefined;
  return (
    <Card>
      <div className="grid grid-cols-2 gap-3">
        <TextField
          label={t.custom.from}
          type="date"
          value={custom.from}
          onChange={(from) => onChange(from, custom.to)}
        />
        <TextField
          label={t.custom.to}
          type="date"
          value={custom.to}
          onChange={(to) => onChange(custom.from, to)}
        />
      </div>
      {problem ? (
        <div role="alert">
          <FieldProblem>{problem}</FieldProblem>
        </div>
      ) : null}
      <Button full className="mt-3" onClick={onShow} disabled={custom.problem !== null}>
        {t.custom.show}
      </Button>
    </Card>
  );
}

export type TrendsActions = {
  onSport?: (sport: string) => void;
  onExercise?: (ref: string) => void;
  onRetryTraining?: (section: TrainingSectionKey) => void;
  onRange: (range: TrendRange) => void;
  onCompare: (on: boolean) => void;
  onNutrient: (key: string) => void;
  onMeasure: (key: string) => void;
  onCustomChange: (from: string, to: string) => void;
  onCustomShow: () => void;
  onRetry: (section: SectionKey) => void;
};

/**
 * Trends (feature spec §30): one range, then each section that has something
 * in it, in a fixed order, each a card with its headline, its chart and its
 * table. Given everything as props; the page and the mock feed it. Changing
 * the range keeps what is on screen, dimmed, until the new answer arrives.
 * Trends is not saved on the phone, so with no connection one card says so.
 */
export function TrendsScreen({
  view,
  changing = false,
  offline = false,
  custom,
  marked,
  links,
  ...on
}: TrendsActions & {
  view: TrendsView;
  changing?: boolean;
  offline?: boolean;
  /** A custom range being chosen; null once shown. */
  custom: CustomRange | null;
  /** A day marked on each chart as it opens (the mock's "under a finger"). */
  marked?: LocalDate;
  links: TrendsLinks;
}) {
  const ctx: Context = {
    range: view.range,
    from: view.from,
    to: view.to,
    units: view.units,
    weekStart: view.weekStart,
    compare: view.compare && view.range !== "all",
  };
  const days = dayCount(view.from, view.to);
  const rangeControl = (
    <Card>
      <Segmented
        label={t.rangeLabel}
        value={view.range}
        options={RANGES.map((range) => ({
          value: range,
          label: t.ranges[range]?.[0] ?? range,
          spoken: t.ranges[range]?.[1],
        }))}
        onChange={on.onRange}
      />
      <p className="mt-2 text-center text-footnote text-ink-secondary">
        {t.rangeLine(strings.formatDay(view.from), strings.formatDay(view.to))}
      </p>
      <div className="mt-2 border-t border-rule pt-1">
        <Switch
          label={t.compare}
          checked={ctx.compare}
          disabled={view.range === "all" || offline}
          onChange={on.onCompare}
          hint={view.range === "all" ? t.compareAll : t.compareHint(t.beforeWords(days))}
        />
      </div>
    </Card>
  );

  if (offline) {
    return (
      <>
        {rangeControl}
        <Card>
          <div className="flex items-start gap-3">
            <WifiOff aria-hidden="true" size={24} className="mt-0.5 flex-none text-ink-secondary" />
            <div>
              <h2 className="text-body font-bold">{t.offline.title}</h2>
              <p className="mt-1 text-subhead text-ink-secondary">{t.offline.body}</p>
            </div>
          </div>
        </Card>
      </>
    );
  }

  const models = SECTIONS.map((key) => ({ key, model: sectionModel(key, view, ctx) }));
  const training = view.training;
  const trainingModels = training
    ? TRAINING_SECTIONS.map((key) => ({ key, model: trainingModel(key, training, ctx) }))
    : [];
  const nothing =
    models.every(({ model }) => model === null) &&
    trainingModels.every(({ model }) => model === null);
  const trainingCards = trainingModels.map(({ key, model }) => {
    const name = strings.trainingTrends.sections[key];
    if (model === null || !training) return null;
    if (model === "loading") return <SectionLoading key={key} name={name} />;
    if (model === "failed") {
      return (
        <ScreenProblem
          key={key}
          title={t.sectionFailed(name)}
          body={t.sectionFailedBody}
          onRetry={() => on.onRetryTraining?.(key)}
        />
      );
    }
    const picker =
      key === "distance" && training.sport ? (
        <Select
          label={strings.trainingTrends.pickSport}
          value={training.sport.picked}
          onChange={(sport) => on.onSport?.(sport)}
          options={training.sport.options.map((sport) => ({
            value: sport,
            label: strings.trainingTrends.sportTitles[sport],
          }))}
        />
      ) : key === "strength" && training.exercise ? (
        <Select
          label={strings.trainingTrends.pickExercise}
          value={training.exercise.picked}
          onChange={(ref) => on.onExercise?.(ref)}
          options={training.exercise.options.map((o) => ({ value: o.ref, label: o.name }))}
        />
      ) : undefined;
    return (
      <TrainingSectionCard
        key={`${key}-${view.from}-${view.to}`}
        section={model}
        picker={picker}
        table={links.trainingTable?.(key)}
        marked={marked}
        weekStart={view.weekStart}
      />
    );
  });
  const longer = LONGER[view.range];

  return (
    <>
      {rangeControl}
      {custom ? (
        <CustomRangeCard custom={custom} onChange={on.onCustomChange} onShow={on.onCustomShow} />
      ) : null}
      <div
        aria-busy={changing || undefined}
        className={`transition-ff flex flex-col gap-3 ${changing ? "opacity-50" : ""}`}
      >
        {changing ? (
          <p className="sr-only" role="status">
            {t.changing}
          </p>
        ) : null}
        {nothing ? (
          <Card>
            <div className="flex items-start gap-3">
              <CalendarSearch
                aria-hidden="true"
                size={24}
                className="mt-0.5 flex-none text-ink-secondary"
              />
              <div>
                <h2 className="text-body font-bold">{t.nothing(days)}</h2>
                <p className="mt-1 text-subhead text-ink-secondary">{t.nothingHint}</p>
                {longer ? (
                  <AppLink
                    link={links.range(longer)}
                    className="mt-1 inline-flex min-h-touch items-center font-semibold no-underline"
                  >
                    {t.tryLonger(t.ranges[longer]?.[1] ?? longer)}
                  </AppLink>
                ) : null}
              </div>
            </div>
          </Card>
        ) : null}
        {training?.first ? <Fragment key="training-first">{trainingCards}</Fragment> : null}
        {models.map(({ key, model }) => {
          const name = t.sections[key];
          if (model === null) return null;
          if (model === "loading") return <SectionLoading key={key} name={name} />;
          if (model === "failed") {
            return (
              <ScreenProblem
                key={key}
                title={t.sectionFailed(name)}
                body={t.sectionFailedBody}
                onRetry={() => on.onRetry(key)}
              />
            );
          }
          const picker =
            key === "nutrients" ? (
              <Select
                label={t.pickNutrient}
                value={view.nutrient.picked.key}
                onChange={on.onNutrient}
                options={view.nutrient.options.map((n) => ({
                  value: n.key,
                  label: nutrientName(n),
                }))}
              />
            ) : key === "measurements" && view.measure ? (
              <Select
                label={t.pickMeasure}
                value={view.measure.picked.key}
                onChange={on.onMeasure}
                options={view.measure.options.map((choice) => ({
                  value: choice.key,
                  label: choiceName(choice),
                }))}
              />
            ) : undefined;
          return (
            <SectionCard
              // The key names the range too, so a chart's mark starts afresh when it changes.
              key={`${key}-${view.from}-${view.to}`}
              section={model}
              picker={picker}
              table={links.table}
              marked={marked}
            />
          );
        })}
        {training && !training.first ? (
          <Fragment key="training-last">{trainingCards}</Fragment>
        ) : null}
      </div>
    </>
  );
}
