import { addDays } from "@fitnessflare/schema";
import { sam } from "@fitnessflare/schema/fixtures";
import { useNavigate, useSearch } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { MoreScreen } from "../pages/account/MoreScreen";
import { CategoriesScreen } from "../pages/check-in/CategoriesScreen";
import { CheckInCard, CheckInLinkCard } from "../pages/check-in/CheckInCard";
import { CheckInSettingsScreen, type SettingsView } from "../pages/check-in/CheckInSettingsScreen";
import { EstimateSheet } from "../pages/check-in/EstimateSheet";
import { HistoryScreen } from "../pages/check-in/HistoryScreen";
import { MeasurementsSheet } from "../pages/check-in/MeasurementsSheet";
import type {
  CheckInDay,
  CheckInThing,
  History,
  MeasurementKind,
  Vital,
} from "../pages/check-in/types";
import { VitalReadingSheet, VitalsSheet } from "../pages/check-in/VitalsSheet";
import { WeightSheet } from "../pages/check-in/WeightSheet";
import { DateStepper, UndoBand } from "../pages/today/DayParts";
import { type TodayLinks, TodayScreen, todayTitle } from "../pages/today/TodayScreen";
import type { TodayDay } from "../pages/today/types";
import { AppShell } from "../shell/AppShell";
import { strings } from "../strings";
import type { Target } from "../ui/AppLink";
import {
  BLOOD_PRESSURE_HISTORY,
  BODY_FAT_READINGS,
  CATEGORIES,
  CATEGORIES_AT_CAP,
  CHECK_IN_DAYS,
  ESTIMATE_INPUTS,
  ESTIMATE_MISSING,
  ESTIMATE_NO_SEX,
  ESTIMATE_OLD,
  ESTIMATE_RESULTS,
  EVERYTHING_ON_SETTINGS,
  FIELDS_CUSTOM,
  FIELDS_EMPTY,
  FIELDS_LOGGED,
  FIELDS_MANY,
  FIELDS_ONE,
  GRIP_KIND,
  GRIP_READINGS,
  KNEE_KIND,
  KNEE_READINGS,
  LAST_WEIGHT,
  METRIC_CHECK_IN_UNITS,
  MOCK_NOW_TIME,
  NEW_MEMBER_SETTINGS,
  PUSH_UP_HISTORY,
  PUSH_UPS_KIND,
  TODAY_VITALS,
  TODAY_WEIGHT,
  UNDER_18_SETTINGS,
  US_CHECK_IN_UNITS,
  WAIST_READINGS,
  WEIGHTS,
} from "./checkIn";
import { me, shellLinks } from "./data";
import { MockControls } from "./MockControls";
import { type MockScreen, parseScene, type SceneOf, sceneSearch } from "./scenes";
import { MOCK_DAYS, MOCK_TODAY } from "./today";

const c = strings.checkIn;

export function useScene<S extends MockScreen>(screen: S, path: string) {
  const search = useSearch({ strict: false }) as { scene?: string };
  const scene = parseScene(screen, search.scene);
  const navigate = useNavigate();
  const go = (next: SceneOf<S>) =>
    navigate({ to: path, search: sceneSearch(screen, next), replace: true });
  const at = (next: SceneOf<S>): Target => ({ to: path, search: sceneSearch(screen, next) });
  return { scene, go, at };
}

const SHEETS = "/mock/check-in/sheets";
const HISTORY = "/mock/check-in/history";
const WHAT_TO_SHOW = "/mock/settings/check-in";
const CATEGORIES_PATH = "/mock/settings/categories";
export const TRENDS: Target = { to: "/mock/trends" };
export const TODAY_BACK = { label: strings.shell.places.today, target: { to: "/mock/check-in" } };
export const MORE_BACK = {
  label: strings.more.title,
  target: { to: "/mock/placement", search: { scene: "a-more" } },
};

const sheetAt = (scene: SceneOf<"checkInSheets">): Target => ({
  to: SHEETS,
  search: sceneSearch("checkInSheets", scene),
});
const historyAt = (scene: SceneOf<"checkInHistory">): Target => ({
  to: HISTORY,
  search: sceneSearch("checkInHistory", scene),
});

/** Where each measurement kind's history leads on the mock. */
function measurementHistory(kind: MeasurementKind): Target {
  if (kind.kind === "custom") {
    if (kind.category.type === "text") return historyAt("knee");
    return historyAt(kind.category.often === "several" ? "push-ups" : "grip");
  }
  if (kind.key === "bodyFat") return historyAt("body-fat");
  if (kind.key === "waist") return historyAt("waist");
  return historyAt("measure-empty");
}

const vitalHistory = (_vital: Vital): Target => historyAt("blood-pressure");

/** Where a Check-in row leads on the mock: the sheets T2.9 draws, and T2.10's screens. */
function openRow(thing: CheckInThing, go: (target: Target) => void, fastOpen = false) {
  if (thing === "weight") go(sheetAt("weight"));
  else if (thing === "measurements") go(sheetAt("measures-one"));
  else if (thing === "vitals") go(sheetAt("vitals-several"));
  else if (thing === "fasting")
    go({ to: "/mock/check-in/fasting", search: fastOpen ? { scene: "in-progress" } : {} });
  else go({ to: `/mock/check-in/${thing}` });
}

/** Today's own links on the mock, as Today's mock has them. */
export function todayLinks(goals?: Target): TodayLinks {
  return {
    addFood: () => ({ to: "/mock/shell/log" }),
    profile: { to: "/mock/first-run" },
    goal: { to: "/mock/goal-editor" },
    dayGoal: { to: "/mock/goal-editor" },
    allNutrients: { to: "/mock/today/nutrients" },
    food: () => ({ to: "/mock/food" }),
    goals,
  };
}

export const NOTHING = () => {};
export const TODAY_ACTIONS = {
  onRetry: NOTHING,
  onOpenSheet: NOTHING,
  onCloseSheet: NOTHING,
  onSaveEntry: NOTHING,
  onDeleteEntry: NOTHING,
  onDeleteMeal: NOTHING,
  onAddWater: NOTHING,
  onWaterAmount: NOTHING,
  onDeleteWater: NOTHING,
  onCopyFrom: NOTHING,
  onCopy: NOTHING,
  onUndo: NOTHING,
  onKeepEditing: NOTHING,
};

/** The Today day a Check-in day sits on: the same date. */
function todayFor(checkIn: CheckInDay | "failed"): TodayDay {
  const date = checkIn === "failed" ? MOCK_TODAY : checkIn.date;
  if (date === MOCK_TODAY) return MOCK_DAYS.midday;
  if (date < MOCK_TODAY) return MOCK_DAYS.past;
  return MOCK_DAYS.future;
}

/**
 * Today with Check-in, inside the shell. `placement` "a" is decision 6 as
 * recommended: the card, Trends in the tab bar, Goals in the energy card.
 * "b" is the other: one row, and the tab bar as it is.
 */
export function TodayWithCheckIn({
  scene,
  checkIn,
  placement = "a",
  offline = false,
  under18 = false,
  onOpen,
  onRetry,
  extra,
}: {
  scene: string;
  checkIn: CheckInDay | "failed";
  placement?: "a" | "b";
  offline?: boolean;
  under18?: boolean;
  onOpen: (thing: CheckInThing) => void;
  onRetry: () => void;
  extra?: ReactNode;
}) {
  const day = todayFor(checkIn);
  const goals: Target = { to: "/mock/goals" };
  return (
    <AppShell
      key={scene}
      place="today"
      title={todayTitle(day.date, MOCK_TODAY)}
      headerExtra={
        <DateStepper
          date={day.date}
          isToday={day.date === MOCK_TODAY}
          links={{
            previous: { to: "/mock/check-in", search: { scene: "past" } },
            next: { to: "/mock/check-in", search: { scene: "future" } },
            today: { to: "/mock/check-in" },
          }}
          onPick={NOTHING}
        />
      }
      me={{ name: under18 ? sam.displayName : me.member.displayName }}
      links={{ ...shellLinks({}), today: { to: "/mock/check-in" } }}
      trends={placement === "a" ? TRENDS : undefined}
      offline={offline}
    >
      <TodayScreen
        day={day}
        offline={offline}
        sheet={null}
        undo={null}
        links={todayLinks(placement === "a" ? goals : undefined)}
        actions={TODAY_ACTIONS}
        checkIn={
          placement === "a" ? (
            <CheckInCard
              day={checkIn}
              offline={offline}
              setUp={{ to: WHAT_TO_SHOW }}
              onOpen={onOpen}
              onRetry={onRetry}
            />
          ) : (
            <CheckInLinkCard
              day={checkIn}
              link={{ to: "/mock/placement", search: { scene: "b-check-in" } }}
            />
          )
        }
      />
      {extra}
    </AppShell>
  );
}

// Check-in on Today (feature spec §20.2).

function checkInFor(scene: SceneOf<"checkIn">): CheckInDay | "failed" {
  switch (scene) {
    case "new-member":
      return CHECK_IN_DAYS.newMember;
    case "weight-logged":
      return CHECK_IN_DAYS.weightLogged;
    case "all-empty":
      return CHECK_IN_DAYS.allEmpty;
    case "all-full":
      return CHECK_IN_DAYS.full;
    case "fast-early":
      return CHECK_IN_DAYS.fastEarly;
    case "fast-past":
      return CHECK_IN_DAYS.fastPast;
    case "turned-off":
      return CHECK_IN_DAYS.turnedOff;
    case "card-failed":
      return "failed";
    case "past":
      return CHECK_IN_DAYS.past;
    case "future":
      return CHECK_IN_DAYS.future;
    case "all-off":
      return CHECK_IN_DAYS.allOff;
    case "under-18":
      return CHECK_IN_DAYS.under18;
    default:
      return CHECK_IN_DAYS.usual;
  }
}

export function MockCheckIn() {
  const { scene, go } = useScene("checkIn", "/mock/check-in");
  const navigate = useNavigate();
  const checkIn = checkInFor(scene);
  const fastOpen = checkIn !== "failed" && checkIn.fasting.open !== null;
  return (
    <TodayWithCheckIn
      scene={scene}
      checkIn={checkIn}
      offline={scene === "offline"}
      under18={scene === "under-18"}
      onOpen={(thing) => openRow(thing, (target) => navigate(target as never), fastOpen)}
      onRetry={() => go("usual")}
      extra={
        <>
          {scene === "deleted" ? (
            <UndoBand message={c.undo.weight} onUndo={() => go("weight-logged")} />
          ) : null}
          <MockControls screen="checkIn" scene={scene} path="/mock/check-in" />
        </>
      }
    />
  );
}

// The sheets (feature spec §21, §22, §23).

export function MockCheckInSheets() {
  const { scene, go } = useScene("checkInSheets", SHEETS);
  const close = () => go("weight");
  const offline = scene === "offline";
  const metric =
    scene === "measures-metric" || scene === "vital-glucose-mmol" || scene === "vital-temp-c";
  const units = metric ? METRIC_CHECK_IN_UNITS : US_CHECK_IN_UNITS;
  const stones = scene === "weight-stones";
  const earlier = scene === "weight-earlier";
  const yesterday = addDays(MOCK_TODAY, -1);

  let sheet: ReactNode = null;
  if (scene.startsWith("weight") || scene === "offline") {
    const filled = scene === "weight-filled" || scene === "weight-conflict";
    sheet = (
      <WeightSheet
        date={earlier ? yesterday : scene === "weight-future" ? addDays(MOCK_TODAY, 1) : MOCK_TODAY}
        today={MOCK_TODAY}
        unit={stones ? "st" : "lb"}
        entry={filled ? TODAY_WEIGHT : earlier ? LAST_WEIGHT : null}
        draftKg={scene === "weight-range" ? 8.2 : undefined}
        tried={scene === "weight-range"}
        status={scene === "weight-conflict" ? "conflict" : "ready"}
        offline={offline}
        history={historyAt("weight")}
        onSave={() => go("weight-filled")}
        onDelete={close}
        onClose={close}
      />
    );
  } else if (scene.startsWith("measures")) {
    const fields =
      scene === "measures-one"
        ? FIELDS_ONE
        : scene === "measures-many" || scene === "measures-metric"
          ? FIELDS_MANY
          : scene === "measures-cleared"
            ? FIELDS_LOGGED
            : scene === "measures-custom"
              ? FIELDS_CUSTOM
              : FIELDS_EMPTY;
    sheet = (
      <MeasurementsSheet
        date={MOCK_TODAY}
        today={MOCK_TODAY}
        units={units}
        fields={fields}
        draft={
          scene === "measures-range"
            ? { waist: "3.65" }
            : scene === "measures-cleared"
              ? { waist: "" }
              : undefined
        }
        tried={scene === "measures-range"}
        estimate={
          scene === "measures-estimated"
            ? { value: ESTIMATE_RESULTS.tape, method: "tape" }
            : undefined
        }
        status="ready"
        offline={offline}
        history={measurementHistory}
        onEstimate={() => go("estimate")}
        onSave={close}
        onClose={close}
      />
    );
  } else if (scene.startsWith("estimate")) {
    sheet = (
      <EstimateSheet
        date={MOCK_TODAY}
        today={MOCK_TODAY}
        units={units}
        inputs={
          scene === "estimate-missing"
            ? ESTIMATE_MISSING
            : scene === "estimate-old"
              ? ESTIMATE_OLD
              : scene === "estimate-no-sex"
                ? ESTIMATE_NO_SEX
                : ESTIMATE_INPUTS
        }
        results={
          scene === "estimate-old" ? { tape: 21.6, bmi: ESTIMATE_RESULTS.bmi } : ESTIMATE_RESULTS
        }
        under18={scene === "estimate-under-18"}
        method={scene === "estimate-bmi" ? "bmi" : "tape"}
        profile={{ to: "/mock/settings/profile" }}
        onAdd={() => go("measures-many")}
        onUse={() => go("measures-estimated")}
        onClose={() => go("measures-one")}
      />
    );
  } else if (scene === "vitals-one" || scene === "vitals-several") {
    sheet = (
      <VitalsSheet
        date={MOCK_TODAY}
        today={MOCK_TODAY}
        units={units}
        on={
          scene === "vitals-one"
            ? ["restingHeartRate"]
            : ["restingHeartRate", "bloodPressure", "bloodGlucose", "bodyTemperature"]
        }
        readings={scene === "vitals-one" ? [] : TODAY_VITALS}
        offline={offline}
        history={vitalHistory}
        onAdd={() => go("vital-new")}
        onOpen={() => go("vital-open")}
        onClose={close}
      />
    );
  } else {
    const opened = scene === "vital-open" ? TODAY_VITALS[2] : undefined;
    const vital: Vital =
      scene === "vital-glucose-mmol"
        ? "bloodGlucose"
        : scene === "vital-temp-c"
          ? "bodyTemperature"
          : scene === "vital-other-day"
            ? "restingHeartRate"
            : "bloodPressure";
    const reading =
      opened ??
      (scene === "vital-glucose-mmol"
        ? TODAY_VITALS[3]
        : scene === "vital-temp-c"
          ? TODAY_VITALS[4]
          : undefined);
    sheet = (
      <VitalReadingSheet
        vital={vital}
        date={scene === "vital-other-day" ? addDays(MOCK_TODAY, -2) : MOCK_TODAY}
        today={MOCK_TODAY}
        now={MOCK_NOW_TIME}
        units={units}
        reading={reading}
        draft={scene === "vital-bp-missing" ? { value: "118", second: "" } : undefined}
        tried={scene === "vital-bp-missing"}
        status="ready"
        offline={offline}
        onSave={() => go("vitals-several")}
        onDelete={() => go("vitals-several")}
        onClose={() => go("vitals-several")}
      />
    );
  }

  return (
    <TodayWithCheckIn
      scene={scene}
      checkIn={CHECK_IN_DAYS.usual}
      offline={offline}
      onOpen={NOTHING}
      onRetry={NOTHING}
      extra={
        <>
          {sheet}
          <MockControls screen="checkInSheets" scene={scene} path={SHEETS} />
        </>
      }
    />
  );
}

// A history (feature spec §21, §22.4, §23).

function historyFor(scene: SceneOf<"checkInHistory">): History | "loading" | "failed" {
  const builtIn = (key: "waist" | "bodyFat" | "chest"): MeasurementKind => ({
    kind: "builtIn",
    key,
  });
  switch (scene) {
    case "loading":
      return "loading";
    case "error":
      return "failed";
    case "weight-one":
      return { kind: "weight", entries: [LAST_WEIGHT] };
    case "weight-empty":
      return { kind: "weight", entries: [] };
    case "waist":
      return { kind: "measurement", measurement: builtIn("waist"), readings: WAIST_READINGS };
    case "body-fat":
      return { kind: "measurement", measurement: builtIn("bodyFat"), readings: BODY_FAT_READINGS };
    case "measure-empty":
      return { kind: "measurement", measurement: builtIn("chest"), readings: [] };
    case "grip":
      return { kind: "measurement", measurement: GRIP_KIND, readings: GRIP_READINGS };
    case "knee":
      return { kind: "measurement", measurement: KNEE_KIND, readings: KNEE_READINGS };
    case "push-ups":
      return { kind: "measurement", measurement: PUSH_UPS_KIND, readings: PUSH_UP_HISTORY };
    case "blood-pressure":
      return { kind: "vital", vital: "bloodPressure", readings: BLOOD_PRESSURE_HISTORY };
    default:
      return { kind: "weight", entries: [...WEIGHTS, TODAY_WEIGHT] };
  }
}

function historyTitle(history: History | "loading" | "failed"): string {
  if (typeof history === "string") return c.things.weight;
  if (history.kind === "weight") return c.things.weight;
  if (history.kind === "vital") return c.vitals[history.vital];
  const kind = history.measurement;
  return kind.kind === "builtIn" ? c.measurements[kind.key] : kind.category.name;
}

export function MockCheckInHistory() {
  const { scene, go } = useScene("checkInHistory", HISTORY);
  const history = historyFor(scene);
  const navigate = useNavigate();
  return (
    <AppShell
      key={scene}
      place="today"
      title={historyTitle(history)}
      back={TODAY_BACK}
      me={{ name: me.member.displayName }}
      links={{ ...shellLinks({}), today: { to: "/mock/check-in" } }}
      trends={TRENDS}
      offline={scene === "offline"}
    >
      <HistoryScreen
        history={history}
        today={MOCK_TODAY}
        units={US_CHECK_IN_UNITS}
        offline={scene === "offline"}
        links={{ trends: TRENDS }}
        onOpen={() =>
          navigate(
            sheetAt(
              typeof history === "object" && history.kind === "vital"
                ? "vital-open"
                : typeof history === "object" && history.kind === "measurement"
                  ? "measures-one"
                  : "weight-filled",
            ) as never,
          )
        }
        onAddForDay={() => navigate(sheetAt("weight-earlier") as never)}
        onRetry={() => go("weight")}
      />
      <MockControls screen="checkInHistory" scene={scene} path={HISTORY} />
    </AppShell>
  );
}

// Both placements of decision 6 (feature spec §19).

export const MORE_LINKS = {
  passkeys: { to: "/mock/passkeys" },
  twoFactor: { to: "/mock/authenticator" },
  passwordResets: { to: "/mock/password-resets", search: { scene: "none" } },
  household: { to: "/mock/household" },
  providers: { to: "/mock/providers" },
  settings: {
    profile: { to: "/mock/settings/profile" },
    units: { to: "/mock/settings/units" },
    mealTypes: { to: "/mock/settings/meal-types" },
    nutrients: { to: "/mock/settings/nutrients" },
    containers: { to: "/mock/settings/containers" },
  },
  checkIn: {
    whatToShow: { to: WHAT_TO_SHOW },
    categories: { to: CATEGORIES_PATH },
    moodTags: { to: "/mock/settings/mood-tags" },
  },
};

export function MockPlacement() {
  const { scene } = useScene("placement", "/mock/placement");
  const navigate = useNavigate();
  const controls = <MockControls screen="placement" scene={scene} path="/mock/placement" />;
  const open = (thing: CheckInThing) => openRow(thing, (target) => navigate(target as never));

  if (scene === "a-today" || scene === "b-today") {
    return (
      <TodayWithCheckIn
        scene={scene}
        checkIn={CHECK_IN_DAYS.weightLogged}
        placement={scene === "a-today" ? "a" : "b"}
        onOpen={open}
        onRetry={NOTHING}
        extra={controls}
      />
    );
  }
  if (scene === "b-check-in") {
    return (
      <AppShell
        key={scene}
        place="today"
        title={c.row.screenTitle}
        back={{
          label: c.row.back,
          target: { to: "/mock/placement", search: { scene: "b-today" } },
        }}
        me={{ name: me.member.displayName }}
        links={{
          ...shellLinks({}),
          today: { to: "/mock/placement", search: { scene: "b-today" } },
        }}
      >
        <CheckInCard
          day={CHECK_IN_DAYS.weightLogged}
          offline={false}
          titled={false}
          setUp={{ to: WHAT_TO_SHOW }}
          onOpen={open}
          onRetry={NOTHING}
        />
        {controls}
      </AppShell>
    );
  }
  const a = scene === "a-more";
  return (
    <AppShell
      key={scene}
      place="more"
      title={strings.more.title}
      me={{ name: me.member.displayName }}
      links={shellLinks({})}
      trends={a ? TRENDS : undefined}
    >
      <MoreScreen
        name={me.member.displayName}
        email={me.member.email}
        passkeyCount={me.signIn.passkeys}
        totpOn={me.signIn.totp}
        links={{
          ...MORE_LINKS,
          goals: a ? { to: "/mock/goals" } : undefined,
          trends: a ? undefined : TRENDS,
          yourData: a
            ? { import: { to: "/mock/import" }, export: { to: "/mock/export" } }
            : undefined,
        }}
        onSignOut={NOTHING}
      />
      {controls}
    </AppShell>
  );
}

// Check-in settings under More (feature spec §29).

const VIEW_TITLES: Record<SettingsView, string> = {
  main: c.settings.whatToShow,
  measurements: c.things.measurements,
  vitals: c.things.vitals,
  fasting: c.things.fasting,
};

export function MockWhatToShow() {
  const { scene, go, at } = useScene("whatToShow", WHAT_TO_SHOW);
  const view: SettingsView =
    scene === "measurements" || scene === "vitals" || scene === "fasting"
      ? scene
      : scene === "fasting-under-18"
        ? "fasting"
        : "main";
  const settings =
    scene === "new-member"
      ? NEW_MEMBER_SETTINGS
      : scene === "under-18" || scene === "fasting-under-18"
        ? UNDER_18_SETTINGS
        : EVERYTHING_ON_SETTINGS;
  const under18 = settings.under18;
  return (
    <AppShell
      key={scene}
      place="more"
      title={VIEW_TITLES[view]}
      back={view === "main" ? MORE_BACK : { label: c.settings.back, target: at("everything-on") }}
      me={{ name: under18 ? sam.displayName : me.member.displayName }}
      links={shellLinks({})}
      trends={TRENDS}
      offline={scene === "offline"}
    >
      <CheckInSettingsScreen
        settings={settings}
        categories={CATEGORIES}
        view={view}
        status={scene === "saving" ? "saving" : scene === "failed" ? "failed" : "ready"}
        offline={scene === "offline"}
        links={{
          open: (next) => at(under18 && next === "fasting" ? "fasting-under-18" : next),
          categories: { to: CATEGORIES_PATH },
        }}
        onSave={() => go("saving")}
      />
      <MockControls screen="whatToShow" scene={scene} path={WHAT_TO_SHOW} />
    </AppShell>
  );
}

export function MockCategories() {
  const { scene, go } = useScene("categories", CATEGORIES_PATH);
  const categories =
    scene === "loading"
      ? ("loading" as const)
      : scene === "error"
        ? ("failed" as const)
        : scene === "empty"
          ? []
          : scene === "at-cap"
            ? CATEGORIES_AT_CAP
            : CATEGORIES;
  return (
    <AppShell
      key={scene}
      place="more"
      title={c.settings.categories}
      back={MORE_BACK}
      me={{ name: me.member.displayName }}
      links={shellLinks({})}
      trends={TRENDS}
      offline={scene === "offline"}
    >
      <CategoriesScreen
        categories={categories}
        sheet={
          scene === "new" || scene === "saving"
            ? { kind: "new" }
            : scene === "delete-ask"
              ? { kind: "delete", id: CATEGORIES[1]?.id ?? "" }
              : scene === "delete-archived"
                ? { kind: "delete", id: CATEGORIES[3]?.id ?? "" }
                : null
        }
        status={scene === "saving" ? "saving" : "ready"}
        offline={scene === "offline"}
        onOpenNew={() => go("new")}
        onCreate={() => go("saving")}
        onArchive={() => go("list")}
        onAskDelete={(id) => go(id === CATEGORIES[3]?.id ? "delete-archived" : "delete-ask")}
        onDelete={() => go("list")}
        onCloseSheet={() => go("list")}
        onRetry={() => go("list")}
      />
      <MockControls screen="categories" scene={scene} path={CATEGORIES_PATH} />
    </AppShell>
  );
}
