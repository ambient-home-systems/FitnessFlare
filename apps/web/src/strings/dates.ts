/**
 * Dates as the app shows them: "2 Nov 2026", the form the approved sketch
 * uses ("Mon 30 Nov"). Kept beside the words so that a translation could
 * change both together.
 */
const DAY = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/** A timestamp (ISO 8601 UTC) or a local date (`YYYY-MM-DD`) as a day, such as "2 Nov 2026". */
export function formatDay(value: string): string {
  // A local date is read as midnight UTC and shown in UTC, so it never moves a day.
  const date = new Date(value.length === 10 ? `${value}T00:00:00Z` : value);
  return DAY.format(date);
}
