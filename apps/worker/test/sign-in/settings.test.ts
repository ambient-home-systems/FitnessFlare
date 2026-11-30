import { env } from "cloudflare:workers";
import { ErrorBody } from "@fitnessflare/schema";
import { describe, expect, it } from "vitest";
import { createApp } from "../../src/app";
import { readAuthSettings } from "../../src/auth/settings";
import { appBindings } from "../../src/data";

const secret = "a-test-secret-that-is-at-least-32-characters-long";

describe("readAuthSettings", () => {
  it("accepts an https origin and a long secret", () => {
    expect(
      readAuthSettings({ APP_ORIGIN: "https://app.example.com", AUTH_SECRET: secret }),
    ).toEqual({ origin: "https://app.example.com", secret });
  });

  it("accepts plain http for localhost only", () => {
    const local = readAuthSettings({ APP_ORIGIN: "http://localhost:5173", AUTH_SECRET: secret });

    expect(local?.origin).toBe("http://localhost:5173");
    expect(readAuthSettings({ APP_ORIGIN: "http://app.example.com", AUTH_SECRET: secret })).toBe(
      null,
    );
  });

  it.each([
    ["a missing origin", { AUTH_SECRET: secret }],
    ["a bare hostname", { APP_ORIGIN: "app.example.com", AUTH_SECRET: secret }],
    ["an origin with a path", { APP_ORIGIN: "https://app.example.com/app", AUTH_SECRET: secret }],
    ["a missing secret", { APP_ORIGIN: "https://app.example.com" }],
    ["a short secret", { APP_ORIGIN: "https://app.example.com", AUTH_SECRET: "short" }],
  ])("refuses %s", (_name, vars) => {
    expect(readAuthSettings(vars)).toBe(null);
  });
});

describe("the sign-in routes without settings", () => {
  it("answer 503 with the shared error body, rather than guess", async () => {
    const response = await createApp().request(
      "/api/v1/auth/get-session",
      {},
      { ...appBindings(env), AUTH_SECRET: "" },
    );

    expect(response.status).toBe(503);
    expect(ErrorBody.parse(await response.json()).error.code).toBe("auth_not_configured");
  });
});

describe("the sign-in routes with settings", () => {
  it("answer the library's own health check, which the operations note uses", async () => {
    const response = await createApp().request("/api/v1/auth/ok", {}, appBindings(env));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
  });
});
