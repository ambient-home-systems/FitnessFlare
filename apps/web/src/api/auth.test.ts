import { describe, expect, it } from "vitest";
import { deviceName } from "../pages/account/deviceName";
import { strings } from "../strings";
import { failureOf } from "./auth";

describe("reading the sign-in library's refusals", () => {
  it.each([
    [{ status: 400, code: "AUTH_CANCELLED" }, "cancelled"],
    [{ status: 400, code: "ERROR_CEREMONY_ABORTED" }, "cancelled"],
    [{ status: 401, code: "INVALID_EMAIL_OR_PASSWORD" }, "wrong"],
    [{ status: 400, code: "INVALID_PASSWORD" }, "wrong"],
    [{ status: 429 }, "rateLimited"],
    [{ status: 403, code: "FORBIDDEN" }, "forbidden"],
    [{ status: 503, code: "auth_not_configured" }, "unavailable"],
    [{ status: 0 }, "unreachable"],
  ] as const)("%o is %s", (error, failure) => {
    expect(failureOf(error)).toBe(failure);
  });

  it("reads 401 as signed out only where a session was needed", () => {
    expect(failureOf({ status: 401 }, true)).toBe("signedOut");
    expect(failureOf({ status: 401 }, false)).toBe("wrong");
  });
});

describe("the name a new passkey is given", () => {
  const names = strings.passkeys.deviceNames;
  it("says which kind of device made it", () => {
    expect(
      deviceName(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 19_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.1 Mobile/15E148 Safari/604.1",
      ),
    ).toBe(names.iPhone);
    expect(deviceName("Mozilla/5.0 (iPad; CPU OS 19_1 like Mac OS X)")).toBe(names.iPad);
    expect(deviceName("Mozilla/5.0 (X11; Linux x86_64)")).toBeUndefined();
  });
});
