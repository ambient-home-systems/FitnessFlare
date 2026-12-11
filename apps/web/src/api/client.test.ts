import { HealthResponse } from "@fitnessflare/schema";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, api, SignedOutError, UnreachableError, whenOutOfDate } from "./client";
import { isSignedOut, markSignedIn } from "./session";

afterEach(markSignedIn);

function answer(status: number, body?: unknown) {
  const fetch = vi.fn(async () =>
    body === undefined ? new Response(null, { status }) : Response.json(body, { status }),
  );
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

describe("api()", () => {
  it("asks the app's own origin under /api/v1, and checks the answer's shape", async () => {
    const fetch = answer(200, { status: "ok" });
    expect(await api("/health", { schema: HealthResponse })).toEqual({ status: "ok" });
    expect(fetch).toHaveBeenCalledWith(
      "/api/v1/health",
      expect.objectContaining({ method: "GET" }),
    );

    answer(200, { status: "something else" });
    await expect(api("/health", { schema: HealthResponse })).rejects.toThrow();
  });

  it("says the app may be out of date when an answer does not fit, and only then", async () => {
    const outOfDate = vi.fn();
    whenOutOfDate(outOfDate);
    try {
      answer(200, { status: "ok" });
      await api("/health", { schema: HealthResponse });
      answer(404, { error: { code: "not_found", message: "Not found" } });
      await expect(api("/health", { schema: HealthResponse })).rejects.toBeInstanceOf(ApiError);
      expect(outOfDate).not.toHaveBeenCalled();

      // A newer server's answer with a field this release does not know.
      answer(200, { status: "ok", added: true });
      const strict = HealthResponse.strict();
      await expect(api("/health", { schema: strict })).rejects.toThrow();
      expect(outOfDate).toHaveBeenCalledTimes(1);
    } finally {
      whenOutOfDate(() => undefined);
    }
  });

  it("sends a body as JSON", async () => {
    const fetch = answer(204);
    await api("/somewhere", { method: "POST", body: { a: 1 } });
    expect(fetch).toHaveBeenCalledWith(
      "/api/v1/somewhere",
      expect.objectContaining({
        method: "POST",
        body: '{"a":1}',
        headers: { "Content-Type": "application/json" },
      }),
    );
  });

  it("sends headers it is given, such as an Idempotency-Key", async () => {
    const fetch = answer(204);
    await api("/somewhere", { method: "POST", body: {}, headers: { "Idempotency-Key": "k" } });
    expect(fetch).toHaveBeenCalledWith(
      "/api/v1/somewhere",
      expect.objectContaining({
        headers: { "Idempotency-Key": "k", "Content-Type": "application/json" },
      }),
    );
  });

  it("reads 401 as signed out, and remembers it until an answer that needed a session", async () => {
    answer(401, { error: { code: "unauthenticated", message: "No" } });
    await expect(api("/me")).rejects.toBeInstanceOf(SignedOutError);
    expect(isSignedOut()).toBe(true);

    answer(204);
    await api("/me");
    expect(isSignedOut()).toBe(false);
  });

  it("is not marked signed in again by an answer that needed no session (T1.23)", async () => {
    answer(401, { error: { code: "unauthenticated", message: "No" } });
    await expect(api("/me")).rejects.toBeInstanceOf(SignedOutError);

    answer(200, { empty: false });
    await api("/install");
    await api("/invitations/lookup", { method: "POST", body: { token: "t" } });
    await api("/health");
    expect(isSignedOut()).toBe(true);

    answer(204);
    await api("/profiles/me/days/2026-12-01");
    expect(isSignedOut()).toBe(false);
  });

  it("hands over a refusal's code, message and issues", async () => {
    answer(409, {
      error: {
        code: "version_conflict",
        message: "Changed",
        issues: [{ path: ["a"], message: "b" }],
      },
    });
    const error = await api("/x").catch((thrown: unknown) => thrown);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 409, code: "version_conflict", message: "Changed" });
    expect((error as ApiError).issues).toEqual([{ path: ["a"], message: "b" }]);

    answer(502);
    expect(await api("/x").catch((thrown: unknown) => thrown)).toMatchObject({
      status: 502,
      code: "unknown",
    });
  });

  it("tells a request that never arrived from a refusal", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Load failed");
      }),
    );
    await expect(api("/me")).rejects.toBeInstanceOf(UnreachableError);
    expect(isSignedOut()).toBe(false);
  });
});
