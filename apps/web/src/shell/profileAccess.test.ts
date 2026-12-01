import { alexProfiles } from "@fitnessflare/schema/fixtures";
import { describe, expect, it } from "vitest";
import { profileAccess } from "./profileAccess";

describe("profileAccess", () => {
  it("tells the member's own profile from shared ones", () => {
    const [own, robin, sam] = alexProfiles;
    expect(own && profileAccess(own)).toBe("own");
    // Robin's grant includes diary: Alex can log there.
    expect(robin && profileAccess(robin)).toBe("can-log");
    // Sam's grant is reports only: read only.
    expect(sam && profileAccess(sam)).toBe("read-only");
  });

  it("counts any write permission as able to log, and reading the libraries as read only", () => {
    const base = { id: "x", displayName: "Kim", own: false };
    expect(profileAccess({ ...base, permissions: ["checkin"] })).toBe("can-log");
    expect(profileAccess({ ...base, permissions: ["foodLibrary", "exerciseLibrary"] })).toBe(
      "read-only",
    );
    expect(profileAccess({ ...base, permissions: [] })).toBe("read-only");
  });
});
