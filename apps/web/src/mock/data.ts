import type { Invitation, Member, PasswordResetNotice } from "@fitnessflare/schema";
import {
  alex,
  alexMe,
  FIXTURE_GROUP,
  FIXTURE_TIME,
  fixtureId,
  robin,
  sam,
} from "@fitnessflare/schema/fixtures";
import type { PasskeySummary } from "../pages/account/PasskeysScreen";
import type { Place } from "../shell/nav";
import type { Target } from "../ui/AppLink";

/**
 * Invented sign-in details for the mock screens, beside the shared fixtures.
 * None of it is a real key or code: the setup key spells out text, and the
 * backup codes were typed by hand.
 */
export const mockPasskeys: PasskeySummary[] = [
  { id: "mock-passkey-1", name: "iPhone", createdAt: FIXTURE_TIME },
];

export const mockTotpUri =
  "otpauth://totp/FitnessFlare:alex%40example.com?secret=JBSWY3DPEHPK3PXPMFRGGZDFMZTWQ2LK&issuer=FitnessFlare";

export const mockBackupCodes = [
  "k7q2m-9xr4t",
  "p3w8d-c6n2h",
  "f9t4v-m2k7s",
  "b5r8j-w3q6e",
  "h2n7c-t9d4x",
  "s6m3p-k8f2w",
  "x4d9q-r7b5n",
  "e8k2t-v5h3m",
  "w3f6s-n9c2r",
  "m7b4x-q2t8k",
];

export const me = alexMe;

/** An ID group for the mock invitations, past the shared fixtures' own groups. */
const MOCK_INVITATION_GROUP = 0x50;

/** Where the tab bar leads in the harness: the same place in the shell mock, keeping the state. */
export function shellLinks(search: Record<string, string>): Record<Place, Target> {
  const at = (place: Place): Target => ({ to: `/mock/shell/${place}`, search });
  return {
    today: at("today"),
    foods: at("foods"),
    log: at("log"),
    goals: at("goals"),
    more: at("more"),
  };
}

/**
 * The household as the owner and admins see it (T0.16): the shared fixtures'
 * three members, one more whose sign-in is off, and two invitations, one past
 * its day. The links are at example.com and their tokens are typed by hand.
 */
export const mockCasey: Member = {
  ...sam,
  id: fixtureId(FIXTURE_GROUP.member, 4),
  email: "casey@example.com",
  displayName: "Casey",
  status: "disabled",
  version: 3,
};

export const mockHousehold: { members: Member[]; invitations: Invitation[] } = {
  members: [alex, robin, sam, mockCasey],
  invitations: [
    {
      id: fixtureId(MOCK_INVITATION_GROUP, 1),
      email: "jordan@example.com",
      role: "member",
      invitedByMemberId: alex.id,
      expiresAt: "2026-11-09T12:00:00.000Z",
      createdAt: FIXTURE_TIME,
    },
    {
      id: fixtureId(MOCK_INVITATION_GROUP, 2),
      email: "taylor@example.com",
      role: "admin",
      invitedByMemberId: alex.id,
      expiresAt: "2026-11-01T09:00:00.000Z",
      createdAt: "2026-10-25T09:00:00.000Z",
    },
  ],
};

export const mockInvitationLink =
  "https://app.example.com/invitation#mockInvitationTokenTypedByHandForReview0001";

export const mockResetLink =
  "https://app.example.com/reset-password#mockResetTokenTypedByHandForReview000001";

/** An ID group for the mock reset links, past the shared fixtures' own groups. */
const MOCK_RESET_GROUP = 0x51;

/**
 * The reset links made for Sam (T0.19), newest first: one by Robin, an admin,
 * on the fixtures' day, and an older one by someone no longer in the household.
 */
export const mockResets: PasswordResetNotice[] = [
  {
    id: fixtureId(MOCK_RESET_GROUP, 2),
    madeBy: robin.displayName,
    madeAt: "2026-11-02T09:41:00.000Z",
  },
  { id: fixtureId(MOCK_RESET_GROUP, 1), madeBy: null, madeAt: "2026-10-20T18:05:00.000Z" },
];
