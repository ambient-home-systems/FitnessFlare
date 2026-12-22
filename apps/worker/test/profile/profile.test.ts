import { env } from "cloudflare:workers";
import {
  DEFAULT_SETTINGS,
  defaultTrainingSettings,
  ErrorBody,
  newId,
  ProfileResponse,
  SettingsResponse,
  WeightEntriesResponse,
  WeightEntryResponse,
} from "@fitnessflare/schema";
import { beforeAll, describe, expect, it } from "vitest";
import { type Cast, seedCast } from "../matrix/cast";
import { asMember } from "../matrix/request";

// T1.7's acceptance checks: settings are checked against the shared schema
// on write and on read; a new member's units are the US set; a weight saved
// twice on one day leaves one. The permission matrix covers who may reach
// the three tables. The tests share one cast and run in order.

let cast: Cast;
const as = (method: string, path: string, body?: unknown) =>
  asMember(cast.owner.email, method, `/profiles/me${path}`, body);

beforeAll(async () => {
  cast = await seedCast("profile");
});

describe("settings", () => {
  it("are the US set for a new member, before any are saved", async () => {
    const response = await as("GET", "/settings");
    expect(response.status).toBe(200);
    const body = SettingsResponse.parse(await response.json());
    expect(body).toEqual({ settings: DEFAULT_SETTINGS, version: 0 });
    expect(body.settings.units).toEqual({
      weight: "lb",
      height: "ftin",
      water: "floz",
      energy: "kcal",
      tape: "in",
      temperature: "f",
      glucose: "mgdl",
      distance: "mi",
    });
    expect(body.settings.checkIn.on).toEqual(["weight"]);
    expect(body.settings.training).toBeUndefined();
  });

  it("are checked against the shared schema when written", async () => {
    const bad = { ...DEFAULT_SETTINGS, units: { ...DEFAULT_SETTINGS.units, energy: "calories" } };
    const response = await as("PUT", "/settings", { version: 0, settings: bad });
    expect(response.status).toBe(400);
    expect(ErrorBody.parse(await response.json()).error.code).toBe("validation_failed");
  });

  it("are saved, and a stale version answers 409 with the settings as they are", async () => {
    const metric = { ...DEFAULT_SETTINGS, units: { ...DEFAULT_SETTINGS.units, energy: "kj" } };
    const saved = await as("PUT", "/settings", { version: 0, settings: metric });
    expect(saved.status).toBe(200);
    expect(SettingsResponse.parse(await saved.json()).version).toBe(1);

    const stale = await as("PUT", "/settings", { version: 0, settings: DEFAULT_SETTINGS });
    expect(stale.status).toBe(409);
    expect(SettingsResponse.parse(await stale.json()).settings.units.energy).toBe("kj");
  });

  it("are checked against the shared schema when read: a stored row that does not fit is an error, not data", async () => {
    await env.DB.prepare(
      "UPDATE member_settings SET settings = ?, created_at = '2999-01-01T00:00:00.000Z' WHERE member_id = ?",
    )
      .bind(JSON.stringify({ units: "metric" }), cast.ownerId)
      .run();
    const response = await as("GET", "/settings");
    expect(response.status).toBe(500);
    await env.DB.prepare("DELETE FROM member_settings WHERE member_id = ?")
      .bind(cast.ownerId)
      .run();
  });
  it("saved without T2.18's units and Check-in, as an older app sends them, read with their defaults", async () => {
    const { checkIn: _, ...older } = DEFAULT_SETTINGS;
    const units = { weight: "kg", height: "cm", water: "ml", energy: "kj" };
    const before = SettingsResponse.parse(await (await as("GET", "/settings")).json());
    const saved = await as("PUT", "/settings", {
      version: before.version,
      settings: { ...older, units },
    });
    expect(saved.status).toBe(200);
    const body = SettingsResponse.parse(await (await as("GET", "/settings")).json());
    expect(body.settings.units).toEqual({
      ...units,
      tape: "in",
      temperature: "f",
      glucose: "mgdl",
      distance: "mi",
    });
    expect(body.settings.checkIn).toEqual(DEFAULT_SETTINGS.checkIn);
  });

  it("keep Training's settings once saved (T3.4)", async () => {
    const before = SettingsResponse.parse(await (await as("GET", "/settings")).json());
    const training = { ...defaultTrainingSettings("kg"), effort: true };
    const saved = await as("PUT", "/settings", {
      version: before.version,
      settings: {
        ...before.settings,
        units: { ...before.settings.units, distance: "km" },
        training,
      },
    });
    expect(saved.status).toBe(200);
    const body = SettingsResponse.parse(await (await as("GET", "/settings")).json());
    expect(body.settings.training).toEqual(training);
    expect(body.settings.units.distance).toBe("km");
  });

  it("keep the tab bar's choice, and read Training where none was saved (T3.12)", async () => {
    const before = SettingsResponse.parse(await (await as("GET", "/settings")).json());
    const { tab: _, ...older } = before.settings;
    const saved = await as("PUT", "/settings", { version: before.version, settings: older });
    expect(saved.status).toBe(200);
    const read = SettingsResponse.parse(await (await as("GET", "/settings")).json());
    expect(read.settings.tab).toBe("training");
    expect(read.settings.food).toBe(true);
    const foods = await as("PUT", "/settings", {
      version: read.version,
      settings: { ...read.settings, tab: "foods" },
    });
    expect(foods.status).toBe(200);
    const body = SettingsResponse.parse(await (await as("GET", "/settings")).json());
    expect(body.settings.tab).toBe("foods");
    const bad = await as("PUT", "/settings", {
      version: body.version,
      settings: { ...body.settings, tab: "goals" },
    });
    expect(bad.status).toBe(400);
  });

  it("refuse Check-in's choices that do not fit", async () => {
    const bad = {
      ...DEFAULT_SETTINGS,
      checkIn: { ...DEFAULT_SETTINGS.checkIn, vitals: ["waist"] },
    };
    const response = await as("PUT", "/settings", { version: 0, settings: bad });
    expect(response.status).toBe(400);
  });
});

describe("the profile", () => {
  it("is dated: a change from a later day leaves the earlier day's as it was", async () => {
    const first = newId();
    const made = await as("PUT", "/profile", {
      id: first,
      effectiveFrom: "2026-11-01",
      birthDate: "1985-03-14",
      sex: "male",
      heightCm: 178,
      goalWeightKg: null,
    });
    expect(made.status).toBe(201);
    const later = await as("PUT", "/profile", {
      id: newId(),
      effectiveFrom: "2026-12-01",
      birthDate: "1985-03-14",
      sex: "male",
      heightCm: 180,
      goalWeightKg: 75,
    });
    expect(later.status).toBe(201);

    const on = async (date: string) =>
      ProfileResponse.parse(await (await as("GET", `/profile?date=${date}`)).json()).profile;
    expect((await on("2026-11-30"))?.heightCm).toBe(178);
    expect((await on("2026-12-02"))?.heightCm).toBe(180);
    expect(await on("2026-10-01")).toBeNull();
  });

  it("refuses a height out of range", async () => {
    const response = await as("PUT", "/profile", {
      id: newId(),
      effectiveFrom: "2026-12-02",
      birthDate: null,
      sex: null,
      heightCm: 300,
      goalWeightKg: null,
    });
    expect(response.status).toBe(400);
  });
});

describe("weight", () => {
  it("saved twice on one day leaves one, with the later weight", async () => {
    const day = "2026-11-28";
    const first = await as("POST", "/weight-entries", {
      id: newId(),
      localDate: day,
      weightKg: 80,
    });
    const second = await as("POST", "/weight-entries", {
      id: newId(),
      localDate: day,
      weightKg: 79.4,
    });
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    const firstEntry = WeightEntryResponse.parse(await first.json()).entry;
    const secondEntry = WeightEntryResponse.parse(await second.json()).entry;
    expect(secondEntry.id).toBe(firstEntry.id);

    const listed = WeightEntriesResponse.parse(
      await (await as("GET", `/weight-entries?from=${day}&to=${day}`)).json(),
    ).entries;
    expect(listed).toHaveLength(1);
    expect(listed[0]?.weightKg).toBe(79.4);
  });

  it("sent again with the same ID answers the same entry", async () => {
    const body = { id: newId(), localDate: "2026-11-27", weightKg: 81 };
    expect((await as("POST", "/weight-entries", body)).status).toBe(201);
    expect((await as("POST", "/weight-entries", body)).status).toBe(200);
  });

  it("refuses a weight out of range", async () => {
    const response = await as("POST", "/weight-entries", {
      id: newId(),
      localDate: "2026-11-26",
      weightKg: 5,
    });
    expect(response.status).toBe(400);
  });
});
