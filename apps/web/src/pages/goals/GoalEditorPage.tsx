import {
  DEFAULT_SETTINGS,
  type EnergyTarget,
  Goal,
  GoalPreset,
  type GoalValues,
  type LocalDate,
  type MeResponse,
  NEW_MEMBER_GOAL,
  newId,
} from "@fitnessflare/schema";
import { Navigate, useNavigate } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { conflictOf as conflictIn, useCustomNutrients } from "../../api/foods";
import {
  putDayGoal,
  putGoal,
  putPreset,
  useDayGoal,
  usePresets,
  useUsualGoal,
} from "../../api/goals";
import { useDay } from "../../api/today";
import { useOnline } from "../../api/useOnline";
import { SignedInFrame } from "../../shell/SignedInFrame";
import { strings } from "../../strings";
import type { EditorStatus } from "../foods/FoodEditorScreen";
import { ItemState } from "../foods/FoodScreen";
import { useRefresh, useUnits } from "../foods/shared";
import { useLeaveGuard } from "../foods/useLeaveGuard";
import { nutrientSettings } from "../today/fromDay";
import type { NutrientSetting, TodayUnits } from "../today/types";
import { useToday } from "../today/useToday";
import { calculatedKcal, datedRow, missingOf } from "./fromServer";
import { type GoalChange, GoalEditorScreen } from "./GoalEditorScreen";
import { goalsLinks } from "./links";

const t = strings.goals.editor;

/** Which goal the editor is for: the usual one, one day's (opened from Today), or a preset, new or saved. */
export type GoalEditorMode =
  | { mode: "usual" }
  | { mode: "day"; date: LocalDate }
  | { mode: "preset"; id: string | null };

/** What the editor shows beside the energy goal: the Calculated target on the day, and its floor. */
function targetOf(energy: EnergyTarget) {
  return {
    target: calculatedKcal(energy),
    missing: missingOf(energy),
    // Under 10 no floor applies: a typed goal is used as typed.
    floor:
      energy.age !== null && energy.age < 10
        ? null
        : { kcal: energy.standardFloor.kcal, under18: energy.under18 },
  };
}

type FormProps = {
  profileId: string;
  mode: GoalEditorMode;
  today: LocalDate;
  /** The day the editor is about: today, or the day opened from Today. */
  day: LocalDate;
  energy: EnergyTarget;
  /** Where it starts: the goal as saved, or the day's goal for a day with none of its own. */
  values: GoalValues;
  usual: Goal | null;
  dayGoal: Goal | null;
  preset: GoalPreset | null;
  units: TodayUnits;
  nutrients: NutrientSetting[];
};

function GoalEditorForm(props: FormProps) {
  const { profileId, mode, today, day, energy, units, nutrients } = props;
  const online = useOnline();
  const navigate = useNavigate();
  const refresh = useRefresh(profileId);
  const guard = useLeaveGuard<unknown>();
  const [status, setStatus] = useState<EditorStatus>("ready");
  // What was read: a conflict replaces it, and the editor starts again from it.
  const [read, setRead] = useState({
    values: props.values,
    usual: props.usual,
    dayGoal: props.dayGoal,
    preset: props.preset,
  });
  const [round, setRound] = useState(0);
  // Made once, so saving again after a dropped answer makes one row.
  const fresh = useRef(newId());
  const presetId = useRef(props.preset?.id ?? newId());

  const back = mode.mode === "day" ? { to: "/today", search: { date: day } } : goalsLinks.goals;

  const save = (change: GoalChange) => {
    setStatus("saving");
    const request =
      mode.mode === "preset"
        ? putPreset(profileId, presetId.current, {
            ...versionOf(read.preset, today, fresh.current),
            effectiveFrom: today,
            name: change.name ?? "",
            values: change.goal,
          }).then(() => undefined)
        : mode.mode === "day" && change.from === "day"
          ? putDayGoal(profileId, day, {
              id: read.dayGoal?.id ?? fresh.current,
              ...(read.dayGoal ? { version: read.dayGoal.version } : {}),
              values: change.goal,
            }).then(() => undefined)
          : putGoal(profileId, {
              ...datedRow(read.usual, today, fresh.current),
              effectiveFrom: today,
              presetId: null,
              values: change.goal,
            }).then(() => undefined);
    request
      .then(() => {
        guard.allow();
        void refresh();
        void navigate({ ...back, replace: true } as never);
      })
      .catch((error: unknown) => {
        const now = conflictOf(error);
        if (now) {
          // Changed elsewhere: start again from it as it now stands, and overwrite nothing.
          setRead((was) => now(was));
          guard.forget();
          setRound((n) => n + 1);
          setStatus("conflict");
          return;
        }
        setStatus("failed");
      });
  };

  return (
    <GoalEditorScreen
      key={round}
      initial={read.values}
      kind={mode.mode}
      presetName={read.preset?.name ?? ""}
      {...targetOf(energy)}
      units={units}
      nutrients={nutrients}
      status={status}
      confirmDiscard={guard.confirmDiscard}
      offline={!online}
      onChange={guard.onChange}
      onSave={save}
      onKeepEditing={guard.onKeepEditing}
      onDiscard={guard.onDiscard}
    />
  );
}

/** A preset version's row: changed where it starts today, otherwise a new version from today. */
function versionOf(preset: GoalPreset | null, today: LocalDate, fresh: string) {
  const row = datedRow(
    preset
      ? { id: preset.versionId, version: preset.version, effectiveFrom: preset.effectiveFrom }
      : null,
    today,
    fresh,
  );
  return { versionId: row.id, ...(row.version ? { version: row.version } : {}) };
}

type Read = {
  values: GoalValues;
  usual: Goal | null;
  dayGoal: Goal | null;
  preset: GoalPreset | null;
};

/** A 409 answers with the row as it now stands; this says what the editor then starts from. */
function conflictOf(error: unknown): ((was: Read) => Read) | null {
  return conflictIn(error, (body) => {
    const preset = GoalPreset.safeParse((body as { preset?: unknown } | null)?.preset);
    if (preset.success) {
      return (was: Read) => ({ ...was, preset: preset.data, values: preset.data.values });
    }
    const goal = Goal.safeParse((body as { goal?: unknown } | null)?.goal);
    if (!goal.success) return null;
    return (was: Read) =>
      goal.data.forDate !== null
        ? { ...was, dayGoal: goal.data, values: goal.data.values }
        : { ...was, usual: goal.data, values: goal.data.values };
  });
}

function GoalEditorContent({ me, mode }: { me: MeResponse; mode: GoalEditorMode }) {
  const profileId = me.member.id;
  const today = useToday();
  const day = mode.mode === "day" ? mode.date : today;
  const { settings, units } = useUnits(profileId);
  const custom = useCustomNutrients(profileId);
  const dayView = useDay(profileId, day);
  const usual = useUsualGoal(profileId, today);
  const dayGoal = useDayGoal(profileId, day, mode.mode === "day");
  const presets = usePresets(profileId, today);
  const parts = [
    settings,
    custom,
    dayView,
    usual,
    presets,
    ...(mode.mode === "day" ? [dayGoal] : []),
  ];
  if (parts.some((part) => part.isError && part.data === undefined)) {
    return (
      <ItemState
        state="failed"
        onRetry={() => {
          for (const part of parts) if (part.isError) void part.refetch();
        }}
      />
    );
  }
  if (parts.some((part) => part.data === undefined) || !dayView.data) {
    return <ItemState state="loading" onRetry={() => {}} />;
  }
  const preset =
    mode.mode === "preset" && mode.id
      ? (presets.data?.presets.find((p) => p.id === mode.id) ?? null)
      : null;
  // A preset deleted, or never saved: back to Goals.
  if (mode.mode === "preset" && mode.id && !preset) {
    return <Navigate to="/goals" replace />;
  }
  const usualGoal = usual.data?.goal ?? null;
  const values =
    mode.mode === "preset"
      ? (preset?.values ?? NEW_MEMBER_GOAL)
      : mode.mode === "day"
        ? dayView.data.goal.values
        : (usualGoal?.values ?? NEW_MEMBER_GOAL);
  return (
    <GoalEditorForm
      profileId={profileId}
      mode={mode}
      today={today}
      day={day}
      energy={dayView.data.goal.energy}
      values={values}
      usual={usualGoal}
      dayGoal={dayGoal.data?.goal ?? null}
      preset={preset}
      units={units}
      nutrients={nutrientSettings(
        settings.data?.settings ?? DEFAULT_SETTINGS,
        custom.data?.nutrients ?? [],
      )}
    />
  );
}

/** Editing a goal (feature spec §10.2): the usual one, a day's, or a preset. */
export function GoalEditorPage(mode: GoalEditorMode) {
  const title = mode.mode === "day" ? t.dayTitle : mode.mode === "preset" ? t.presetTitle : t.title;
  const back =
    mode.mode === "day"
      ? { label: strings.today.titles.today, target: { to: "/today", search: { date: mode.date } } }
      : { label: strings.goals.calc.back, target: goalsLinks.goals };
  return (
    <SignedInFrame place={mode.mode === "day" ? "today" : "goals"} title={title} back={back}>
      {(me) => <GoalEditorContent key={me.member.id} me={me} mode={mode} />}
    </SignedInFrame>
  );
}
