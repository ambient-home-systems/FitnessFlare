import { z } from "zod";
import { Timestamp } from "./primitives";

/*
 * Weather (T3.27, feature spec §75.2, the Phase 3 plan's §10.2): the
 * temperature, wind and sky at a tracked activity's start, asked once when
 * it is added and kept with it, and the next hours' forecast on a program
 * session's screen. The Worker asks Open-Meteo, never the phone, with the
 * place rounded to two decimals of a degree (about a kilometre) and nothing
 * about who asked. Off until the owner or an admin turns it on for the
 * install; each member may leave it off for themselves. Nothing reads the
 * weather: no pace is adjusted and no advice is given from it.
 */

/** Decimals of a degree a place keeps before it is sent: two, about a kilometre (plan §10.2). */
export const WEATHER_PLACE_DECIMALS = 2;

/** The hours a session's forecast shows (spec §75.2). */
export const FORECAST_HOURS = 6;

/**
 * How far back the service's forecast address answers for a given hour.
 * It answered for 92 days on 25 Dec 2026; a little less is asked, so an
 * activity at the edge is not asked for and refused. An older activity is
 * saved with no weather, as when the service does not answer.
 */
export const WEATHER_PAST_DAYS = 90;

/** A place as sent: rounded, and nothing else. */
export type WeatherPlace = { lat: number; lon: number };

const round = (value: number) => {
  const scale = 10 ** WEATHER_PLACE_DECIMALS;
  // `+ 0` turns a rounded -0 into 0, so the place is written the same either side of zero.
  return Math.round(value * scale) / scale + 0;
};

/** A place rounded to about a kilometre, or null for one that is not a place. */
export function roundPlace(lat: number, lon: number): WeatherPlace | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return { lat: round(lat), lon: round(lon) };
}

/**
 * The WMO weather codes the service answers with, by this app's own word
 * for the sky (spec §75.2: "this app's own short list"). A code not here is
 * not taken, and the weather is left out rather than guessed.
 */
export const SKY_CODES = {
  clear: [0],
  mostlyClear: [1],
  partlyCloudy: [2],
  cloudy: [3],
  fog: [45, 48],
  drizzle: [51, 53, 55, 56, 57],
  rain: [61, 63, 66],
  heavyRain: [65, 67],
  snow: [71, 73, 75, 77, 85, 86],
  showers: [80, 81, 82],
  thunder: [95, 96, 99],
} as const;
export type Sky = keyof typeof SKY_CODES;

const SKY_OF_CODE = new Map<number, Sky>(
  (Object.entries(SKY_CODES) as [Sky, readonly number[]][]).flatMap(([sky, codes]) =>
    codes.map((code) => [code, sky] as const),
  ),
);

/** The sky's word for a WMO code, or null for a code this app has no word for. */
export function skyOf(code: number): Sky | null {
  return SKY_OF_CODE.get(code) ?? null;
}

/**
 * The wind's word, by its speed in metres a second, on the Beaufort scale's
 * bounds: calm below force 1, light at forces 1 and 2, breezy at 3 and 4,
 * windy at 5 and 6, strong from 7 (this app's own grouping).
 */
export const WIND_WORDS = [
  { word: "calm", belowMs: 0.5 },
  { word: "light", belowMs: 3.4 },
  { word: "breezy", belowMs: 8 },
  { word: "windy", belowMs: 13.9 },
  { word: "strong", belowMs: Number.POSITIVE_INFINITY },
] as const;
export type Wind = (typeof WIND_WORDS)[number]["word"];

export function windOf(ms: number): Wind {
  return WIND_WORDS.find((band) => ms < band.belowMs)?.word ?? "strong";
}

/** The weather at an hour, as stored on an activity and sent: Celsius, metres a second, the WMO code. */
export const Weather = z
  .object({
    temperatureC: z.number().min(-100).max(70),
    windMs: z.number().min(0).max(150),
    code: z
      .number()
      .int()
      .refine((code) => skyOf(code) !== null, "A weather code with no word"),
  })
  .strict();
export type Weather = z.infer<typeof Weather>;

/** The weather an activity keeps: the hour it was asked for, and the weather then. */
export const ActivityWeather = Weather.extend({ at: Timestamp }).strict();
export type ActivityWeather = z.infer<typeof ActivityWeather>;

/** One hour of a forecast. */
export const ForecastHour = Weather.extend({ at: Timestamp }).strict();
export type ForecastHour = z.infer<typeof ForecastHour>;

/** `GET /profiles/:id/weather`: whether the install has weather on, for the member's own switch. */
export const MemberWeatherResponse = z.object({ on: z.boolean() });
export type MemberWeatherResponse = z.infer<typeof MemberWeatherResponse>;

/**
 * `GET /profiles/:id/weather/forecast`: the next hours where the member's
 * latest activity with a track began, or null when weather is off for the
 * install or the member, or no activity of theirs has places.
 */
export const ForecastResponse = z.object({ forecast: z.array(ForecastHour).nullable() });
export type ForecastResponse = z.infer<typeof ForecastResponse>;

/** `GET /admin/weather`: the install's switch, off unless turned on. */
export const WeatherSettingsResponse = z.object({ on: z.boolean() });
export type WeatherSettingsResponse = z.infer<typeof WeatherSettingsResponse>;

/** `PUT /admin/weather`. */
export const PutWeatherSettingsRequest = z.object({ on: z.boolean() }).strict();
export type PutWeatherSettingsRequest = z.infer<typeof PutWeatherSettingsRequest>;
