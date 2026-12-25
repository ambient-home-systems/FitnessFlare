import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import {
  Activity,
  ActivityFile,
  type ActivityReview,
  addDays,
  ForecastResponse,
  MemberWeatherResponse,
  newId,
  type RawPoint,
  SettingsResponse,
  trainingSettingsOf,
  WeatherSettingsResponse,
} from "@fitnessflare/schema";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../src/app";
import { appBindings } from "../../src/data";
import { HANDLERS } from "../../src/jobs/handlers";
import { type JobMessage, type RunnerTools, runJob } from "../../src/jobs/runner";
import { OPEN_METEO_FORECAST, setWeatherFetch } from "../../src/providers/openMeteo";
import { type Cast, type MemberActorName, seedCast } from "../matrix/cast";
import { gpxOf, inventedRun, sha256Of } from "./fixtures";

// Weather (T3.27, feature spec §75.2), against the plan's acceptance checks
// (§14): the Worker, not the phone, asks the service; with no setting
// nothing is shown and nothing is asked; a place is rounded before it is
// sent. The service here is the test's own fetch, which records each
// address it is asked and answers in the service's shape.

const database = appBindings(env).database;
const TODAY = new Date().toISOString().slice(0, 10);

let cast: Cast;
const queue: JobMessage[] = [];
const tools: RunnerTools = {
  database,
  fetch,
  send: async (message) => {
    queue.push(message);
  },
};

/** Every address the service was asked, in order. */
let asked: URL[] = [];
/** What the service does next: answer, or fail. */
let service: "answers" | "down" = "answers";

function hoursOf(url: URL) {
  const from = Date.parse(`${url.searchParams.get("start_hour")}:00Z`);
  const to = Date.parse(`${url.searchParams.get("end_hour")}:00Z`);
  const time: string[] = [];
  for (let t = from; t <= to; t += 3_600_000) time.push(new Date(t).toISOString().slice(0, 16));
  return {
    latitude: Number(url.searchParams.get("latitude")),
    longitude: Number(url.searchParams.get("longitude")),
    hourly: {
      time,
      temperature_2m: time.map((_, i) => 12.5 + i),
      wind_speed_10m: time.map(() => 4.2),
      weather_code: time.map((_, i) => (i === 1 ? 4 : 2)),
    },
  };
}

const fakeService: typeof fetch = async (input) => {
  const url = new URL(typeof input === "string" ? input : (input as Request).url);
  asked.push(url);
  if (service === "down") return new Response("busy", { status: 503 });
  return Response.json(hoursOf(url));
};

beforeAll(async () => {
  cast = await seedCast("weather");
});

afterEach(async () => {
  setWeatherFetch(null);
  asked = [];
  service = "answers";
  await env.DB.exec("DELETE FROM install_settings");
});

async function as(
  who: MemberActorName,
  method: string,
  path: string,
  body?: unknown,
  raw?: Uint8Array,
): Promise<Response> {
  const headers: Record<string, string> = { "sec-fetch-site": "same-origin" };
  let sent: BodyInit | undefined;
  if (raw) {
    headers["content-length"] = String(raw.byteLength);
    sent = raw;
  } else if (body !== undefined) {
    headers["content-type"] = "application/json";
    sent = JSON.stringify(body);
  }
  const ctx = createExecutionContext();
  const answer = await createApp().request(
    `http://localhost:8787/api/v1${path}`,
    { method, headers, ...(sent === undefined ? {} : { body: sent }) },
    {
      ...appBindings(env),
      JOBS: tools as unknown as Queue,
      AUTH_MODE: "dev",
      DEV_MEMBER_EMAIL: cast[who].email,
    },
    ctx,
  );
  await waitOnExecutionContext(ctx);
  return answer;
}

async function ok(response: Response | Promise<Response>, status = 200) {
  const answer = await response;
  expect(answer.status, await answer.clone().text()).toBe(status);
  return answer;
}

async function drain(): Promise<void> {
  for (let message = queue.shift(); message; message = queue.shift()) {
    expect(await runJob(message, HANDLERS, tools)).toEqual({ ack: true });
  }
}

/** Sends a file, reads it and saves its review as it stands. */
async function addFile(who: MemberActorName, content: string): Promise<Activity> {
  const bytes = new TextEncoder().encode(content);
  const assetId = newId();
  await ok(
    as(who, "POST", "/profiles/me/assets", {
      id: assetId,
      kind: "activity_file",
      bytes: bytes.byteLength,
      sha256: await sha256Of(bytes),
    }),
    201,
  );
  await ok(as(who, "PUT", `/profiles/me/assets/${assetId}/content`, undefined, bytes));
  const id = newId();
  await ok(as(who, "POST", "/profiles/me/activity-files", { id, assetId, fileName: "run" }), 201);
  await drain();
  const file = ActivityFile.parse(
    (
      (await (await ok(as(who, "GET", `/profiles/me/activity-files/${id}`))).json()) as {
        file: unknown;
      }
    ).file,
  );
  const review = file.review as ActivityReview;
  const answer = await ok(
    as(who, "POST", `/profiles/me/activity-files/${id}/save`, {
      sport: review.sport,
      localDate: review.localDate,
      startedAt: review.startedAt,
      name: review.name,
      shoeId: review.shoeId,
      note: null,
    }),
    201,
  );
  return Activity.parse(((await answer.json()) as { activity: unknown }).activity);
}

/** A run of its own, a few days ago at a quarter past an hour, beginning at 51.00449, 0.49551. */
let runs = 0;
function freshRun(start?: string): RawPoint[] {
  runs += 1;
  const at =
    start ??
    new Date(Date.parse(`${addDays(TODAY, -3)}T06:15:00.000Z`) + runs * 7_200_000).toISOString();
  return inventedRun(120, at).map((p) => ({ ...p, lat: (p.lat ?? 0) + 0.00449, lon: 0.49551 }));
}

async function setInstall(on: boolean) {
  const answer = await ok(as("admin", "PUT", "/admin/weather", { on }));
  expect(WeatherSettingsResponse.parse(await answer.json()).on).toBe(on);
}

async function setMember(who: MemberActorName, weather: boolean) {
  const read = SettingsResponse.parse(
    await (await ok(as(who, "GET", "/profiles/me/settings"))).json(),
  );
  const training = trainingSettingsOf(read.settings);
  await ok(
    as(who, "PUT", "/profiles/me/settings", {
      version: read.version,
      settings: { ...read.settings, training: { ...training, weather } },
    }),
  );
}

describe("the install's switch", () => {
  it("is off until the owner or an admin turns it on, and members read it", async () => {
    const before = await ok(as("otherMember", "GET", "/profiles/me/weather"));
    expect(MemberWeatherResponse.parse(await before.json()).on).toBe(false);
    const admin = await ok(as("admin", "GET", "/admin/weather"));
    expect(WeatherSettingsResponse.parse(await admin.json()).on).toBe(false);
    await setInstall(true);
    const after = await ok(as("otherMember", "GET", "/profiles/me/weather"));
    expect(MemberWeatherResponse.parse(await after.json()).on).toBe(true);
  });

  it("is changed by nobody else", async () => {
    expect((await as("otherMember", "PUT", "/admin/weather", { on: true })).status).toBe(403);
    const admin = await ok(as("admin", "GET", "/admin/weather"));
    expect(WeatherSettingsResponse.parse(await admin.json()).on).toBe(false);
  });
});

describe("an activity's weather (spec §75.2)", () => {
  it("asks nothing with the install off, and keeps none", async () => {
    setWeatherFetch(fakeService);
    const activity = await addFile("owner", gpxOf(freshRun()));
    expect(activity.weather).toBeNull();
    expect(asked).toEqual([]);
  });

  it("asks once with it on, for the start's hour and the place rounded, and keeps it", async () => {
    setWeatherFetch(fakeService);
    await setInstall(true);
    const points = freshRun();
    const activity = await addFile("owner", gpxOf(points));
    expect(asked).toHaveLength(1);
    const url = asked[0] as URL;
    expect(`${url.origin}${url.pathname}`).toBe(OPEN_METEO_FORECAST);
    // Two decimals of a degree, and nothing else about the member or the activity.
    expect(url.searchParams.get("latitude")).toBe("51.00");
    expect(url.searchParams.get("longitude")).toBe("0.50");
    const hour = new Date(points[0]?.t ?? 0).toISOString().slice(0, 13);
    expect(url.searchParams.get("start_hour")).toBe(`${hour}:00`);
    expect(url.searchParams.get("end_hour")).toBe(`${hour}:00`);
    expect([...url.searchParams.keys()].sort()).toEqual(
      [
        "end_hour",
        "hourly",
        "latitude",
        "longitude",
        "start_hour",
        "temperature_unit",
        "timezone",
        "wind_speed_unit",
      ].sort(),
    );
    expect(activity.weather).toEqual({
      at: `${hour}:00:00.000Z`,
      temperatureC: 12.5,
      windMs: 4.2,
      code: 2,
    });
    // Kept, not asked again when read.
    const read = await ok(as("owner", "GET", `/profiles/me/activities/${activity.id}`));
    expect(Activity.parse(((await read.json()) as { activity: unknown }).activity).weather).toEqual(
      activity.weather,
    );
    expect(asked).toHaveLength(1);
  });

  it("is saved without it when the service does not answer", async () => {
    setWeatherFetch(fakeService);
    await setInstall(true);
    service = "down";
    const activity = await addFile("owner", gpxOf(freshRun()));
    expect(asked).toHaveLength(1);
    expect(activity.weather).toBeNull();
  });

  it("asks nothing for an activity older than the service answers for", async () => {
    setWeatherFetch(fakeService);
    await setInstall(true);
    const old = `${addDays(TODAY, -120)}T06:15:00.000Z`;
    const activity = await addFile("owner", gpxOf(freshRun(old)));
    expect(activity.weather).toBeNull();
    expect(asked).toEqual([]);
  });

  it("asks nothing for a member who left it off for themselves", async () => {
    setWeatherFetch(fakeService);
    await setInstall(true);
    await setMember("installOwner", false);
    const activity = await addFile("installOwner", gpxOf(freshRun()));
    expect(activity.weather).toBeNull();
    expect(asked).toEqual([]);
    await setMember("installOwner", true);
  });

  it("asks nothing for a typed activity", async () => {
    setWeatherFetch(fakeService);
    await setInstall(true);
    await ok(
      as("owner", "POST", "/profiles/me/activities", {
        id: newId(),
        sport: "walk",
        localDate: addDays(TODAY, -1),
        startedAt: `${addDays(TODAY, -1)}T12:00:00.000Z`,
        movingS: 1800,
        distanceM: 2000,
        name: null,
        shoeId: null,
        energyKcal: null,
        avgHr: null,
        ascentM: null,
        note: null,
      }),
      201,
    );
    expect(asked).toEqual([]);
  });
});

describe("a session's forecast (spec §75.2)", () => {
  it("is none with weather off, and nothing is asked", async () => {
    setWeatherFetch(fakeService);
    const answer = await ok(as("owner", "GET", "/profiles/me/weather/forecast"));
    expect(ForecastResponse.parse(await answer.json()).forecast).toBeNull();
    expect(asked).toEqual([]);
  });

  it("is none for a member with no activity with places", async () => {
    setWeatherFetch(fakeService);
    await setInstall(true);
    // A cast of its own, so nobody here has added anything.
    const fresh = await seedCast("weather_fresh");
    const saved = cast;
    cast = fresh;
    try {
      const answer = await ok(as("otherMember", "GET", "/profiles/me/weather/forecast"));
      expect(ForecastResponse.parse(await answer.json()).forecast).toBeNull();
    } finally {
      cast = saved;
    }
    expect(asked).toEqual([]);
  });

  it("gives the next six hours where the latest tracked activity began, rounded", async () => {
    await setInstall(true);
    await addFile("otherMember", gpxOf(freshRun()));
    setWeatherFetch(fakeService);
    const answer = await ok(as("otherMember", "GET", "/profiles/me/weather/forecast"));
    const { forecast } = ForecastResponse.parse(await answer.json());
    expect(asked).toHaveLength(1);
    const url = asked[0] as URL;
    expect(url.searchParams.get("latitude")).toBe("51.00");
    expect(url.searchParams.get("longitude")).toBe("0.50");
    // Six hours asked; the one whose code has no word is left out.
    expect(forecast?.map((h) => h.code)).toEqual([2, 2, 2, 2, 2]);
    const first = Date.parse(forecast?.[0]?.at ?? "");
    expect(first).toBeLessThanOrEqual(Date.now());
    expect(Date.now() - first).toBeLessThan(3_600_000);
  });

  it("answers 502 when the service does not answer", async () => {
    await setInstall(true);
    await addFile("admin", gpxOf(freshRun()));
    setWeatherFetch(fakeService);
    service = "down";
    const answer = await as("admin", "GET", "/profiles/me/weather/forecast");
    expect(answer.status).toBe(502);
    expect(((await answer.json()) as { error: { code: string } }).error.code).toBe(
      "weather_unavailable",
    );
  });
});
