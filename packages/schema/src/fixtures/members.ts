import type { InvitationLookupResponse, Member, MeResponse, ProfileSummary } from "../members";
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

/** The profiles Alex may open: their own, the only one anyone sees. */
export const alexProfiles: ProfileSummary[] = [{ id: alex.id, displayName: alex.displayName }];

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
  passwordResets: [],
};

/** `GET /api/v1/invitations/:token` for an open invitation, a week after it was made. */
export const jordanInvitation: InvitationLookupResponse = {
  email: "jordan@example.com",
  expiresAt: "2026-11-09T12:00:00.000Z",
};
