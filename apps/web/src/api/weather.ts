import {
  ForecastResponse,
  MemberWeatherResponse,
  WeatherSettingsResponse,
} from "@fitnessflare/schema";
import { useQuery } from "@tanstack/react-query";
import { api } from "./client";
import { keys } from "./queries";

/*
 * Weather (T3.27, feature spec §75.2): whether the install has it on, its
 * switch for Weather under More, and a session's forecast. The server asks
 * the weather service; the phone never does. Nothing here is kept on the
 * phone. Its own file, so More's page does not load the activities' module.
 */

const base = (profileId: string) => `/profiles/${encodeURIComponent(profileId)}`;

/** Whether the install has weather on: the member's own switch is drawn only then. */
export function useWeatherOn(profileId: string) {
  return useQuery({
    queryKey: keys.weather(profileId),
    queryFn: ({ signal }) =>
      api(`${base(profileId)}/weather`, { schema: MemberWeatherResponse, signal }),
    staleTime: 10 * 60 * 1000,
  });
}

/** The install's switch, for Weather under More (the owner and admins). */
export function useWeatherSettings(profileId: string) {
  return useQuery({
    queryKey: keys.weatherSettings(profileId),
    queryFn: ({ signal }) => api("/admin/weather", { schema: WeatherSettingsResponse, signal }),
  });
}

export function putWeatherSettings(on: boolean) {
  return api("/admin/weather", { method: "PUT", body: { on }, schema: WeatherSettingsResponse });
}

/**
 * A session's forecast, asked when its screen is opened with a connection
 * (§75.2): null when weather is off or no activity of the member's has a
 * track with places. A failure is not asked again by itself.
 */
export function useForecast(profileId: string, enabled: boolean) {
  return useQuery({
    queryKey: keys.forecast(profileId),
    queryFn: ({ signal }) =>
      api(`${base(profileId)}/weather/forecast`, { schema: ForecastResponse, signal }),
    enabled,
    retry: false,
    staleTime: 15 * 60 * 1000,
  });
}
