import {
  DEFAULT_SETTINGS,
  type MealType,
  type MeResponse,
  NUTRIENTS,
  type NutrientKey,
  newId,
  type WaterContainer as ServerContainer,
  type Settings,
} from "@fitnessflare/schema";
import { useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useRef, useState } from "react";
import { useCustomNutrients } from "../../api/foods";
import { putProfile, useProfile } from "../../api/goals";
import { useMealTypes } from "../../api/log";
import { keys } from "../../api/queries";
import {
  createContainer,
  createCustomNutrient,
  createMealType,
  deleteContainer,
  deleteCustomNutrient,
  deleteMealType,
  mealTypeEntries,
  putSettings,
  putTimeZone,
  updateContainer,
  updateMealType,
  useContainers,
} from "../../api/settings";
import { useSettings } from "../../api/today";
import { useOnline } from "../../api/useOnline";
import { SignedInFrame } from "../../shell/SignedInFrame";
import { strings } from "../../strings";
import { ItemState } from "../foods/FoodScreen";
import { useRefresh } from "../foods/shared";
import { datedRow, profileOf } from "../goals/fromServer";
import type { Profile } from "../goals/types";
import { nutrientSettings } from "../today/fromDay";
import type { NutrientSetting, WaterContainer } from "../today/types";
import { phoneTimeZone, useToday } from "../today/useToday";
import {
  ContainersScreen,
  FoodAndTrainingScreen,
  type MealTypeSetting,
  MealTypesScreen,
  NutrientSettingsScreen,
  ProfileSettingsScreen,
  type SaveStatus,
  type UnitSettings,
  UnitsScreen,
} from "./SettingsScreens";

/*
 * The Food and units settings under More (T1.20), on the signed-in member's
 * own rows. Each screen keeps what is typed until Save; Save sends what
 * changed, then the screen starts again from what the server now has. An ID
 * for something new is made once per item, so saving again after a dropped
 * answer makes one of each.
 */

type Part = { data?: unknown; isError: boolean; refetch: () => unknown };

/** Loading or failed while any part has not arrived; null once all have. */
function waitFor(parts: Part[]): ReactNode {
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
  if (parts.some((part) => part.data === undefined)) {
    return <ItemState state="loading" onRetry={() => {}} />;
  }
  return null;
}

/** Save's work: busy while it runs, then saved and drawn afresh from the server, or failed. */
function useSave(profileId: string) {
  const refresh = useRefresh(profileId);
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<SaveStatus>("ready");
  const [round, setRound] = useState(0);
  const run = async (work: () => Promise<unknown>) => {
    setStatus("saving");
    try {
      await work();
      await Promise.all([refresh(), queryClient.invalidateQueries({ queryKey: keys.me })]);
      setRound((n) => n + 1);
      setStatus("saved");
    } catch {
      // Changed elsewhere, perhaps: read it again. What was typed stays on the screen.
      void refresh();
      setStatus("failed");
    }
  };
  return { status, round, run, refresh, setRound };
}

/** The ID a new item takes, made once for the screen's own temporary one. */
function useIds() {
  const made = useRef(new Map<string, string>());
  return (temporary: string) => {
    let id = made.current.get(temporary);
    if (!id) {
      id = newId();
      made.current.set(temporary, id);
    }
    return id;
  };
}

const isNew = (id: string) => id.startsWith("new-");

function SettingsFrame({
  title,
  children,
}: {
  title: string;
  children: (me: MeResponse) => ReactNode;
}) {
  return (
    <SignedInFrame
      place="more"
      title={title}
      back={{ label: strings.more.title, target: { to: "/more" } }}
    >
      {(me) => <div key={me.member.id}>{children(me)}</div>}
    </SignedInFrame>
  );
}

// Profile (feature spec §13.1)

function zonesWith(own: string): string[] {
  const all =
    typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [];
  return all.includes(own) ? all : [own, ...all];
}

function ProfileContent({ me }: { me: MeResponse }) {
  const profileId = me.member.id;
  const today = useToday();
  const online = useOnline();
  const profile = useProfile(profileId, today);
  const settings = useSettings(profileId);
  const save = useSave(profileId);
  const fresh = useRef(newId());
  const waiting = waitFor([profile, settings]);
  if (waiting) return waiting;
  const current = profile.data?.profile ?? null;
  const shown = profileOf(current, me.member.timeZone);

  const onSave = (next: Profile) =>
    void save.run(async () => {
      if (
        next.birthDate !== shown.birthDate ||
        next.sex !== shown.sex ||
        next.heightCm !== shown.heightCm
      ) {
        // From today: earlier days keep the profile, and the target, they had.
        await putProfile(profileId, {
          ...datedRow(current, today, fresh.current),
          effectiveFrom: today,
          birthDate: next.birthDate,
          sex: next.sex,
          heightCm: next.heightCm,
          goalWeightKg: current?.goalWeightKg ?? null,
        });
      }
      if (next.timeZone !== me.member.timeZone) {
        await putTimeZone({ version: me.member.version, timeZone: next.timeZone });
      }
    });

  return (
    <ProfileSettingsScreen
      key={save.round}
      profile={shown}
      units={(settings.data?.settings ?? DEFAULT_SETTINGS).units}
      today={today}
      phoneZone={phoneTimeZone()}
      zones={zonesWith(me.member.timeZone)}
      status={save.status}
      offline={!online}
      onSave={onSave}
    />
  );
}

export function ProfileSettingsPage() {
  return (
    <SettingsFrame title={strings.settings.rows.profile}>
      {(me) => <ProfileContent me={me} />}
    </SettingsFrame>
  );
}

// Units (feature spec §13.2)

export function unitsOf(settings: Settings): UnitSettings {
  return { ...settings.units, weekStart: settings.weekStart, dates: settings.dateStyle };
}

/** Settings with the units chosen: nothing stored in a unit changes, only how it is shown. */
export function withUnits(settings: Settings, units: UnitSettings): Settings {
  const { weekStart, dates, tape, temperature, glucose, ...display } = units;
  return {
    ...settings,
    units: {
      ...display,
      tape: tape ?? settings.units.tape,
      temperature: temperature ?? settings.units.temperature,
      glucose: glucose ?? settings.units.glucose,
      // Distance (T3.4) is not on this screen yet: kept as it is.
      distance: settings.units.distance,
    },
    weekStart,
    dateStyle: dates,
  };
}

function UnitsContent({ me }: { me: MeResponse }) {
  const profileId = me.member.id;
  const online = useOnline();
  const settings = useSettings(profileId);
  const save = useSave(profileId);
  const waiting = waitFor([settings]);
  if (waiting || !settings.data) return waiting;
  const { settings: current, version } = settings.data;
  return (
    <UnitsScreen
      key={save.round}
      units={unitsOf(current)}
      status={save.status}
      offline={!online}
      onSave={(units) =>
        void save.run(() =>
          putSettings(profileId, { version, settings: withUnits(current, units) }),
        )
      }
    />
  );
}

export function UnitsSettingsPage() {
  return (
    <SettingsFrame title={strings.settings.rows.units}>
      {(me) => <UnitsContent me={me} />}
    </SettingsFrame>
  );
}

// Food and training (T3.12, feature spec §39); Track food waits for its mock's approval

function FoodAndTrainingContent({ me }: { me: MeResponse }) {
  const profileId = me.member.id;
  const online = useOnline();
  const settings = useSettings(profileId);
  const save = useSave(profileId);
  const waiting = waitFor([settings]);
  if (waiting || !settings.data) return waiting;
  const { settings: current, version } = settings.data;
  return (
    <FoodAndTrainingScreen
      key={save.round}
      tab={current.tab}
      food={current.food}
      status={save.status}
      offline={!online}
      onSave={({ tab, food }) =>
        void save.run(() =>
          putSettings(profileId, { version, settings: { ...current, tab, food } }),
        )
      }
    />
  );
}

export function FoodAndTrainingPage() {
  return (
    <SettingsFrame title={strings.settings.foodAndTraining.title}>
      {(me) => <FoodAndTrainingContent me={me} />}
    </SettingsFrame>
  );
}

// Meal types (feature spec §13.3)

function mealTypeSetting(type: MealType, entries: number): MealTypeSetting {
  return {
    id: type.id,
    name: type.name,
    time: type.defaultTime,
    hidden: type.hidden,
    builtIn: type.systemKey !== null,
    entries,
  };
}

function MealTypesContent({ me }: { me: MeResponse }) {
  const profileId = me.member.id;
  const online = useOnline();
  const types = useMealTypes(profileId);
  const save = useSave(profileId);
  const idFor = useIds();
  const [deleting, setDeleting] = useState<string | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const waiting = waitFor([types]);
  if (waiting || !types.data) return waiting;
  const saved = [...types.data.mealTypes].sort((a, b) => a.sort - b.sort);
  const byId = new Map(saved.map((type) => [type.id, type]));

  const onSave = (list: MealTypeSetting[]) =>
    void save.run(async () => {
      for (const [sort, item] of list.entries()) {
        const was = byId.get(item.id);
        if (!was) {
          if (!isNew(item.id)) continue;
          await createMealType(profileId, {
            id: idFor(item.id),
            name: item.name,
            defaultTime: item.time,
            sort,
          });
          if (item.hidden) {
            // A new one hidden before it was saved: made, then hidden.
            await updateMealType(profileId, idFor(item.id), { version: 1, hidden: true });
          }
          continue;
        }
        const changes = {
          ...(was.systemKey === null && item.name !== was.name ? { name: item.name } : {}),
          ...(item.time !== was.defaultTime ? { defaultTime: item.time } : {}),
          ...(sort !== was.sort ? { sort } : {}),
          ...(item.hidden !== was.hidden ? { hidden: item.hidden } : {}),
        };
        if (Object.keys(changes).length > 0) {
          await updateMealType(profileId, was.id, { version: was.version, ...changes });
        }
      }
    });

  const onDelete = (id: string) => {
    if (isNew(id) || !byId.has(id)) {
      setCounts((c) => ({ ...c, [id]: 0 }));
      setDeleting(id);
      return;
    }
    // How many entries it has decides the question, so it is asked first.
    mealTypeEntries(profileId, id)
      .then(({ entries }) => {
        setCounts((c) => ({ ...c, [id]: entries }));
        setDeleting(id);
      })
      .catch(() => setDeleting(null));
  };

  const onConfirmDelete = (
    id: string,
    then: { kind: "move"; to: string } | { kind: "delete" } | { kind: "hide" },
  ) => {
    setDeleting(null);
    const was = byId.get(id);
    // One not yet saved has nothing to delete; the screen starts again without it.
    if (!was) {
      save.setRound((n) => n + 1);
      return;
    }
    void save.run(() =>
      then.kind === "hide"
        ? updateMealType(profileId, id, { version: was.version, hidden: true })
        : deleteMealType(profileId, id, then),
    );
  };

  return (
    <MealTypesScreen
      key={save.round}
      types={saved.map((type) => mealTypeSetting(type, counts[type.id] ?? 0))}
      deleting={deleting}
      status={save.status}
      offline={!online}
      onDelete={onDelete}
      onCloseDelete={() => setDeleting(null)}
      onConfirmDelete={onConfirmDelete}
      onSave={onSave}
    />
  );
}

export function MealTypesSettingsPage() {
  return (
    <SettingsFrame title={strings.settings.rows.mealTypes}>
      {(me) => <MealTypesContent me={me} />}
    </SettingsFrame>
  );
}

// Nutrients (feature spec §13.4)

/** The usual direction of a nutrient: the list's, or something to reach for one of the member's own. */
function usualDirection(key: string) {
  return NUTRIENTS.find((n) => n.key === key)?.direction ?? "minimum";
}

/**
 * The settings for what the screen chose: what Today shows, and each
 * direction the member changed from the usual. `real` names the server's key
 * for a nutrient the screen made.
 */
export function withNutrients(
  settings: Settings,
  list: NutrientSetting[],
  shown: string[],
  real: (key: string) => string,
): Settings {
  const directions: Settings["directions"] = {};
  for (const n of list) {
    if (n.direction !== usualDirection(n.key)) directions[real(n.key) as NutrientKey] = n.direction;
  }
  return { ...settings, shown: shown.map(real) as NutrientKey[], directions };
}

function NutrientsContent({ me }: { me: MeResponse }) {
  const profileId = me.member.id;
  const online = useOnline();
  const settings = useSettings(profileId);
  const custom = useCustomNutrients(profileId);
  const save = useSave(profileId);
  const idFor = useIds();
  const [deleting, setDeleting] = useState<string | null>(null);
  const waiting = waitFor([settings, custom]);
  if (waiting || !settings.data || !custom.data) return waiting;
  const { settings: current, version } = settings.data;
  const own = custom.data.nutrients;

  const onSave = (list: NutrientSetting[], shown: string[]) =>
    void save.run(async () => {
      const made = new Map<string, string>();
      for (const n of list) {
        if (n.group !== "custom" || own.some((o) => o.key === n.key)) continue;
        const { nutrient } = await createCustomNutrient(profileId, {
          id: idFor(n.key),
          name: n.name ?? "",
          unit: n.unit as "g" | "mg" | "ug",
          sort: own.length + made.size,
        });
        made.set(n.key, nutrient.key);
      }
      const real = (key: string) => made.get(key) ?? key;
      await putSettings(profileId, {
        version,
        settings: withNutrients(current, list, shown, real),
      });
    });

  const onConfirmDelete = (key: string) => {
    setDeleting(null);
    const saved = own.find((o) => o.key === key);
    if (!saved) {
      save.setRound((n) => n + 1);
      return;
    }
    void save.run(async () => {
      await deleteCustomNutrient(profileId, saved.id);
      // What Today shows and the directions forget it too.
      const { [key as NutrientKey]: _gone, ...directions } = current.directions;
      await putSettings(profileId, {
        version,
        settings: { ...current, shown: current.shown.filter((k) => k !== key), directions },
      });
    });
  };

  return (
    <NutrientSettingsScreen
      key={save.round}
      nutrients={nutrientSettings(current, own)}
      shown={current.shown}
      deleting={deleting}
      status={save.status}
      offline={!online}
      onDelete={setDeleting}
      onCloseDelete={() => setDeleting(null)}
      onConfirmDelete={onConfirmDelete}
      onSave={onSave}
    />
  );
}

export function NutrientSettingsPage() {
  return (
    <SettingsFrame title={strings.settings.rows.nutrients}>
      {(me) => <NutrientsContent me={me} />}
    </SettingsFrame>
  );
}

// Water containers (feature spec §13.5)

function containerOf(container: ServerContainer): WaterContainer {
  return {
    id: container.id,
    name: container.name,
    sizeMl: container.volumeMl,
    countsAs: container.hydrationFactor,
  };
}

function ContainersContent({ me }: { me: MeResponse }) {
  const profileId = me.member.id;
  const online = useOnline();
  const containers = useContainers(profileId);
  const settings = useSettings(profileId);
  const save = useSave(profileId);
  const idFor = useIds();
  const waiting = waitFor([containers, settings]);
  if (waiting || !containers.data) return waiting;
  const saved = [...containers.data.containers].sort((a, b) => a.sort - b.sort);

  const onSave = (list: WaterContainer[]) =>
    void save.run(async () => {
      // Deleted first, so a full list has room for a new one. Water logged with one stays.
      for (const was of saved) {
        if (!list.some((c) => c.id === was.id)) await deleteContainer(profileId, was.id);
      }
      for (const [sort, item] of list.entries()) {
        const was = saved.find((c) => c.id === item.id);
        if (!was) {
          await createContainer(profileId, {
            id: idFor(item.id),
            name: item.name,
            volumeMl: item.sizeMl,
            hydrationFactor: item.countsAs,
            sort,
          });
        } else if (was.sort !== sort) {
          await updateContainer(profileId, was.id, { version: was.version, sort });
        }
      }
    });

  return (
    <ContainersScreen
      key={save.round}
      containers={saved.map(containerOf)}
      unit={(settings.data?.settings ?? DEFAULT_SETTINGS).units.water}
      status={save.status}
      offline={!online}
      onSave={onSave}
    />
  );
}

export function ContainersSettingsPage() {
  return (
    <SettingsFrame title={strings.settings.rows.containers}>
      {(me) => <ContainersContent me={me} />}
    </SettingsFrame>
  );
}
