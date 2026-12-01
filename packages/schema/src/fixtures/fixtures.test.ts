import { describe, expect, it } from "vitest";
import { Asset } from "../assets";
import { InvitationLookupResponse, Member, MeResponse } from "../members";
import { FamilyGrant } from "../permissions";
import { WaterEntry } from "../water";
import {
  alexMe,
  alexPhoto,
  alexWater,
  FIXTURE_DATE,
  FIXTURE_TIME,
  fixtureGrants,
  fixtureId,
  fixtureMembers,
  jordanInvitation,
} from ".";

describe("fixtures", () => {
  it("validate against the schemas", () => {
    for (const member of fixtureMembers) expect(Member.parse(member)).toEqual(member);
    for (const grant of fixtureGrants) expect(FamilyGrant.parse(grant)).toEqual(grant);
    for (const entry of alexWater) expect(WaterEntry.parse(entry)).toEqual(entry);
    expect(MeResponse.parse(alexMe)).toEqual(alexMe);
    expect(Asset.parse(alexPhoto)).toEqual(alexPhoto);
    expect(InvitationLookupResponse.parse(jordanInvitation)).toEqual(jordanInvitation);
  });

  it("use each ID once", () => {
    const ids = [...fixtureMembers, ...fixtureGrants, ...alexWater, alexPhoto].map((row) => row.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("make IDs that do not collide across groups", () => {
    expect(fixtureId(1, 2)).not.toBe(fixtureId(2, 1));
  });

  it("invent their people: every address is at example.com", () => {
    for (const member of fixtureMembers) expect(member.email).toMatch(/@example\.com$/);
    expect(jordanInvitation.email).toMatch(/@example\.com$/);
  });

  it("put entries on the fixture day and grants' owners among the members", () => {
    for (const entry of alexWater) expect(entry.localDate).toBe(FIXTURE_DATE);
    const memberIds = new Set(fixtureMembers.map((m) => m.id));
    for (const grant of fixtureGrants) {
      expect(memberIds.has(grant.ownerMemberId)).toBe(true);
      expect(memberIds.has(grant.granteeMemberId)).toBe(true);
    }
    expect(FIXTURE_TIME.startsWith(FIXTURE_DATE)).toBe(true);
  });

  it("show Alex every profile a grant opens to them", () => {
    const granted = fixtureGrants.filter((g) => g.granteeMemberId === alexMe.member.id);
    for (const grant of granted) {
      const profile = alexMe.profiles.find((p) => p.id === grant.ownerMemberId);
      expect(profile?.permissions).toEqual(grant.permissions);
    }
  });
});
