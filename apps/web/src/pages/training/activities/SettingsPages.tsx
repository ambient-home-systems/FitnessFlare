import {
  DEFAULT_SETTINGS as DEFAULT,
  type MeResponse,
  newId,
  type Shoe,
  type ShoeResponse,
  trainingSettingsOf,
  type ZoneSettings,
} from "@fitnessflare/schema";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import {
  createShoe,
  deleteShoe,
  putMapSettings,
  updateShoe,
  useLatestRestingHeartRate,
  useLatestTests,
  useMapFile,
  useMapSettings,
  useShoeActivities,
  useShoes,
} from "../../../api/activities";
import { conflictOf } from "../../../api/foods";
import { useProfile } from "../../../api/goals";
import { keys } from "../../../api/queries";
import { putSettings } from "../../../api/settings";
import { useSettings } from "../../../api/today";
import { useOnline } from "../../../api/useOnline";
import { putWeatherSettings, useWeatherSettings } from "../../../api/weather";
import { SignedInFrame } from "../../../shell/SignedInFrame";
import { strings } from "../../../strings";
import type { Target } from "../../../ui/AppLink";
import { Card } from "../../../ui/Card";
import { ScreenProblem } from "../../../ui/ScreenProblem";
import { Skeleton } from "../../../ui/Skeleton";
import { useLeaveGuard } from "../../foods/useLeaveGuard";
import { AdminOnly } from "../../household/AdminOnly";
import { WeatherSettingsScreen } from "../../household/WeatherSettingsScreen";
import { useToday } from "../../today/useToday";
import { trainingLinks } from "../links";
import { PLACE_BACK, TrainingFrame } from "../TrainingPages";
import { useTrainingRefresh } from "../useTrainingData";
import {
  activityUnitsOf,
  pairOf,
  shoeDraftOf,
  shoeFieldsOf,
  summaryOf,
  usualHeld,
} from "./fromServer";
import { MapSettingsScreen } from "./MapSettingsScreen";
import { ShoeEditorScreen, ShoeScreen, ShoesScreen } from "./ShoeScreens";
import type { ShoeDraft, ZonesHave } from "./types";
import { ZonesScreen } from "./ZonesScreen";

/*
 * Shoes, heart-rate zones and Map under More on real data (T3.24; feature
 * spec §66.2, §67, §68). Shoes are kept on the phone; a pair's activities,
 * the zones' inputs and the map's settings need a connection.
 */

const a = strings.activities;
const SHOES_BACK = { label: a.shoes.title, target: trainingLinks.shoes };

type Navigate = ReturnType<typeof useNavigate>;
const go = (navigate: Navigate, target: Target, replace = false) =>
  void navigate({ to: target.to, search: target.search, replace } as never);

function Loading() {
  return (
    <Card>
      <span className="sr-only">{strings.common.loading}</span>
      <Skeleton className="h-6 w-2/3" />
      <Skeleton className="mt-3 h-6 w-1/2" />
    </Card>
  );
}

// Shoes (§68).

/** Pairs in use first, the most recently used first; then the retired ones. */
function ordered(shoes: readonly Shoe[]): Shoe[] {
  return [...shoes].sort((x, y) => {
    if ((x.retiredOn === null) !== (y.retiredOn === null)) return x.retiredOn === null ? -1 : 1;
    return (y.lastUsed ?? y.startedOn).localeCompare(x.lastUsed ?? x.startedOn);
  });
}

function ShoesContent({ me }: { me: MeResponse }) {
  const profileId = me.member.id;
  const online = useOnline();
  const settings = useSettings(profileId);
  const shoes = useShoes(profileId);
  const units = activityUnitsOf(settings.data?.settings ?? DEFAULT);
  return (
    <ShoesScreen
      pairs={
        shoes.data
          ? ordered(shoes.data.shoes).map((shoe) => pairOf(shoe, trainingLinks.shoe(shoe.id)))
          : shoes.isError
            ? "failed"
            : "loading"
      }
      units={units}
      offline={!online}
      links={{ new: trainingLinks.newShoe }}
      onRetry={() => void shoes.refetch()}
    />
  );
}

export function ShoesPage() {
  return (
    <TrainingFrame title={a.shoes.title} back={PLACE_BACK}>
      {(me) => <ShoesContent key={me.member.id} me={me} />}
    </TrainingFrame>
  );
}

function ShoeContent({ me, id }: { me: MeResponse; id: string }) {
  const profileId = me.member.id;
  const navigate = useNavigate();
  const online = useOnline();
  const today = useToday();
  const refresh = useTrainingRefresh(profileId);
  const settings = useSettings(profileId);
  const shoes = useShoes(profileId);
  const activities = useShoeActivities(profileId, id);
  const [sheet, setSheet] = useState<"retire" | "delete" | null>(null);
  const units = activityUnitsOf(settings.data?.settings ?? DEFAULT);
  const shoe = shoes.data?.shoes.find((pair) => pair.id === id) ?? null;
  if (!shoes.data) {
    return shoes.isError ? (
      <ScreenProblem
        title={a.shoes.failed.title}
        body={a.shoes.failed.body}
        onRetry={() => void shoes.refetch()}
      />
    ) : (
      <Loading />
    );
  }
  if (shoe === null)
    return <ScreenProblem title={a.shoes.failed.title} body={a.shoes.failed.body} />;
  const change = (retiredOn: string | null) => {
    setSheet(null);
    void updateShoe(profileId, id, {
      version: shoe.version,
      ...shoeFieldsOf(shoeDraftOf(shoe, today, units.distance), units.distance, retiredOn),
      // Exact stored distances, not the draft's rounding.
      startDistanceM: shoe.startDistanceM,
      targetDistanceM: shoe.targetDistanceM,
    }).finally(() => void refresh());
  };
  return (
    <ShoeScreen
      pair={pairOf(shoe, trainingLinks.shoe(shoe.id))}
      activities={(activities.data?.activities ?? []).map((activity) =>
        summaryOf(activity, me.member.timeZone, trainingLinks.activity(activity.id)),
      )}
      units={units}
      today={today}
      sheet={sheet}
      offline={!online}
      links={{ edit: trainingLinks.editShoe(id) }}
      onAskRetire={() => setSheet("retire")}
      onRetire={(day) => change(day)}
      onUseAgain={() => change(null)}
      onAskDelete={() => setSheet("delete")}
      onDelete={() => {
        setSheet(null);
        void deleteShoe(profileId, id).then(() => {
          void refresh();
          go(navigate, trainingLinks.shoes, true);
        });
      }}
      onCloseSheet={() => setSheet(null)}
    />
  );
}

export function ShoePage({ id }: { id: string }) {
  return (
    <TrainingFrame title={a.shoes.title} back={SHOES_BACK}>
      {(me) => <ShoeContent key={`${me.member.id}-${id}`} me={me} id={id} />}
    </TrainingFrame>
  );
}

function ShoeEditorContent({ me, id }: { me: MeResponse; id: string | null }) {
  const profileId = me.member.id;
  const navigate = useNavigate();
  const online = useOnline();
  const today = useToday();
  const queryClient = useQueryClient();
  const refresh = useTrainingRefresh(profileId);
  const settings = useSettings(profileId);
  const shoes = useShoes(profileId);
  const units = activityUnitsOf(settings.data?.settings ?? DEFAULT);
  const [newPairId] = useState(() => newId());
  const [status, setStatus] = useState<"ready" | "saving" | "failed" | "conflict">("ready");
  const [restart, setRestart] = useState<{ shoe: Shoe; key: number } | null>(null);
  const read = id === null ? null : (shoes.data?.shoes.find((pair) => pair.id === id) ?? null);
  const shoe = restart?.shoe ?? read;
  const first = shoeDraftOf(shoe, today, units.distance);
  const guard = useLeaveGuard<ShoeDraft>();

  if (id !== null && !shoes.data) {
    return shoes.isError ? (
      <ScreenProblem
        title={a.shoes.failed.title}
        body={a.shoes.failed.body}
        onRetry={() => void shoes.refetch()}
      />
    ) : (
      <Loading />
    );
  }
  if (id !== null && shoe === null) {
    return <ScreenProblem title={a.shoes.failed.title} body={a.shoes.failed.body} />;
  }

  const save = (draft: ShoeDraft) => {
    setStatus("saving");
    const fields = shoeFieldsOf(draft, units.distance, shoe?.retiredOn ?? null);
    const request: Promise<ShoeResponse> = shoe
      ? updateShoe(profileId, shoe.id, { version: shoe.version, ...fields })
      : createShoe(profileId, { id: newPairId, ...fields });
    request
      .then(({ shoe: saved }) => {
        guard.allow();
        void refresh();
        go(navigate, trainingLinks.shoe(saved.id), true);
      })
      .catch((error) => {
        const now = conflictOf(error, (body) => (body as { shoe?: Shoe }).shoe ?? null);
        if (now) {
          guard.forget();
          queryClient.setQueryData(keys.shoes(profileId), (was: { shoes: Shoe[] } | undefined) =>
            was ? { shoes: was.shoes.map((pair) => (pair.id === now.id ? now : pair)) } : was,
          );
          setRestart({ shoe: now, key: (restart?.key ?? 0) + 1 });
          setStatus("conflict");
        } else {
          setStatus("failed");
        }
      });
  };

  return (
    <ShoeEditorScreen
      key={restart?.key ?? 0}
      initial={first}
      units={units}
      today={today}
      usualHeld={usualHeld(shoes.data?.shoes ?? [], shoe?.id ?? null)}
      savedUsual={shoe?.usual ?? null}
      status={status}
      offline={!online}
      confirmDiscard={guard.confirmDiscard}
      onChange={guard.onChange}
      onSave={save}
      onKeepEditing={guard.onKeepEditing}
      onDiscard={guard.onDiscard}
    />
  );
}

export function ShoeEditorPage({ id }: { id: string | null }) {
  return (
    <TrainingFrame
      title={id === null ? a.shoes.editor.newTitle : a.shoes.editor.editTitle}
      back={id === null ? SHOES_BACK : { label: a.shoes.title, target: trainingLinks.shoe(id) }}
    >
      {(me) => <ShoeEditorContent key={`${me.member.id}-${id ?? "new"}`} me={me} id={id} />}
    </TrainingFrame>
  );
}

// Heart-rate zones (§67).

function ZonesContent({ me }: { me: MeResponse }) {
  const profileId = me.member.id;
  const online = useOnline();
  const today = useToday();
  const queryClient = useQueryClient();
  const settings = useSettings(profileId);
  const profile = useProfile(profileId, today);
  const tests = useLatestTests(profileId);
  const resting = useLatestRestingHeartRate(profileId, today);
  const [status, setStatus] = useState<"ready" | "saving" | "saved" | "failed">("ready");
  if (!settings.data || profile.data === undefined) {
    return settings.isError || profile.isError ? (
      <ScreenProblem
        title={a.activity.failed.title}
        body={a.activity.failed.body}
        onRetry={() => {
          void settings.refetch();
          void profile.refetch();
        }}
      />
    ) : (
      <Loading />
    );
  }
  const tested = tests.data?.latest.max_heart_rate ?? null;
  const have: ZonesHave = {
    birthDate: profile.data?.profile?.birthDate ?? null,
    testedMax: tested ? { beats: tested.value, date: tested.localDate } : null,
    restingFromCheckIn: resting.data ?? null,
  };
  const training = trainingSettingsOf(settings.data.settings);
  const save = (zones: ZoneSettings) => {
    if (!settings.data) return;
    setStatus("saving");
    const next = { ...settings.data.settings, training: { ...training, zones } };
    putSettings(profileId, { version: settings.data.version, settings: next })
      .then((saved) => {
        queryClient.setQueryData(keys.settings(profileId), saved);
        setStatus("saved");
      })
      .catch(() => {
        setStatus("failed");
        void settings.refetch();
      });
  };
  return (
    <ZonesScreen
      settings={training.zones}
      have={have}
      today={today}
      status={status}
      offline={!online}
      onSave={save}
    />
  );
}

export function ZonesPage() {
  return (
    <TrainingFrame
      title={a.zones.title}
      back={{ label: strings.trainingSettings.title, target: trainingLinks.settings }}
    >
      {(me) => <ZonesContent key={me.member.id} me={me} />}
    </TrainingFrame>
  );
}

// Map, under More (§66.2), for the owner and admins.

function MapContent({ me }: { me: MeResponse }) {
  const profileId = me.member.id;
  const online = useOnline();
  const queryClient = useQueryClient();
  const file = useMapFile(profileId);
  const settings = useMapSettings(profileId);
  const [status, setStatus] = useState<"ready" | "saving" | "failed">("ready");
  if (file.data === undefined || settings.data === undefined) {
    return file.isError || settings.isError ? (
      <ScreenProblem
        title={a.map.loadFailed.title}
        body={a.map.loadFailed.body}
        onRetry={() => {
          void file.refetch();
          void settings.refetch();
        }}
      />
    ) : (
      <Loading />
    );
  }
  const found = file.data.file;
  return (
    <MapSettingsScreen
      file={
        found
          ? {
              sizeBytes: found.sizeBytes,
              area: a.map.areaOf(found.bounds),
              bounds: found.bounds,
              credit: settings.data.credit,
            }
          : null
      }
      on={settings.data.on}
      status={status}
      offline={!online}
      onSave={(change) => {
        setStatus("saving");
        putMapSettings({ on: change.on, credit: change.credit.trim() })
          .then((saved) => {
            queryClient.setQueryData(keys.mapSettings(profileId), saved);
            void queryClient.invalidateQueries({ queryKey: keys.map(profileId) });
            setStatus("ready");
          })
          .catch(() => setStatus("failed"));
      }}
    />
  );
}

export function MapSettingsPage() {
  return (
    <SignedInFrame
      place="more"
      title={a.map.title}
      back={{ label: strings.more.title, target: { to: "/more" } }}
    >
      {(me) => (
        <AdminOnly me={me}>
          <MapContent key={me.member.id} me={me} />
        </AdminOnly>
      )}
    </SignedInFrame>
  );
}

// Weather, under More (§75.2), for the owner and admins.

function WeatherContent({ me }: { me: MeResponse }) {
  const profileId = me.member.id;
  const online = useOnline();
  const queryClient = useQueryClient();
  const settings = useWeatherSettings(profileId);
  const [status, setStatus] = useState<"ready" | "saving" | "saved" | "failed">("ready");
  if (settings.data === undefined) {
    return settings.isError ? (
      <ScreenProblem
        title={strings.weather.loadFailed.title}
        body={strings.weather.loadFailed.body}
        onRetry={() => void settings.refetch()}
      />
    ) : (
      <Loading />
    );
  }
  return (
    <WeatherSettingsScreen
      on={settings.data.on}
      status={status}
      offline={!online}
      onChange={(on) => {
        setStatus("saving");
        putWeatherSettings(on)
          .then((saved) => {
            queryClient.setQueryData(keys.weatherSettings(profileId), saved);
            // The member's own switch and a forecast follow the install's.
            void queryClient.invalidateQueries({ queryKey: keys.weather(profileId) });
            void queryClient.invalidateQueries({ queryKey: keys.forecast(profileId) });
            setStatus("saved");
          })
          .catch(() => setStatus("failed"));
      }}
    />
  );
}

export function WeatherSettingsPage() {
  return (
    <SignedInFrame
      place="more"
      title={strings.weather.title}
      back={{ label: strings.more.title, target: { to: "/more" } }}
    >
      {(me) => (
        <AdminOnly me={me}>
          <WeatherContent key={me.member.id} me={me} />
        </AdminOnly>
      )}
    </SignedInFrame>
  );
}
