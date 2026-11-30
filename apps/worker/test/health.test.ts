import { exports } from "cloudflare:workers";
import { ErrorBody, HealthResponse } from "@fitnessflare/schema";
import { describe, expect, it } from "vitest";

describe("GET /api/v1/health", () => {
  it("answers ok in the shared shape", async () => {
    const response = await exports.default.fetch("https://fitnessflare.test/api/v1/health");

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(HealthResponse.parse(await response.json())).toEqual({ status: "ok" });
  });
});

describe("an unknown path under /api", () => {
  it("answers 404 with the shared error body, not the web app's page", async () => {
    const response = await exports.default.fetch("https://fitnessflare.test/api/nope");

    expect(response.status).toBe(404);
    expect(ErrorBody.parse(await response.json()).error.code).toBe("not_found");
  });

  it("under /api/v1 asks for sign-in first, so nothing is learned about which paths exist", async () => {
    const response = await exports.default.fetch("https://fitnessflare.test/api/v1/nope");

    expect(response.status).toBe(401);
    expect(ErrorBody.parse(await response.json()).error.code).toBe("unauthenticated");
  });
});
