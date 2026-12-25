import {
  type ForecastResponse,
  type MemberWeatherResponse,
  trackFromJson,
} from "@fitnessflare/schema";
import { type Context, Hono } from "hono";
import { gunzipText } from "../activityFiles";
import type { AppEnv } from "../auth/types";
import {
  latestPlacedTrack,
  readWeatherOn,
  type Scope,
  systemScope,
  type WeatherAsk,
  weatherOnForMember,
} from "../data";
import { errorBody } from "../http";
import { startPlaceOf } from "../jobs/activities";
import { forecastFrom, WeatherUnavailable, weatherAt } from "../providers/openMeteo";
import { profileRoute } from "./profiles";

/*
 * Weather (T3.27, feature spec §75.2), at `/api/v1/profiles/:profileId/weather`.
 * The Worker asks the service, never the phone, with the place rounded to
 * about a kilometre and nothing about who asked. With the install's switch
 * off, or the member's own, nothing is asked of anyone. The routes read the
 * member's own activities, so they are declared on `activities`.
 */

/** Whether the install has weather on: its switch, set by the owner or an admin, holds no member's data. */
async function installOn(c: Context<AppEnv>): Promise<boolean> {
  return await readWeatherOn(systemScope(c.env.database, "the weather's switch"));
}

/** Weather is asked for this member only with both switches on. */
async function onFor(c: Context<AppEnv>, scope: Scope): Promise<boolean> {
  return (await installOn(c)) && (await weatherOnForMember(scope));
}

/**
 * What asks the weather when a file's activity is saved, or null when
 * either switch is off, so the save asks nothing at all.
 */
export async function weatherAskFor(c: Context<AppEnv>, scope: Scope): Promise<WeatherAsk | null> {
  return (await onFor(c, scope)) ? (place, startedAt) => weatherAt(place, startedAt) : null;
}

export const weatherRoutes = new Hono<AppEnv>()
  // Whether the install has weather on, for the member's own switch in Training settings.
  .get("/", profileRoute("activities", "read"), async (c) => {
    const body: MemberWeatherResponse = { on: await installOn(c) };
    return c.json(body);
  })
  // The next hours where the member's latest activity with places began (§75.2).
  .get("/forecast", profileRoute("activities", "read"), async (c) => {
    const scope = c.get("scope");
    const none: ForecastResponse = { forecast: null };
    if (!(await onFor(c, scope))) return c.json(none);
    const gzip = await latestPlacedTrack(scope);
    if (gzip === null) return c.json(none);
    const place = startPlaceOf(trackFromJson(await gunzipText(gzip)));
    if (place === null) return c.json(none);
    try {
      const body: ForecastResponse = { forecast: await forecastFrom(place) };
      return c.json(body);
    } catch (error) {
      if (!(error instanceof WeatherUnavailable)) throw error;
      console.warn("weather: forecast not answered", error.message);
      return c.json(errorBody("weather_unavailable", "The weather service did not answer"), 502);
    }
  });
