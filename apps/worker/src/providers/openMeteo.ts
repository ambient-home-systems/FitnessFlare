import {
  type ActivityWeather,
  FORECAST_HOURS,
  type ForecastHour,
  WEATHER_PAST_DAYS,
  Weather,
  type WeatherPlace,
} from "@fitnessflare/schema";
import { type Fetch, PROVIDER_TIMEOUT_MS, runtimeFetch, userAgent } from "./shared";

/*
 * Open-Meteo (T3.27, feature spec §75.2, the Phase 3 plan's §10.2): the
 * weather at an hour and the next hours' forecast, from its forecast
 * address, which answers for the last three months and the days ahead. It
 * is sent a place already rounded to about a kilometre, the hours, and the
 * app's own name: nothing about who asked, and no contact. Its terms as read
 * are recorded in the plan's §2. A failure answers null (an activity's
 * weather) or `WeatherUnavailable` (a forecast), with a reason of a few
 * fixed words for the log.
 */

export const OPEN_METEO_FORECAST = "https://api.open-meteo.com/v1/forecast";

/** How long the service is waited for when an activity is saved: the save waits on it. */
export const WEATHER_TIMEOUT_MS = 4000;

const HOURLY = "temperature_2m,wind_speed_10m,weather_code";

export class WeatherUnavailable extends Error {}

/** Lets a test hand the service its own fetch; the Worker uses the real one. */
let weatherFetch: Fetch = runtimeFetch;
export function setWeatherFetch(next: Fetch | null) {
  weatherFetch = next ?? runtimeFetch;
}

/** An hour as the service writes it in GMT: `2026-12-20T14:00`. */
const hourText = (ms: number) => new Date(ms).toISOString().slice(0, 13).concat(":00");

const HOUR_MS = 60 * 60 * 1000;

function url(place: WeatherPlace, hours: Record<string, string>): string {
  const params = new URLSearchParams({
    latitude: place.lat.toFixed(2),
    longitude: place.lon.toFixed(2),
    hourly: HOURLY,
    wind_speed_unit: "ms",
    temperature_unit: "celsius",
    timezone: "GMT",
    ...hours,
  });
  return `${OPEN_METEO_FORECAST}?${params}`;
}

async function hoursFrom(place: WeatherPlace, hours: Record<string, string>, timeoutMs: number) {
  let response: Response;
  try {
    response = await weatherFetch(url(place, hours), {
      headers: { "User-Agent": userAgent(undefined), Accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    throw new WeatherUnavailable(
      error instanceof Error && error.name === "TimeoutError" ? "timed out" : "no answer",
    );
  }
  if (!response.ok) {
    await response.body?.cancel();
    throw new WeatherUnavailable(`status ${response.status}`);
  }
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new WeatherUnavailable("not JSON");
  }
  const hourly = (body as { hourly?: Record<string, unknown> } | null)?.hourly;
  const times = hourly?.time;
  if (!Array.isArray(times)) throw new WeatherUnavailable("no hours");
  const column = (key: string) => (Array.isArray(hourly?.[key]) ? (hourly[key] as unknown[]) : []);
  const temperature = column("temperature_2m");
  const wind = column("wind_speed_10m");
  const code = column("weather_code");
  const out: ForecastHour[] = [];
  times.forEach((time, i) => {
    const at = typeof time === "string" ? Date.parse(`${time}:00Z`) : Number.NaN;
    const read = Weather.safeParse({
      temperatureC: temperature[i],
      windMs: wind[i],
      code: code[i],
    });
    // An hour the service has no figure for, or a code with no word, is left out.
    if (Number.isFinite(at) && read.success) {
      out.push({ at: new Date(at).toISOString(), ...read.data });
    }
  });
  return out;
}

/**
 * The weather at the hour an activity started, or null: when the start is
 * older than the service answers for, ahead of now, or the service does not
 * answer. Asked once; nothing asks again (spec §75.2).
 */
export async function weatherAt(
  place: WeatherPlace,
  startedAt: string,
  now = Date.now(),
): Promise<ActivityWeather | null> {
  const start = Date.parse(startedAt);
  if (!Number.isFinite(start) || start > now + HOUR_MS) return null;
  if (start < now - WEATHER_PAST_DAYS * 24 * HOUR_MS) return null;
  const hour = Math.floor(start / HOUR_MS) * HOUR_MS;
  try {
    const hours = await hoursFrom(
      place,
      { start_hour: hourText(hour), end_hour: hourText(hour) },
      WEATHER_TIMEOUT_MS,
    );
    return hours[0] ?? null;
  } catch (error) {
    // Saved without it, and not asked again. The log says why, in fixed words.
    console.warn("weather: not answered", error instanceof Error ? error.message : "unknown");
    return null;
  }
}

/** The next hours from the hour now, or `WeatherUnavailable`. */
export async function forecastFrom(place: WeatherPlace, now = Date.now()): Promise<ForecastHour[]> {
  const hour = Math.floor(now / HOUR_MS) * HOUR_MS;
  return await hoursFrom(
    place,
    {
      start_hour: hourText(hour),
      end_hour: hourText(hour + (FORECAST_HOURS - 1) * HOUR_MS),
    },
    PROVIDER_TIMEOUT_MS,
  );
}
