import { describe, expect, it } from "vitest";
import { Asset } from "../assets";
import { InvitationLookupResponse, Member, MeResponse } from "../members";
import { WaterEntry } from "../water";
import {
  alex,
  alexMe,
  alexPhoto,
  alexWater,
  FIXTURE_DATE,
  FIXTURE_TIME,
  fixtureId,
  fixtureMembers,
  jordanInvitation,
} from ".";

describe("fixtures", () => {
  it("validate against the schemas", () => {
    for (const member of fixtureMembers) expect(Member.parse(member)).toEqual(member);
    for (const entry of alexWater) expect(WaterEntry.parse(entry)).toEqual(entry);
    expect(MeResponse.parse(alexMe)).toEqual(alexMe);
    expect(Asset.parse(alexPhoto)).toEqual(alexPhoto);
    expect(InvitationLookupResponse.parse(jordanInvitation)).toEqual(jordanInvitation);
  });

  it("use each ID once", () => {
    const ids = [...fixtureMembers, ...alexWater, alexPhoto].map((row) => row.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("make IDs that do not collide across groups", () => {
    expect(fixtureId(1, 2)).not.toBe(fixtureId(2, 1));
  });

  it("invent their people: every address is at example.com", () => {
    for (const member of fixtureMembers) expect(member.email).toMatch(/@example\.com$/);
    expect(jordanInvitation.email).toMatch(/@example\.com$/);
  });

  it("put entries on the fixture day, in Alex's profile and logged by Alex", () => {
    for (const entry of alexWater) {
      expect(entry.localDate).toBe(FIXTURE_DATE);
      expect(entry.profileId).toBe(alex.id);
      expect(entry.createdByMemberId).toBe(alex.id);
    }
    expect(FIXTURE_TIME.startsWith(FIXTURE_DATE)).toBe(true);
  });

  it("show Alex only their own profile: nobody sees another member's data", () => {
    expect(alexMe.profiles).toEqual([{ id: alex.id, displayName: alex.displayName }]);
  });
});
