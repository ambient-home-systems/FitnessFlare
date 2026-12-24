import {
  convert,
  cooperVo2Max,
  type FromActivity,
  type LiftUnit,
  type LocalDate,
  roundTo,
  TEST_KINDS,
  type TestKind,
  testValueOk,
} from "@fitnessflare/schema";
import { ChevronRight, Plus } from "lucide-react";
import { type FormEvent, useState } from "react";
import { strings } from "../../../strings";
import { AppLink, type Target } from "../../../ui/AppLink";
import { Button } from "../../../ui/Button";
import { Card, Rows } from "../../../ui/Card";
import { ChartReadout } from "../../../ui/charts/ChartFrame";
import { LineChart } from "../../../ui/charts/LineChart";
import { TextField } from "../../../ui/Field";
import { Notice } from "../../../ui/Notice";
import { Select } from "../../../ui/Select";
import { Sheet } from "../../../ui/Sheet";
import { clock, distanceAmount, liftAmount } from "../format";

const f = strings.fitnessTests;

/*
 * Fitness tests (feature spec §69): the list, a test's screen with how it is
 * done, its results over time and as a list, and adding a result typed or
 * from an activity. A result is a number with its date: nothing grades it.
 * Given everything as props: the mock feeds them, and `TestPages.tsx` since T3.25.
 */

/** A result as a test's screen shows it: its value in the test's stored unit (`TEST_UNITS`). */
export type TestResultView = {
  id: string;
  day: LocalDate;
  value: number;
  note: string | null;
  /** The activity it came from, opening it. */
  activity: { name: string; link: Target } | null;
};

export type TestUnits = { distance: "mi" | "km"; lift: LiftUnit };

/** A result in the member's units: "1.50 mi", "26:40", "32", "225 lb", "186 bpm". */
export function resultText(kind: TestKind, value: number, units: TestUnits): string {
  switch (kind) {
    case "twelve_minute_run":
      return distanceAmount(value, units.distance);
    case "five_km":
      return clock(value);
    case "push_ups":
      return value.toLocaleString("en-US");
    case "one_rep_max":
      return liftAmount(value, units.lift);
    case "max_heart_rate":
      return `${value} ${strings.checkIn.symbols.bpm}`;
  }
}

/** A typed number as the test's stored unit, or null when it cannot be read. */
function readResult(kind: TestKind, text: string, units: TestUnits): number | null {
  const typed = text.trim();
  if (typed === "") return null;
  if (kind === "five_km") {
    const match = /^(\d+):([0-5]\d)$/.exec(typed);
    return match ? Number(match[1]) * 60 + Number(match[2]) : null;
  }
  const n = Number(typed.replace(/,/g, ""));
  if (!Number.isFinite(n)) return null;
  switch (kind) {
    case "twelve_minute_run":
      return units.distance === "mi" ? n * 1609.344 : n * 1000;
    case "one_rep_max":
      return units.lift === "kg" ? n : convert(n, "lb", "kg");
    default:
      return n;
  }
}

/** A result as it is typed back into its field: "1.50", "26:40", "225". */
export function typedText(kind: TestKind, value: number, units: TestUnits): string {
  const plain = (n: number) => String(roundTo(n, 2));
  switch (kind) {
    case "twelve_minute_run":
      return plain(value / (units.distance === "mi" ? 1609.344 : 1000));
    case "five_km":
      return clock(value);
    case "one_rep_max":
      return plain(units.lift === "kg" ? value : convert(value, "kg", "lb"));
    default:
      return String(value);
  }
}

/** The unit a result is typed in, for its field's label. */
function typedUnit(kind: TestKind, units: TestUnits): string {
  if (kind === "twelve_minute_run") return units.distance;
  if (kind === "one_rep_max") return units.lift;
  return "";
}

// ---------------------------------------------------------------------------
// The list.

export function TestsScreen({
  latest,
  units,
  offline,
  links,
}: {
  /** Each test's latest result, or null when it has none. */
  latest: Record<TestKind, { value: number; day: LocalDate } | null>;
  units: TestUnits;
  offline: boolean;
  links: { test: (kind: TestKind) => Target };
}) {
  return (
    <>
      <p className="px-1 text-subhead text-ink-secondary">{f.intro}</p>
      <Card flush>
        <Rows>
          {TEST_KINDS.map((kind) => {
            const result = latest[kind];
            return (
              <li key={kind}>
                <AppLink
                  link={links.test(kind)}
                  className="transition-ff flex min-h-touch items-center gap-3 py-2 pr-4 text-ink no-underline"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-body">{f.names[kind]}</span>
                    <span className="block text-footnote text-ink-secondary">
                      {result
                        ? f.latest(
                            resultText(kind, result.value, units),
                            strings.today.shortDay(result.day),
                          )
                        : `${f.whatItIs[kind]} ${f.notTried}`}
                    </span>
                  </span>
                  <ChevronRight
                    aria-hidden="true"
                    size={20}
                    className="flex-none text-ink-secondary"
                  />
                </AppLink>
              </li>
            );
          })}
        </Rows>
      </Card>
      {offline ? <p className="px-1 text-footnote text-ink-secondary">{f.offline}</p> : null}
    </>
  );
}

// ---------------------------------------------------------------------------
// A test.

export type TestSheet = "add" | "activity" | "edit" | "delete" | null;

/** An activity offered for a test, with what it gives. */
export type TestActivityView = { id: string; name: string; line: string; gives: FromActivity };

const ONE = new Intl.NumberFormat("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Results over time: Trends' line chart, a point a result, oldest first. */
function ResultsChart({
  kind,
  results,
  units,
}: {
  kind: TestKind;
  results: TestResultView[];
  units: TestUnits;
}) {
  const [mark, setMark] = useState<number | null>(null);
  const oldest = [...results].reverse();
  const shown = (value: number) => {
    if (kind === "five_km") return value / 60;
    if (kind === "twelve_minute_run")
      return roundTo(value / (units.distance === "mi" ? 1609.344 : 1000), 2);
    if (kind === "one_rep_max") return units.lift === "kg" ? value : convert(value, "kg", "lb");
    return value;
  };
  const first = oldest[0];
  const last = oldest[oldest.length - 1];
  const middle = oldest[Math.floor((oldest.length - 1) / 2)];
  if (!first || !last || !middle) return null;
  const marked = mark === null ? null : oldest[mark];
  const day = (d: LocalDate) => strings.today.shortDay(d);
  return (
    <Card>
      <h2 className="text-body font-bold">{f.chartTitle}</h2>
      <ChartReadout
        number={resultText(kind, (marked ?? last).value, units)}
        words={day((marked ?? last).day)}
        small
      />
      <div className="mt-2">
        <LineChart
          summary={f.summary(f.names[kind], results.length, day(first.day), day(last.day))}
          dates={
            oldest.length === 1
              ? ["", day(first.day), ""]
              : [day(first.day), oldest.length > 2 ? day(middle.day) : "", day(last.day)]
          }
          mark={mark}
          onMark={setMark}
          points={oldest.map((r) => ({ value: shown(r.value) }))}
          tick={(v) =>
            kind === "five_km"
              ? clock(v * 60)
              : v.toLocaleString("en-US", { maximumFractionDigits: 2 })
          }
        />
      </div>
    </Card>
  );
}

/** Add or change a result: the day, the number and a note. */
function ResultSheet({
  kind,
  title,
  initial,
  today,
  units,
  status,
  tried: triedAtFirst,
  onSave,
  onClose,
  onUseActivity,
}: {
  kind: TestKind;
  title: string;
  initial: { day: LocalDate; text: string; note: string };
  today: LocalDate;
  units: TestUnits;
  status: TestStatus;
  tried: boolean;
  onSave: (day: LocalDate, value: number, note: string | null) => void;
  onClose: () => void;
  onUseActivity?: () => void;
}) {
  const [day, setDay] = useState(initial.day);
  const [text, setText] = useState(initial.text);
  const [note, setNote] = useState(initial.note);
  const [tried, setTried] = useState(triedAtFirst);
  const value = readResult(kind, text, units);
  const ok = value !== null && testValueOk(kind, value);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (ok && value !== null) onSave(day, value, note.trim() === "" ? null : note.trim());
  };
  return (
    <Sheet open onClose={onClose} title={title}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4 px-4">
        {status === "failed" ? <Notice problem>{f.failed}</Notice> : null}
        <TextField
          label={f.day}
          type="date"
          value={day}
          max={today}
          onChange={(v) => setDay(v as LocalDate)}
        />
        <TextField
          label={f.value[kind](typedUnit(kind, units))}
          inputMode={kind === "five_km" ? "text" : "decimal"}
          value={text}
          onChange={setText}
          problem={tried && !ok ? f.checkNumber : undefined}
        />
        <TextField label={f.note} value={note} onChange={setNote} maxLength={500} />
        <Button type="submit" full busy={status === "saving" ? f.saving : false}>
          {f.save}
        </Button>
        {onUseActivity ? (
          <Button variant="secondary" full onClick={onUseActivity}>
            {f.useActivity}
          </Button>
        ) : null}
        <Button variant="plain" full onClick={onClose}>
          {f.cancel}
        </Button>
      </form>
    </Sheet>
  );
}

export type TestStatus = "ready" | "saving" | "failed" | "conflict";

/**
 * A test (§69): how it is done, the one line every test carries, "Add a
 * result", the results over time and as a list. The 12-minute run shows
 * its estimate for a day the member is 18 or over, always called estimated,
 * with its source once. The one-rep maximum has a picker for its exercise.
 */
export function TestScreen({
  kind,
  results,
  units,
  today,
  adult,
  exercise,
  sheet,
  open,
  activities,
  tried = false,
  status,
  offline,
  onAsk,
  onPickExercise,
  onOpen,
  onSave,
  onUseActivity,
  onDelete,
  onClose,
}: {
  kind: TestKind;
  /** The newest first. */
  results: TestResultView[];
  units: TestUnits;
  today: LocalDate;
  /** Whether the member is 18 or over today: the estimate is shown only then. */
  adult: boolean;
  /** The one-rep maximum's exercise: those to choose from and the one picked. */
  exercise?: { options: { ref: string; name: string }[]; picked: string };
  sheet: TestSheet;
  /** The result opened to change or delete. */
  open: TestResultView | null;
  activities: TestActivityView[];
  tried?: boolean;
  status: TestStatus;
  offline: boolean;
  onAsk: (sheet: TestSheet) => void;
  onPickExercise: (ref: string) => void;
  onOpen: (id: string) => void;
  onSave: (day: LocalDate, value: number, note: string | null) => void;
  onUseActivity: (id: string) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const fromActivities = kind !== "push_ups" && kind !== "one_rep_max";
  const latest = results[0];
  const estimate = (metres: number) => ONE.format(cooperVo2Max(metres));
  return (
    <>
      {status === "conflict" ? <Notice problem>{f.conflict}</Notice> : null}
      <Card>
        <p className="text-body">{f.whatItIs[kind]}</p>
        <h2 className="mt-3 text-body font-bold">{f.howToTitle}</h2>
        <ol className="mt-1 flex list-decimal flex-col gap-1 pl-5 text-subhead">
          {f.howTo[kind].map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </Card>
      <Notice>{f.caution}</Notice>

      {exercise ? (
        <Card>
          <Select
            label={f.exercise}
            value={exercise.picked}
            onChange={onPickExercise}
            options={exercise.options.map((o) => ({ value: o.ref, label: o.name }))}
          />
        </Card>
      ) : null}

      <Button
        full
        disabled={offline}
        icon={<Plus aria-hidden="true" size={20} />}
        onClick={() => onAsk("add")}
      >
        {f.addResult}
      </Button>
      {offline ? <p className="px-1 text-footnote text-ink-secondary">{f.offline}</p> : null}

      {kind === "twelve_minute_run" && latest ? (
        <Card>
          <h2 className="text-body font-bold">{f.estimateTitle}</h2>
          {adult ? (
            <>
              <p className="mt-1 text-title3 font-bold tabular-nums">
                {f.estimate(estimate(latest.value))}
              </p>
              <p className="mt-1 text-footnote text-ink-secondary">{f.estimateSource}</p>
            </>
          ) : (
            <p className="mt-1 text-subhead text-ink-secondary">{f.estimateUnder18}</p>
          )}
        </Card>
      ) : null}

      {results.length > 0 ? <ResultsChart kind={kind} results={results} units={units} /> : null}

      {results.length > 0 ? (
        <Card flush>
          <h2 className="px-4 pt-4 text-body font-bold">{f.resultsTitle}</h2>
          <Rows>
            {results.map((result) => (
              <li key={result.id}>
                <button
                  type="button"
                  onClick={() => onOpen(result.id)}
                  className="transition-ff flex min-h-touch w-full items-center gap-3 py-2 pr-4 text-left"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-body">{strings.today.shortDay(result.day)}</span>
                    <span className="block text-footnote text-ink-secondary">
                      {[
                        result.activity ? f.fromActivityRow(result.activity.name) : null,
                        kind === "twelve_minute_run" && adult
                          ? f.estimateLine(estimate(result.value))
                          : null,
                        result.note,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <span className="flex-none text-body font-semibold tabular-nums">
                    {resultText(kind, result.value, units)}
                  </span>
                  <ChevronRight
                    aria-hidden="true"
                    size={20}
                    className="flex-none text-ink-secondary"
                  />
                </button>
              </li>
            ))}
          </Rows>
        </Card>
      ) : (
        <p className="px-1 text-subhead text-ink-secondary">{f.notTried}</p>
      )}

      {sheet === "add" ? (
        <ResultSheet
          kind={kind}
          title={open ? f.editTitle : f.addTitle}
          initial={
            open
              ? { day: open.day, text: typedText(kind, open.value, units), note: open.note ?? "" }
              : { day: today, text: "", note: "" }
          }
          today={today}
          units={units}
          status={status}
          tried={tried}
          onSave={onSave}
          onClose={onClose}
          onUseActivity={fromActivities && !open ? () => onAsk("activity") : undefined}
        />
      ) : null}
      {sheet === "edit" && open ? (
        <Sheet open onClose={onClose} title={f.editTitle}>
          <div className="flex flex-col gap-3 px-4">
            <p className="text-title3 font-bold tabular-nums">
              {resultText(kind, open.value, units)}
            </p>
            <p className="text-subhead text-ink-secondary">
              {strings.today.shortDay(open.day)}
              {open.note ? ` · ${open.note}` : ""}
            </p>
            {open.activity ? (
              <AppLink
                link={open.activity.link}
                className="inline-flex min-h-touch items-center font-semibold no-underline"
              >
                {f.fromActivityRow(open.activity.name)}
              </AppLink>
            ) : null}
            <Button
              variant="secondary"
              full
              disabled={offline || open.activity !== null}
              onClick={() => onAsk("add")}
            >
              {f.edit}
            </Button>
            <Button
              variant="secondary"
              full
              className="text-danger"
              disabled={offline}
              onClick={() => onAsk("delete")}
            >
              {f.delete}
            </Button>
            <Button variant="plain" full onClick={onClose}>
              {f.cancel}
            </Button>
          </div>
        </Sheet>
      ) : null}
      {sheet === "delete" && open ? (
        <Sheet open onClose={onClose} title={f.deleteTitle}>
          <div className="flex flex-col gap-3 px-4">
            <p className="text-body">{f.deleteBody}</p>
            {open.activity ? <p className="text-body">{f.deleteFromActivity}</p> : null}
            <Button variant="danger" full onClick={onDelete}>
              {f.deleteConfirm}
            </Button>
            <Button variant="secondary" full onClick={onClose}>
              {f.keep}
            </Button>
          </div>
        </Sheet>
      ) : null}
      {sheet === "activity" ? (
        <Sheet open onClose={onClose} title={f.useActivityTitle}>
          <div className="flex flex-col gap-3 px-4">
            <p className="text-subhead text-ink-secondary">{f.useActivityHint}</p>
            {activities.length === 0 ? (
              <p className="text-body">{f.noActivity}</p>
            ) : (
              <ul className="[&>li+li]:border-t [&>li+li]:border-rule">
                {activities.map((activity) => (
                  <li key={activity.id}>
                    <button
                      type="button"
                      disabled={!activity.gives.ok}
                      onClick={() => onUseActivity(activity.id)}
                      className="transition-ff flex min-h-touch w-full items-center gap-3 py-2 text-left disabled:cursor-not-allowed"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-body">{activity.name}</span>
                        <span className="block text-footnote text-ink-secondary">
                          {activity.line}
                        </span>
                        <span
                          className={`block text-subhead ${activity.gives.ok ? "font-semibold" : "text-ink-secondary"}`}
                        >
                          {activity.gives.ok
                            ? resultText(kind, activity.gives.value, units)
                            : f.misses[activity.gives.why]}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <Button variant="secondary" full onClick={() => onAsk("add")}>
              {f.cancel}
            </Button>
          </div>
        </Sheet>
      ) : null}
    </>
  );
}
