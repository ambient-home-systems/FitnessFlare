/**
 * Weather (feature spec §75.2): the install's switch under More, a member's
 * own switch, a line on an activity and a program session's forecast. The
 * words for the sky and the wind are this app's own short list. Nothing reads
 * the weather and nothing advises from it.
 */
export const weatherStrings = {
  title: "Weather",
  /** Under More, for the owner and admins. */
  row: "Weather",
  rowOn: "On for this install",
  rowOff: "Off",
  installSwitch: "Show weather on activities",
  installOff: "Weather is off. Nothing is shown and nothing is asked of any service.",
  installWhat:
    "When someone adds an activity with a track, this install asks Open-Meteo, a weather service, for the weather at that hour, at the activity's start rounded to about a kilometre. The service is told the place and the hour, and nothing about who asked.",
  forecastWhat:
    "A program session's screen also shows the next six hours, for the start of the member's latest activity with a track, rounded the same way.",
  eachMember: "Each member can leave it off for themselves in Training settings.",
  credit: "Weather data by Open-Meteo.com, under CC BY 4.0.",
  saving: "Saving…",
  saved: "Saved",
  failed: "That did not save. Try again.",
  offline: "Changing this needs a connection.",
  loadFailed: {
    title: "Weather did not load",
    body: "Check the connection and try again.",
  },
  /** In Training settings, shown only when the install has it on. */
  memberSwitch: "Weather on my activities",
  memberHint: "The weather at the start of an activity with a track, asked once when it is added.",
  /** One line on an activity: "54 °F · light wind, 6 mph · cloudy". */
  line: (temperature: string, wind: string, sky: string) => `${temperature} · ${wind} · ${sky}`,
  wind: (word: string, speed: string) => `${word}, ${speed}`,
  /** A temperature in the member's Check-in unit, whole degrees: "54 °F". */
  temperature: { f: (value: string) => `${value} °F`, c: (value: string) => `${value} °C` },
  /** A wind speed by the member's distance unit, whole: "6 mph". */
  speed: { mi: (value: string) => `${value} mph`, km: (value: string) => `${value} km/h` },
  winds: {
    calm: "calm",
    light: "light wind",
    breezy: "breezy",
    windy: "windy",
    strong: "strong wind",
  },
  skies: {
    clear: "clear",
    mostlyClear: "mostly clear",
    partlyCloudy: "partly cloudy",
    cloudy: "cloudy",
    fog: "fog",
    drizzle: "drizzle",
    rain: "rain",
    heavyRain: "heavy rain",
    snow: "snow",
    showers: "showers",
    thunder: "thunderstorms",
  },
  /** A forecast hour: "15:00". */
  hour: (time: string) => time,
  /** A forecast hour to a screen reader. */
  hourSpoken: (time: string, line: string) => `${time}: ${line}`,
} as const;
