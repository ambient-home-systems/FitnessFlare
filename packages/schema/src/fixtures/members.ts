import type { InvitationLookupResponse, Member, MeResponse, ProfileSummary } from "../members";
import { type FamilyGrant, PERMISSIONS } from "../permissions";
import { FIXTURE_GROUP, FIXTURE_TIME, fixtureId } from "./ids";

export { FIXTURE_DATE, FIXTURE_GROUP, FIXTURE_TIME, fixtureId } from "./ids";

function member(
  n: number,
  fields: Pick<Member, "email" | "displayName" | "role" | "timeZone">,
): Member {
  return {
    id: fixtureId(FIXTURE_GROUP.member, n),
    status: "active",
    version: 1,
    createdAt: FIXTURE_TIME,
    updatedAt: FIXTURE_TIME,
    ...fields,
  };
}

/** The owner: the first to sign up. */
export const alex = member(1, {
  email: "alex@example.com",
  displayName: "Alex",
  role: "owner",
  timeZone: "America/New_York",
});

/** An admin, who manages members and sees no more data for it. */
export const robin = member(2, {
  email: "robin@example.com",
  displayName: "Robin",
  role: "admin",
  timeZone: "America/New_York",
});

/** A teenager, away at the moment, in another time zone. */
export const sam = member(3, {
  email: "sam@example.com",
  displayName: "Sam",
  role: "member",
  timeZone: "Europe/London",
});

export const fixtureMembers: Member[] = [alex, robin, sam];

function grant(
  n: number,
  owner: Member,
  grantee: Member,
  fields: Pick<FamilyGrant, "permissions" | "endsOn">,
): FamilyGrant {
  return {
    id: fixtureId(FIXTURE_GROUP.grant, n),
    ownerMemberId: owner.id,
    granteeMemberId: grantee.id,
    revokedAt: null,
    version: 1,
    createdAt: FIXTURE_TIME,
    updatedAt: FIXTURE_TIME,
    ...fields,
  };
}

/** Robin lets Alex log in Robin's diary. */
export const robinLetsAlexLog = grant(1, robin, alex, { permissions: ["diary"], endsOn: null });

/** Sam lets Alex read their logs until the end of the year. */
export const samLetsAlexRead = grant(2, sam, alex, {
  permissions: ["reports"],
  endsOn: "2026-12-31",
});

export const fixtureGrants: FamilyGrant[] = [robinLetsAlexLog, samLetsAlexRead];

/** The profiles Alex may open: their own, Robin's to log in, Sam's to read. */
export const alexProfiles: ProfileSummary[] = [
  { id: alex.id, displayName: alex.displayName, own: true, permissions: [...PERMISSIONS] },
  { id: robin.id, displayName: robin.displayName, own: false, permissions: ["diary"] },
  { id: sam.id, displayName: sam.displayName, own: false, permissions: ["reports"] },
];

/** `GET /api/v1/me` for Alex, signed in with a password and a passkey. */
export const alexMe: MeResponse = {
  member: alex,
  signIn: {
    method: "session",
    password: true,
    passkeys: 1,
    totp: false,
    askForSecondFactor: false,
  },
  profiles: alexProfiles,
};

/** `GET /api/v1/invitations/:token` for an open invitation, a week after it was made. */
export const jordanInvitation: InvitationLookupResponse = {
  email: "jordan@example.com",
  expiresAt: "2026-11-09T12:00:00.000Z",
};
