import {
  addDays,
  type DayResponse,
  DiaryEntryResponse,
  type LocalDate,
  type MeResponse,
  newId,
  type DiaryEntry as ServerEntry,
} from "@fitnessflare/schema";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { prefetchRecentCheckIns } from "../../api/checkIn";
import { ApiError } from "../../api/client";
import { keys } from "../../api/queries";
import {
  addWater,
  changeWater,
  copyDay,
  deleteEntry,
  deleteWater,
  prefetchRecentDays,
  restoreEntries,
  updateEntry,
  useDay,
  useRecentFoods,
  useSettings,
} from "../../api/today";
import { useOnline } from "../../api/useOnline";
import { SignedInFrame } from "../../shell/SignedInFrame";
import { strings } from "../../strings";
import type { Target } from "../../ui/AppLink";
import { TodayCheckIn } from "../check-in/TodayCheckIn";
import { foodsLinks } from "../foods/shared";
import { goalsLinks } from "../goals/links";
import { TodayTraining } from "../training/TodayTraining";
import { AllNutrientsScreen } from "./AllNutrientsScreen";
import { DateStepper } from "./DayParts";
import { recentOf, todayDay } from "./fromDay";
import {
  copyMealsOf,
  TodayScreen,
  type TodaySheet,
  type TodayUndo,
  todayTitle,
} from "./TodayScreen";
import type { TodayDay } from "./types";
import { phoneTimeZone, useToday } from "./useToday";

/** How long the Undo band stays (feature spec §3.5). */
const UNDO_MS = 5000;

const dayLink = (date: LocalDate, today: LocalDate): Target =>
  date === today ? { to: "/today" } : { to: "/today", search: { date } };

/** The day on screen: `?date=`, or the phone's today. */
function useShownDay(date: LocalDate | undefined) {
  const today = useToday();
  return { today, date: date ?? today };
}

/**
 * Today's data for one member and day: the day view, settings and recent
 * foods, mapped to what the screen draws. Loading until all three are in;
 * failed if any failed and nothing is saved to show.
 */
function useTodayDay(profileId: string, date: LocalDate, today: LocalDate, enabled = true) {
  const day = useDay(profileId, date, enabled);
  const settings = useSettings(profileId);
  const recent = useRecentFoods(profileId, today);
  const shaped = useMemo((): TodayDay | "loading" | "failed" => {
    if (day.data && settings.data) {
      return todayDay({
        day: day.data,
        settings: settings.data.settings,
        today,
        timeZone: phoneTimeZone(),
        // Without recent foods the coach still speaks; it suggests nothing.
        recent: recent.data ? recentOf(recent.data.foods) : [],
      });
    }
    return day.isError || settings.isError ? "failed" : "loading";
  }, [day.data, day.isError, settings.data, settings.isError, recent.data, today]);
  const retry = () => {
    void day.refetch();
    void settings.refetch();
  };
  // A member who does not track food sees Today without it (T3.12, feature spec §39).
  const food = settings.data?.settings.food ?? true;
  return { shaped, raw: day.data, retry, food };
}

type Undo = { view: TodayUndo; run: () => Promise<unknown> };

function TodayContent({ me, date, today }: { me: MeResponse; date: LocalDate; today: LocalDate }) {
  const profileId = me.member.id;
  const queryClient = useQueryClient();
  const online = useOnline();
  const { shaped, raw, retry, food } = useTodayDay(profileId, date, today);
  const [sheet, setSheet] = useState<TodaySheet | null>(null);
  const [undo, setUndo] = useState<Undo | null>(null);
  const copyKey = useRef(newId());
  const dayKey = keys.day(profileId, date);

  // The days before today are fetched ahead while there is a connection, so
  // that they open without one (T1.21).
  useEffect(() => {
    if (online) {
      prefetchRecentDays(queryClient, profileId, today);
      prefetchRecentCheckIns(queryClient, profileId, today);
    }
  }, [online, queryClient, profileId, today]);

  // The band goes after five seconds; a new one starts the count again.
  useEffect(() => {
    if (!undo) return;
    const timer = window.setTimeout(() => setUndo(null), UNDO_MS);
    return () => window.clearTimeout(timer);
  }, [undo]);

  const refresh = useCallback(
    () => queryClient.invalidateQueries({ queryKey: [profileId] }),
    [queryClient, profileId],
  );
  /** Changes the saved day at once, before the server answers. */
  const edit = (change: (day: DayResponse) => DayResponse) =>
    queryClient.setQueryData<DayResponse>(dayKey, (day) => (day ? change(day) : day));

  const copyFrom = sheet?.kind === "copy" ? sheet.from : addDays(date, -1);
  const fromDay = useTodayDay(profileId, copyFrom, today, sheet?.kind === "copy");

  const entryById = (id: string): ServerEntry | undefined => raw?.entries.find((e) => e.id === id);

  const removeEntries = async (gone: ServerEntry[], view: TodayUndo) => {
    const ids = new Set(gone.map((e) => e.id));
    setSheet(null);
    edit((day) => ({ ...day, entries: day.entries.filter((e) => !ids.has(e.id)) }));
    try {
      await Promise.all(gone.map((e) => deleteEntry(profileId, e.id)));
      setUndo({ view, run: () => restoreEntries(profileId, gone) });
    } finally {
      void refresh();
    }
  };

  const logWater = async (body: { amountMl?: number; containerId?: string }, ml: number) => {
    const id = newId();
    setSheet((now) => (now?.kind === "water" ? { ...now, busy: true } : now));
    try {
      await addWater(profileId, { id, localDate: date, ...body });
      setSheet((now) => (now?.kind === "water" ? null : now));
      setUndo({ view: { kind: "water", ml }, run: () => deleteWater(profileId, id) });
    } catch {
      setSheet((now) => (now?.kind === "water" ? { ...now, busy: false } : now));
    } finally {
      void refresh();
    }
  };

  const screenSheet: TodaySheet | null =
    sheet?.kind === "copy"
      ? {
          ...sheet,
          meals: typeof fromDay.shaped === "object" ? copyMealsOf(fromDay.shaped) : "loading",
          status: fromDay.shaped === "failed" ? "failed" : sheet.status,
        }
      : sheet;

  return (
    <TodayScreen
      day={shaped}
      food={food}
      offline={!online}
      sheet={screenSheet}
      undo={undo?.view ?? null}
      checkIn={
        <TodayCheckIn
          profileId={profileId}
          date={date}
          today={today}
          online={online}
          onUndo={(next) =>
            setUndo({ view: { kind: "checkIn", message: next.message }, run: next.run })
          }
        />
      }
      training={
        <TodayTraining
          profileId={profileId}
          date={date}
          today={today}
          timeZone={me.member.timeZone}
        />
      }
      links={{
        addFood: (mealId) => ({ to: "/log", search: { date, meal: mealId } }),
        profile: goalsLinks.profile,
        goal: goalsLinks.goals,
        // Goals under More is one tap from here (decision 6, feature spec §19).
        goals: goalsLinks.fromToday,
        dayGoal: goalsLinks.editDay(date),
        allNutrients: { to: "/today/nutrients", ...(date === today ? {} : { search: { date } }) },
        food: (entry) => (entry.foodId ? foodsLinks.food(entry.foodId) : null),
      }}
      actions={{
        onRetry: retry,
        onOpenSheet: (next) => {
          if (next.kind === "copy") copyKey.current = newId();
          setSheet(next.kind === "copy" ? { ...next, from: addDays(date, -1) } : next);
        },
        onCloseSheet: () => setSheet(null),
        onKeepEditing: () =>
          setSheet((now) => (now?.kind === "entry" ? { ...now, confirmDiscard: false } : now)),
        onSaveEntry: (id, change) => {
          const entry = entryById(id);
          if (!entry) return;
          setSheet({ kind: "entry", id, status: "saving" });
          updateEntry(profileId, id, {
            version: entry.version,
            quantity: change.quantity,
            measure: change.measure,
            mealTypeId: change.mealId,
            note: change.note,
          })
            .then(({ entry: saved }) => {
              edit((day) => ({
                ...day,
                entries: day.entries.map((e) => (e.id === id ? saved : e)),
              }));
              setSheet(null);
            })
            .catch((error: unknown) => {
              const now = DiaryEntryResponse.safeParse(
                error instanceof ApiError && error.status === 409 ? error.body : null,
              );
              if (now.success) {
                // Changed on another device: show it as it now stands, and say so.
                edit((day) => ({
                  ...day,
                  entries: day.entries.map((e) => (e.id === id ? now.data.entry : e)),
                }));
              }
              setSheet({ kind: "entry", id, status: now.success ? "conflict" : "failed" });
            })
            .finally(() => void refresh());
        },
        onDeleteEntry: (id) => {
          const entry = entryById(id);
          if (entry) void removeEntries([entry], { kind: "entry", name: entry.name });
        },
        onDeleteMeal: (mealLogId) => {
          const group = raw?.entries.filter((e) => e.mealLogId === mealLogId) ?? [];
          const name = group[0]?.meal?.name ?? group[0]?.name ?? "";
          if (group.length > 0) void removeEntries(group, { kind: "meal", name });
        },
        onAddWater: (container) => {
          const mine = raw?.water.containers.some((c) => c.id === container.id) ?? false;
          void logWater(
            mine ? { containerId: container.id } : { amountMl: container.sizeMl },
            container.sizeMl * container.countsAs,
          );
        },
        onWaterAmount: (ml, editing) => {
          const entry = editing ? raw?.water.entries.find((w) => w.id === editing) : undefined;
          if (!entry) {
            void logWater({ amountMl: ml }, ml);
            return;
          }
          setSheet({ kind: "water", editing, busy: true });
          changeWater(profileId, entry.id, entry.version, ml)
            .then(() => setSheet({ kind: "waterEntries" }))
            .catch(() => setSheet({ kind: "water", editing, busy: false }))
            .finally(() => void refresh());
        },
        onDeleteWater: (id) => {
          const entry = raw?.water.entries.find((w) => w.id === id);
          if (!entry) return;
          edit((day) => ({
            ...day,
            water: { ...day.water, entries: day.water.entries.filter((w) => w.id !== id) },
          }));
          deleteWater(profileId, id)
            .then(() =>
              setUndo({
                view: { kind: "water", ml: entry.amountMl },
                // Sent back with its own ID and the amount it counted as, so no share is applied twice.
                run: () =>
                  addWater(profileId, {
                    id: entry.id,
                    localDate: entry.localDate,
                    amountMl: entry.amountMl,
                    containerId: entry.containerId,
                  }),
              }),
            )
            .finally(() => void refresh());
        },
        onCopyFrom: (from) =>
          setSheet((now) => (now?.kind === "copy" ? { ...now, from, status: "ready" } : now)),
        onCopy: (from, mealIds) => {
          setSheet((now) => (now?.kind === "copy" ? { ...now, status: "copying" } : now));
          copyDay(profileId, date, { from, mealTypeIds: mealIds }, copyKey.current)
            .then(() => setSheet(null))
            .catch(() =>
              setSheet((now) => (now?.kind === "copy" ? { ...now, status: "failed" } : now)),
            )
            .finally(() => void refresh());
        },
        onUndo: () => {
          const pending = undo;
          setUndo(null);
          if (pending) void pending.run().finally(() => void refresh());
        },
      }}
    />
  );
}

/** Today (feature spec §3), on the signed-in member's own data. */
export function TodayPage({ date: asked }: { date?: LocalDate }) {
  const navigate = useNavigate();
  const { today, date } = useShownDay(asked);
  return (
    <SignedInFrame
      place="today"
      title={todayTitle(date, today)}
      headerExtra={
        <DateStepper
          date={date}
          isToday={date === today}
          links={{
            previous: dayLink(addDays(date, -1), today),
            next: dayLink(addDays(date, 1), today),
            today: { to: "/today" },
          }}
          onPick={(picked) => void navigate(dayLink(picked, today) as never)}
        />
      }
    >
      {(me) => <TodayContent key={`${me.member.id}-${date}`} me={me} date={date} today={today} />}
    </SignedInFrame>
  );
}

/** All nutrients for the day (feature spec §3.7). */
export function AllNutrientsPage({ date: asked }: { date?: LocalDate }) {
  const { today, date } = useShownDay(asked);
  return (
    <SignedInFrame
      place="today"
      title={strings.today.allNutrients.title}
      back={{ label: strings.today.allNutrients.back, target: dayLink(date, today) }}
    >
      {(me) => <AllNutrients me={me} date={date} today={today} />}
    </SignedInFrame>
  );
}

function AllNutrients({ me, date, today }: { me: MeResponse; date: LocalDate; today: LocalDate }) {
  const { shaped, retry } = useTodayDay(me.member.id, date, today);
  return <AllNutrientsScreen day={shaped} onRetry={retry} />;
}
