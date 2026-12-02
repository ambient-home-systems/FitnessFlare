import { env } from "cloudflare:workers";
import { ErrorBody, ProviderSettingsResponse } from "@fitnessflare/schema";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import {
  adminScope,
  appBindings,
  providerSettingsSummary,
  readProviderSettings,
  systemScope,
} from "../../src/data";
import { setProviderDeps } from "../../src/routes/providers";
import { type Cast, seedCast } from "../matrix/cast";
import { asMember } from "../matrix/request";

// The food providers' settings, set in the app by the owner and admins: the
// USDA key is sealed with AUTH_SECRET, never sent back, and used by the
// search; the contact goes in the User-Agent. Invented key, typed by hand.

const KEY = "InventedKeyForTestsOnly0000AbCd";
const database = appBindings(env).database;
let cast: Cast;

beforeAll(async () => {
  cast = await seedCast("provider_settings");
  await env.DB.exec("DELETE FROM install_settings");
});

afterEach(() => setProviderDeps({}));

const put = (who: keyof Cast, body: unknown, readOnly = false) =>
  asMember((cast[who] as { email: string }).email, "PUT", "/admin/providers", body, { readOnly });

describe("who may set them", () => {
  it("not a member, nor a read-only credential", async () => {
    expect((await put("otherMember", { usdaKey: KEY })).status).toBe(403);
    expect((await put("installOwner", { usdaKey: KEY }, true)).status).toBe(403);
    const stored = await env.DB.prepare("SELECT count(*) AS n FROM install_settings").first<{
      n: number;
    }>();
    expect(stored?.n).toBe(0);
  });

  it("the owner of the install or an admin, and the key never comes back", async () => {
    const response = await put("admin", { usdaKey: KEY, contact: "ops@example.com" });
    expect(response.status).toBe(200);
    const text = await response.text();
    expect(text).not.toContain(KEY);
    expect(ProviderSettingsResponse.parse(JSON.parse(text))).toMatchObject({
      usdaKey: { state: "app", last4: "AbCd" },
      contact: "ops@example.com",
    });
    const read = await asMember(cast.installOwner.email, "GET", "/admin/providers");
    expect(await read.text()).not.toContain(KEY);
  });

  it("refuses something that is not a key", async () => {
    const response = await put("admin", { usdaKey: "not a key; drop table" });
    expect(response.status).toBe(400);
    expect(ErrorBody.parse(await response.json()).error.code).toBe("validation_failed");
  });
});

describe("the key at rest", () => {
  it("is sealed, not stored as typed", async () => {
    const row = await env.DB.prepare(
      "SELECT value FROM install_settings WHERE key = 'usda_api_key'",
    ).first<{
      value: string;
    }>();
    expect(row?.value).toMatch(/^v1\./);
    expect(row?.value).not.toContain(KEY);
  });

  it("cannot be read under another AUTH_SECRET, and the screen is told so", async () => {
    const other = "another-secret-that-is-at-least-32-characters";
    expect((await readProviderSettings(systemScope(database, "test"), other)).usdaKey).toBeNull();
    const summary = await providerSettingsSummary(adminScope(database, cast.admin.actor), other);
    expect(summary.usdaKey).toEqual({ state: "unreadable", last4: null });
  });
});

describe("searching online", () => {
  it("asks USDA with the key set in the app, and Open Food Facts with the contact", async () => {
    const seen: { url: string; key: string | null; agent: string | null }[] = [];
    setProviderDeps({
      cache: null,
      fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
        const headers = new Headers(init?.headers);
        seen.push({
          url: String(input),
          key: headers.get("X-Api-Key"),
          agent: headers.get("User-Agent"),
        });
        return Response.json(
          String(input).includes("nal.usda.gov") ? { foods: [] } : { products: [] },
        );
      }) as typeof fetch,
    });
    const usda = await asMember(
      cast.otherMember.email,
      "GET",
      "/providers/foods/search?provider=usda&q=oats",
    );
    expect(ProviderSettingsResponse.safeParse(await usda.json()).success).toBe(false);
    await asMember(cast.otherMember.email, "GET", "/providers/foods/search?provider=off&q=oats");
    expect(seen.find((s) => s.url.includes("nal.usda.gov"))?.key).toBe(KEY);
    expect(seen.find((s) => s.url.includes("openfoodfacts"))?.agent).toBe(
      "FitnessFlare/1.0 (ops@example.com)",
    );
  });

  it("with the key removed, USDA is unavailable again", async () => {
    expect((await put("admin", { usdaKey: null })).status).toBe(200);
    setProviderDeps({
      cache: null,
      fetch: (async () => Response.json({ foods: [] })) as typeof fetch,
    });
    const response = await asMember(
      cast.otherMember.email,
      "GET",
      "/providers/foods/search?provider=usda&q=oats",
    );
    expect(((await response.json()) as { status: string }).status).toBe("unavailable");
  });
});
