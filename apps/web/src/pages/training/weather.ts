import {
  convertTemperature,
  type ForecastHour,
  type Settings,
  skyOf,
  type TemperatureUnit,
  type Weather,
  windOf,
} from "@fitnessflare/schema";
import { strings } from "../../strings";
import { localOf } from "../check-in/format";

/*
 * The weather in words (T3.27, feature spec §75.2): one line, "54 °F · light
 * wind, 6 mph · cloudy", from what the server keeps in Celsius, metres a
 * second and the service's code. The temperature is in the member's
 * Check-in unit and the wind by their distance unit (§60.3); both whole.
 */

const w = strings.weather;

export type WeatherUnits = { temperature: TemperatureUnit; distance: "mi" | "km" };

export function weatherUnitsOf(settings: Settings): WeatherUnits {
  return { temperature: settings.units.temperature, distance: settings.units.distance ?? "mi" };
}

/** Metres a second in miles an hour, and in kilometres an hour. */
const MPH_PER_MS = 3600 / 1609.344;
const KMH_PER_MS = 3.6;

/** Rounds to a whole number, writing a rounded -0 as 0. */
const whole = (value: number) => String(Math.round(value) + 0);

/** The weather's one line, or null for a code with no word (never guessed). */
export function weatherLine(weather: Weather, units: WeatherUnits): string | null {
  const sky = skyOf(weather.code);
  if (sky === null) return null;
  const degrees = convertTemperature(weather.temperatureC, "c", units.temperature);
  const speed = weather.windMs * (units.distance === "mi" ? MPH_PER_MS : KMH_PER_MS);
  return w.line(
    w.temperature[units.temperature](whole(degrees)),
    w.wind(w.winds[windOf(weather.windMs)], w.speed[units.distance](whole(speed))),
    w.skies[sky],
  );
}

/** A forecast's hours as a session's screen draws them: the local hour and the line. */
export function forecastOf(
  hours: readonly ForecastHour[],
  units: WeatherUnits,
  timeZone: string,
): { time: string; line: string }[] {
  return hours.flatMap((hour) => {
    const line = weatherLine(hour, units);
    return line === null ? [] : [{ time: localOf(hour.at, timeZone).slice(11, 16), line }];
  });
}
