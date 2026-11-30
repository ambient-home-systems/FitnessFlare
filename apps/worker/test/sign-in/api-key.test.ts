import { env } from "cloudflare:workers";
import { apiKey } from "@better-auth/api-key";
import { betterAuth } from "better-auth/minimal";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { describe, expect, it } from "vitest";
import { signInGate } from "../../src/auth/gate";
import { authOptions } from "../../src/auth/options";
import { readAuthSettings } from "../../src/auth/settings";
import { appBindings, authAdapter } from "../../src/data";

// API keys ship in Phase 4. The spike (T0.6) only checks that the plugin works
// through the Drizzle adapter on D1, so its table is made here, from what
// `auth generate` writes with the plugin added, and not by a migration.
const apikey = sqliteTable(
  "apikey",
  {
    id: text("id").primaryKey(),
    configId: text("config_id").default("default").notNull(),
    name: text("name"),
    start: text("start"),
    referenceId: text("reference_id").notNull(),
    prefix: text("prefix"),
    key: text("key").notNull(),
    refillInterval: integer("refill_interval"),
    refillAmount: integer("refill_amount"),
    lastRefillAt: integer("last_refill_at", { mode: "timestamp_ms" }),
    enabled: integer("enabled", { mode: "boolean" }).default(true),
    rateLimitEnabled: integer("rate_limit_enabled", { mode: "boolean" }).default(true),
    rateLimitTimeWindow: integer("rate_limit_time_window").default(86400000),
    rateLimitMax: integer("rate_limit_max").default(10),
    requestCount: integer("request_count").default(0),
    remaining: integer("remaining"),
    lastRequest: integer("last_request", { mode: "timestamp_ms" }),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
    permissions: text("permissions"),
    metadata: text("metadata"),
  },
  (table) => [index("apikey_key_idx").on(table.key)],
);

const CREATE_APIKEY = `CREATE TABLE apikey (
  id text PRIMARY KEY, config_id text DEFAULT 'default' NOT NULL, name text, start text,
  reference_id text NOT NULL, prefix text, key text NOT NULL, refill_interval integer,
  refill_amount integer, last_refill_at integer, enabled integer DEFAULT true,
  rate_limit_enabled integer DEFAULT true, rate_limit_time_window integer DEFAULT 86400000,
  rate_limit_max integer DEFAULT 10, request_count integer DEFAULT 0, remaining integer,
  last_request integer, expires_at integer, created_at integer NOT NULL,
  updated_at integer NOT NULL, permissions text, metadata text)`;

describe("API keys (Phase 4), through the Drizzle adapter", () => {
  it("are created for a member and verified", async () => {
    await env.DB.prepare(CREATE_APIKEY).run();
    const settings = readAuthSettings(env);
    if (settings === null) throw new Error("The test settings are missing");
    const auth = betterAuth({
      ...authOptions(settings, {
        plugins: [apiKey()],
        gate: signInGate(appBindings(env).database),
      }),
      database: authAdapter(appBindings(env).database, { apikey }),
    });

    const { user } = await auth.api.signUpEmail({
      body: { email: "keys@example.com", password: "correct horse battery", name: "Keys" },
    });
    const created = await auth.api.createApiKey({ body: { name: "probe", userId: user.id } });
    const verified = await auth.api.verifyApiKey({ body: { key: created.key } });
    const wrong = await auth.api.verifyApiKey({ body: { key: `${created.key}x` } });

    expect(verified.valid).toBe(true);
    expect(verified.key?.referenceId).toBe(user.id);
    expect(wrong.valid).toBe(false);
    // Only a hash of the key is stored.
    const row = await env.DB.prepare("SELECT key FROM apikey").first<{ key: string }>();
    expect(row?.key).not.toBe(created.key);
  });
});
