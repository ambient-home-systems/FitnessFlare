import {
  climbIn,
  clockText,
  convert,
  dayPartOf,
  distanceIn,
  formatAmount,
  paceOrSpeed,
  type Sport,
} from "@fitnessflare/schema";
import { strings } from "../../../strings";
import type { ActivityUnits } from "./types";

/*
 * An activity's numbers as words, in the member's units (feature spec
 * §60.3). Every number arrives in its stored unit and is converted only
 * here, for display.
 */

const t = strings.activities;

const fixed = (value: number, decimals: number) =>
  value.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

/** A distance to two decimals: "3.11 mi", "5.00 km". */
export function distanceText(metres: number, unit: ActivityUnits["distance"]): string {
  return t.distance(fixed(distanceIn(metres, unit), 2), unit);
}

/** A whole number of miles or kilometres, for a mark or a scale bar: "1 mi". */
export function wholeDistance(value: number, unit: ActivityUnits["distance"]): string {
  return t.distance(value.toLocaleString("en-US", { maximumFractionDigits: 2 }), unit);
}

/** Climb or elevation, whole: feet with miles, metres with kilometres. */
export function climbText(metres: number, unit: ActivityUnits["distance"]): string {
  const climb = climbIn(metres, unit);
  return t.climb(Math.round(climb.value).toLocaleString("en-US"), climb.unit);
}

/** A sport's pace or speed: "9:59 /mi", "2:05 /100 yd", "15.2 mph". Null with no distance. */
export function paceText(
  sport: Sport,
  metres: number | null,
  seconds: number,
  unit: ActivityUnits["distance"],
): string | null {
  const value = paceOrSpeed(sport, metres, seconds, unit);
  if (value === null) return null;
  if (value.kind === "speed") return t.speed[value.unit](fixed(value.value, 1));
  return t.pace[value.per](clockText(value.seconds));
}

/** Whether a sport is shown by its speed rather than its pace. */
export function showsSpeed(sport: Sport): boolean {
  return sport === "ride" || sport === "other";
}

/** Energy in the member's unit, with its symbol: "412 kcal". */
export function energyText(kcal: number, unit: ActivityUnits["energy"]): string {
  const value = convert(kcal, "kcal", unit);
  return `${formatAmount(value, unit)} ${strings.units[unit]}`;
}

/** A time as a clock: "31:04", "1:04:32". */
export { clockText };

/** The name an activity gets with none of its own: "Morning run". */
export function defaultName(sport: Sport, hour: number): string {
  return t.defaultName(dayPartOf(hour), sport);
}

/** A list row's words: "Morning run · 3.11 mi · 31:04". */
export function rowText(
  name: string,
  distanceM: number | null,
  movingS: number,
  unit: ActivityUnits["distance"],
): string {
  return t.row(name, distanceM === null ? null : distanceText(distanceM, unit), clockText(movingS));
}

const DAY_MONTH = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

/** A day as "3 Nov", inside a sentence. */
export function dayMonth(date: string): string {
  return DAY_MONTH.format(new Date(`${date}T12:00:00Z`));
}
