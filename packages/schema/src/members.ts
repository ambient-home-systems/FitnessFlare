import { z } from "zod";
import { TimeZone } from "./dates";
import { Id } from "./id";
import { LIMITS, Timestamp } from "./primitives";

/**
 * What a member may do to the install. Being an admin manages members and
 * invitations; it gives no access to anyone's data (implementation plan §4.3).
 * There is one owner, the first person to sign up.
 */
export const MemberRole = z.enum(["owner", "admin", "member"]);
export type MemberRole = z.infer<typeof MemberRole>;

/** The roles an invitation or a change of role may give: never `owner`. */
export const GrantableRole = z.enum(["admin", "member"]);
export type GrantableRole = z.infer<typeof GrantableRole>;

/** A disabled member cannot sign in, and every request they make is refused. */
export const MemberStatus = z.enum(["active", "disabled"]);
export type MemberStatus = z.infer<typeof MemberStatus>;

/** An email address as stored: trimmed and lower-cased. */
export const Email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Not an email address").max(LIMITS.emailLength));

export const Member = z.object({
  id: Id,
  email: z.string(),
  displayName: z.string(),
  role: MemberRole,
  status: MemberStatus,
  /** An IANA time zone, for jobs that must know the member's day. */
  timeZone: z.string(),
  version: z.number().int(),
  createdAt: Timestamp,
  updatedAt: Timestamp,
});
export type Member = z.infer<typeof Member>;

/**
 * How the member proved who they are on this request, and what the sign-in
 * screens need to know: whether to ask for a second factor. A member who signs
 * in with a password and has neither a passkey nor TOTP is asked to add one,
 * and may carry on without (the owner's decision of 30 Nov 2026).
 */
export const SignInFactors = z.object({
  method: z.enum(["session", "dev"]),
  password: z.boolean(),
  passkeys: z.number().int().nonnegative(),
  totp: z.boolean(),
  askForSecondFactor: z.boolean(),
});
export type SignInFactors = z.infer<typeof SignInFactors>;

/**
 * A profile the member may open. Each member sees only their own data (the
 * owner's decision of 1 Dec 2026, built in T0.15), so `/me` lists one: theirs.
 */
export const ProfileSummary = z.object({
  id: Id,
  displayName: z.string(),
});
export type ProfileSummary = z.infer<typeof ProfileSummary>;

/**
 * A password reset link the owner or an admin made for this member
 * (implementation plan §5.4, as built in T0.13). Whoever holds a link can set
 * the member's password, so `/me` lists every one made in the last
 * `PASSWORD_RESET_NOTICE_DAYS`, and nothing dismisses one.
 */
export const PasswordResetNotice = z.object({
  id: Id,
  /** The display name of who made it; null once they are no longer a member. */
  madeBy: z.string().nullable(),
  madeAt: Timestamp,
});
export type PasswordResetNotice = z.infer<typeof PasswordResetNotice>;

/** How long `/me` lists a reset link made for the member. */
export const PASSWORD_RESET_NOTICE_DAYS = 30;

/** `GET /api/v1/me` */
export const MeResponse = z.object({
  member: Member,
  signIn: SignInFactors,
  profiles: z.array(ProfileSummary),
  /** Reset links made for this member in the last `PASSWORD_RESET_NOTICE_DAYS`, newest first. */
  passwordResets: z.array(PasswordResetNotice),
});
export type MeResponse = z.infer<typeof MeResponse>;

/**
 * `PATCH /api/v1/me`: the member's own time zone (feature spec §13.1), naming
 * the version read. Nothing else about a member is theirs to change here.
 */
export const UpdateMeRequest = z
  .object({ version: z.number().int().positive(), timeZone: TimeZone })
  .strict();
export type UpdateMeRequest = z.infer<typeof UpdateMeRequest>;

/** `GET /api/v1/admin/members` */
export const MembersResponse = z.object({ members: z.array(Member) });
export type MembersResponse = z.infer<typeof MembersResponse>;

/**
 * `PATCH /api/v1/admin/members/:id`. Names the version it read; a stale one
 * answers 409 with the current row.
 */
export const UpdateMemberRequest = z
  .object({
    version: z.number().int().nonnegative(),
    role: GrantableRole.optional(),
    status: MemberStatus.optional(),
  })
  .strict()
  .refine((body) => body.role !== undefined || body.status !== undefined, {
    message: "Nothing to change",
  });
export type UpdateMemberRequest = z.infer<typeof UpdateMemberRequest>;

/** `PATCH /api/v1/admin/members/:id` and `PATCH /api/v1/me`, and the body of their 409. */
export const MemberResponse = z.object({ member: Member });
export type MemberResponse = z.infer<typeof MemberResponse>;

export const Invitation = z.object({
  id: Id,
  email: z.string(),
  role: GrantableRole,
  invitedByMemberId: Id,
  expiresAt: Timestamp,
  createdAt: Timestamp,
});
export type Invitation = z.infer<typeof Invitation>;

/** `GET /api/v1/admin/invitations`: the ones not yet accepted, expired ones included. */
export const InvitationsResponse = z.object({ invitations: z.array(Invitation) });
export type InvitationsResponse = z.infer<typeof InvitationsResponse>;

/** `POST /api/v1/admin/invitations`. The client sends the ID, so a repeat is harmless. */
export const CreateInvitationRequest = z
  .object({
    id: Id,
    email: Email,
    role: GrantableRole.default("member"),
  })
  .strict();
export type CreateInvitationRequest = z.infer<typeof CreateInvitationRequest>;

/**
 * The invitation and the link to hand over. The link carries its token after
 * `#`, so the token never reaches a server log when the page is opened.
 */
export const CreateInvitationResponse = z.object({
  invitation: Invitation,
  link: z.url(),
});
export type CreateInvitationResponse = z.infer<typeof CreateInvitationResponse>;

/**
 * `POST /api/v1/invitations/lookup`, with no sign-in: the token from an
 * invitation link. It goes in the body, not the path, so that it stays out of
 * request logs, as the `#` keeps it out of the page's own address (the T0.13
 * review, issue #25).
 */
export const InvitationLookupRequest = z.object({ token: z.string().max(200) });
export type InvitationLookupRequest = z.infer<typeof InvitationLookupRequest>;

/** `POST /api/v1/invitations/lookup`: what the accept-invitation screen shows. */
export const InvitationLookupResponse = z.object({
  email: z.string(),
  expiresAt: Timestamp,
});
export type InvitationLookupResponse = z.infer<typeof InvitationLookupResponse>;

/**
 * `GET /api/v1/install`, with no sign-in: whether nobody has signed up yet.
 * On an empty install the first person signs up without an invitation and
 * becomes the owner, and the app shows them that form (T0.12).
 */
export const InstallResponse = z.object({ firstRun: z.boolean() });
export type InstallResponse = z.infer<typeof InstallResponse>;

/**
 * The extra field the sign-in library's sign-up takes: the token from the
 * invitation link. `POST /api/v1/auth/sign-up/email` with
 * `{ name, email, password, invitation }`.
 */
export const INVITATION_FIELD = "invitation";

/** `POST /api/v1/admin/members/:id/reset-link`: a one-time link, for the admin to hand over. */
export const ResetLinkResponse = z.object({
  link: z.url(),
  expiresAt: Timestamp,
});
export type ResetLinkResponse = z.infer<typeof ResetLinkResponse>;
