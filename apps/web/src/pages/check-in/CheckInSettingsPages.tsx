import { customMeasurementKind, type MeResponse, newId } from "@fitnessflare/schema";
import { type ReactNode, useRef, useState } from "react";
import {
  categoryReadings,
  createCategory,
  deleteCategory,
  updateCategory,
  useCategories,
} from "../../api/checkIn";
import { useProfile } from "../../api/goals";
import { putSettings } from "../../api/settings";
import { useSettings } from "../../api/today";
import { useOnline } from "../../api/useOnline";
import { SignedInFrame } from "../../shell/SignedInFrame";
import { strings } from "../../strings";
import type { Target } from "../../ui/AppLink";
import { ItemState } from "../foods/FoodScreen";
import { useRefresh } from "../foods/shared";
import type { SaveStatus } from "../settings/SettingsScreens";
import { useToday } from "../today/useToday";
import { CategoriesScreen } from "./CategoriesScreen";
import { CheckInSettingsScreen, type SettingsView } from "./CheckInSettingsScreen";
import {
  CONNECTED_THINGS,
  checkInSettingsOf,
  toCategory,
  under18On,
  withCheckIn,
} from "./fromServer";
import { MoodTagsScreen } from "./MoodScreens";

const c = strings.checkIn;

/** What to show, and the part of it one thing opens to (§29.1). */
const whatToShow = (view?: Exclude<SettingsView, "main">): Target =>
  view ? { to: "/more/check-in", search: { view } } : { to: "/more/check-in" };
const CATEGORIES: Target = { to: "/more/check-in/categories" };

const TITLES: Record<SettingsView, string> = {
  main: c.settings.whatToShow,
  measurements: c.things.measurements,
  vitals: c.things.vitals,
  fasting: c.things.fasting,
};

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
  const [status, setStatus] = useState<SaveStatus>("ready");
  const [round, setRound] = useState(0);
  const run = async (work: () => Promise<unknown>) => {
    setStatus("saving");
    try {
      await work();
      await refresh();
      setRound((n) => n + 1);
      setStatus("saved");
      return true;
    } catch {
      // Changed elsewhere, perhaps: read it again. What was chosen stays on the screen.
      void refresh();
      setStatus("failed");
      return false;
    }
  };
  return { status, setStatus, round, run, refresh };
}

function WhatToShowContent({ me, view }: { me: MeResponse; view: SettingsView }) {
  const profileId = me.member.id;
  const today = useToday();
  const online = useOnline();
  const settings = useSettings(profileId);
  const categories = useCategories(profileId);
  const profile = useProfile(profileId, today);
  const save = useSave(profileId);
  const waiting = waitFor([settings, categories, profile]);
  if (waiting || !settings.data || !categories.data) return waiting;
  const { settings: current, version } = settings.data;
  const under18 = under18On(profile.data?.profile ?? null, today);
  return (
    <CheckInSettingsScreen
      key={`${view}-${save.round}`}
      settings={checkInSettingsOf(current, categories.data.categories, under18)}
      categories={categories.data.categories.map((category) => toCategory(category))}
      view={view}
      status={save.status}
      offline={!online}
      offered={CONNECTED_THINGS}
      links={{
        open: (next) => whatToShow(next),
        categories: CATEGORIES,
      }}
      onSave={(chosen) =>
        void save.run(() =>
          putSettings(profileId, { version, settings: withCheckIn(current, chosen) }),
        )
      }
    />
  );
}

/** What to show, under More (feature spec §29.1), on the member's own settings. */
export function WhatToShowPage({ view = "main" }: { view?: SettingsView }) {
  return (
    <SignedInFrame
      place="more"
      title={TITLES[view]}
      back={
        view === "main"
          ? { label: strings.more.title, target: { to: "/more" } }
          : { label: c.settings.back, target: whatToShow() }
      }
    >
      {(me) => <WhatToShowContent key={me.member.id} me={me} view={view} />}
    </SignedInFrame>
  );
}

type CategorySheet = { kind: "new" } | { kind: "delete"; id: string } | null;

function CategoriesContent({ me }: { me: MeResponse }) {
  const profileId = me.member.id;
  const online = useOnline();
  const categories = useCategories(profileId);
  const settings = useSettings(profileId);
  const save = useSave(profileId);
  const [sheet, setSheet] = useState<CategorySheet>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  /** The new category's ID, made once per sheet, so a Save sent again makes one. */
  const fresh = useRef(newId());

  const list = categories.data
    ? [...categories.data.categories].sort((a, b) => a.sort - b.sort)
    : undefined;
  const shown = categories.isError && !list ? "failed" : !list ? "loading" : list;
  const byId = (id: string) => list?.find((category) => category.id === id);

  return (
    <CategoriesScreen
      categories={
        typeof shown === "string"
          ? shown
          : shown.map((category) => toCategory(category, counts[category.id] ?? 0))
      }
      sheet={sheet}
      status={save.status === "saved" ? "ready" : save.status}
      offline={!online}
      onOpenNew={() => {
        fresh.current = newId();
        save.setStatus("ready");
        setSheet({ kind: "new" });
      }}
      onCreate={(made) =>
        void save
          .run(async () => {
            const id = fresh.current;
            await createCategory(profileId, {
              id,
              name: made.name,
              unit: made.unit,
              valueType: made.type,
              perDay: made.often === "daily" ? "one" : "many",
              sort: Math.min(list?.length ?? 0, 1000),
            });
            // A category made is one to measure: it joins the measurements sheet.
            const now = settings.data;
            if (now) {
              const kind = customMeasurementKind(id);
              const measurements = now.settings.checkIn.measurements;
              if (!measurements.includes(kind)) {
                await putSettings(profileId, {
                  version: now.version,
                  settings: {
                    ...now.settings,
                    checkIn: { ...now.settings.checkIn, measurements: [...measurements, kind] },
                  },
                });
              }
            }
          })
          .then((done) => done && setSheet(null))
      }
      onArchive={(id, archived) => {
        const category = byId(id);
        if (!category) return;
        void save
          .run(() => updateCategory(profileId, id, { version: category.version, archived }))
          .then((done) => done && setSheet(null));
      }}
      onAskDelete={(id) => {
        save.setStatus("ready");
        categoryReadings(profileId, id)
          .then(({ count }) => {
            setCounts((now) => ({ ...now, [id]: count }));
            setSheet({ kind: "delete", id });
          })
          .catch(() => save.setStatus("failed"));
      }}
      onDelete={(id) =>
        void save.run(() => deleteCategory(profileId, id)).then((done) => done && setSheet(null))
      }
      onCloseSheet={() => setSheet(null)}
      onRetry={() => void categories.refetch()}
    />
  );
}

/** Measurement categories, under More (feature spec §29.2), the member's own. */
export function CategoriesPage() {
  return (
    <SignedInFrame
      place="more"
      title={c.settings.categories}
      back={{ label: strings.more.title, target: { to: "/more" } }}
    >
      {(me) => <CategoriesContent key={me.member.id} me={me} />}
    </SignedInFrame>
  );
}

function MoodTagsContent({ me }: { me: MeResponse }) {
  const profileId = me.member.id;
  const online = useOnline();
  const settings = useSettings(profileId);
  const save = useSave(profileId);
  const waiting = waitFor([settings]);
  if (waiting || !settings.data) return waiting;
  const { settings: current, version } = settings.data;
  return (
    <MoodTagsScreen
      key={save.round}
      tags={current.checkIn.moodTags}
      status={save.status === "saved" ? "ready" : save.status}
      offline={!online}
      onSave={(tags) =>
        void save.run(() =>
          putSettings(profileId, {
            version,
            settings: { ...current, checkIn: { ...current.checkIn, moodTags: tags } },
          }),
        )
      }
    />
  );
}

/** Mood tags, under More (feature spec §29.3): the member's own list. Entries keep their words. */
export function MoodTagsPage() {
  return (
    <SignedInFrame
      place="more"
      title={c.settings.moodTags}
      back={{ label: strings.more.title, target: { to: "/more" } }}
    >
      {(me) => <MoodTagsContent key={me.member.id} me={me} />}
    </SignedInFrame>
  );
}
