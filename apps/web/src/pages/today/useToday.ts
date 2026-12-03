import { type LocalDate, localDateOf } from "@fitnessflare/schema";
import { useEffect, useState } from "react";

/**
 * The phone's today (feature spec §1.2), read again whenever the app comes
 * back to the front, so opening it on a later day shows the new day.
 */
export function useToday(): LocalDate {
  const [today, setToday] = useState(() => localDateOf(new Date()));
  useEffect(() => {
    const check = () => setToday(localDateOf(new Date()));
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    // Past midnight with the app open, the next minute's check finds the new day.
    const timer = window.setInterval(check, 60_000);
    return () => {
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
      window.clearInterval(timer);
    };
  }, []);
  return today;
}

/** The phone's own time zone, which `localDateOf()` reads the day in. */
export function phoneTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}
