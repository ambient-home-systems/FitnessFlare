import type { LocalDate } from "@fitnessflare/schema";
import { useMemo, useState } from "react";
import { useCheckInDay } from "../../api/checkIn";
import { useProfile } from "../../api/goals";
import { useSettings } from "../../api/today";
import { useRefresh } from "../foods/shared";
import { phoneTimeZone } from "../today/useToday";
import { CheckInCard } from "./CheckInCard";
import { type CheckInSheet, CheckInSheets, type CheckInUndo } from "./CheckInSheets";
import { checkInDay, under18On } from "./fromServer";
import type { CheckInDay, CheckInThing } from "./types";

/** What to show, under More (§29.1). */
export const WHAT_TO_SHOW = { to: "/more/check-in" };

/** The sheet a row opens (§20.1); null for a thing this release does not connect. */
export function sheetFor(thing: CheckInThing, date: LocalDate): CheckInSheet | null {
  if (thing === "weight") return { kind: "weight", date };
  if (thing === "measurements") return { kind: "measurements", date };
  if (thing === "vitals") return { kind: "vitals", date };
  return null;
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
  }, [day.data, day.isError, settings.data, settings.isError, profile.data, today, date]);

  if (shaped === null) return null;
  return (
    <>
      <CheckInCard
        day={shaped}
        offline={!online}
        setUp={WHAT_TO_SHOW}
        onOpen={(thing) => setSheet(sheetFor(thing, date))}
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
