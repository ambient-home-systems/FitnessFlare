import { describe, expect, it } from "vitest";
import { GrantPermissions, PERMISSIONS, Permission } from "./permissions";

describe("Permission", () => {
  it("has the eight names of the policy table", () => {
    expect(PERMISSIONS).toEqual([
      "diary",
      "checkin",
      "medications",
      "symptoms",
      "reports",
      "foodLibrary",
      "exerciseLibrary",
      "integrations",
    ]);
  });

  it("refuses a name it does not know", () => {
    expect(Permission.safeParse("everything").success).toBe(false);
  });
});

describe("GrantPermissions", () => {
  it("takes a list, an empty one included", () => {
    expect(GrantPermissions.parse(["diary", "reports"])).toEqual(["diary", "reports"]);
    expect(GrantPermissions.parse([])).toEqual([]);
  });

  it("refuses a name twice, or an unknown one", () => {
    expect(GrantPermissions.safeParse(["diary", "diary"]).success).toBe(false);
    expect(GrantPermissions.safeParse(["diary", "admin"]).success).toBe(false);
  });
});
