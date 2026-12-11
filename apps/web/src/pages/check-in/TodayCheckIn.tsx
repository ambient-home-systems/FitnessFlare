import type { LocalDate } from "@fitnessflare/schema";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useCheckInDay } from "../../api/checkIn";
import { useProfile } from "../../api/goals";
import { useSettings } from "../../api/today";
import { useRefresh } from "../foods/shared";
import { phoneTimeZone } from "../today/useToday";
import { CheckInCard } from "./CheckInCard";
import { type CheckInSheet, CheckInSheets, type CheckInUndo } from "./CheckInSheets";
import { dayLinks } from "./DaySheets";
import { checkInDay, under18On } from "./fromServer";
import type { CheckInDay, CheckInThing } from "./types";

/** What to show, under More (§29.1). */
export const WHAT_TO_SHOW = { to: "/more/check-in" };

/** The sheet a row opens (§20.1); null for fasting and photos, which open screens. */
export function sheetFor(thing: CheckInThing, date: LocalDate): CheckInSheet | null {
  switch (thing) {
    case "weight":
    case "measurements":
    case "vitals":
    case "mood":
    case "sleep":
      return { kind: thing, date };
    case "mindfulness":
      return { kind: "mindful", date };
    default:
      return null;
  }
}

/**
 * Check-in on Today (feature spec §20; T2.18): the card under Water, fed by
 * the day's one answer, and the sheet a row opens. The card arrives apart
 * from the rest of Today and fails alone; while it is on its way nothing is
 * drawn in its place.
 */
export function TodayCheckIn({
  profileId,
  date,
  today,
  online,
  onUndo,
}: {
  profileId: string;
  date: LocalDate;
  today: LocalDate;
  online: boolean;
  onUndo: (undo: CheckInUndo) => void;
}) {
  const day = useCheckInDay(profileId, date);
  const settings = useSettings(profileId);
  const profile = useProfile(profileId, date);
  const refresh = useRefresh(profileId);
  const [sheet, setSheet] = useState<CheckInSheet | null>(null);
  const navigate = useNavigate();

  /**
   * A row pressed (§20.1). Photos open the day's photos. Fasting on today
   * opens the fast under way, or the start sheet; on another day, the
   * latest fast that started that day, or the sheet for a past fast.
   */
  const open = (thing: CheckInThing) => {
    if (thing === "photos") {
      void navigate(dayLinks.photos(date) as never);
      return;
    }
    if (thing === "fasting") {
      const answer = day.data;
      const isToday = date === today;
      const fast = isToday ? answer?.openFast : answer?.fasts.at(-1);
      if (fast) void navigate(dayLinks.fast(fast.id) as never);
      else setSheet({ kind: isToday ? "startFast" : "pastFast", date });
      return;
    }
    setSheet(sheetFor(thing, date));
  };

  // A fast under way counts on, drawn afresh each minute from its start (§20.1).
  const [minute, setMinute] = useState(0);
  const counting = date === today && Boolean(day.data?.openFast);
  useEffect(() => {
    if (!counting) return;
    const timer = window.setInterval(() => setMinute((n) => n + 1), 60_000);
    return () => window.clearInterval(timer);
  }, [counting]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `minute` draws the count again
  const shaped = useMemo((): CheckInDay | "failed" | null => {
    if (day.data && settings.data) {
      return checkInDay({
        answer: day.data,
        settings: settings.data.settings,
        today,
        now: new Date().toISOString(),
        timeZone: phoneTimeZone(),
        under18: under18On(profile.data?.profile ?? null, date),
      });
    }
    return day.isError || settings.isError ? "failed" : null;
  }, [day.data, day.isError, settings.data, settings.isError, profile.data, today, date, minute]);

  if (shaped === null) return null;
  return (
    <>
      <CheckInCard
        day={shaped}
        offline={!online}
        setUp={WHAT_TO_SHOW}
        onOpen={open}
        onRetry={() => {
          void day.refetch();
          void settings.refetch();
        }}
      />
      {sheet ? (
        <CheckInSheets
          profileId={profileId}
          sheet={sheet}
          today={today}
          online={online}
          refresh={refresh}
          onSheet={setSheet}
          onUndo={onUndo}
        />
      ) : null}
    </>
  );
}
