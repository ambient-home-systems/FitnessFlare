import {
  GrantableRole,
  type Invitation,
  type Member,
  MemberRole,
  MemberStatus,
  newId,
  type PasswordResetNotice,
} from "@fitnessflare/schema";
import { and, asc, count, desc, eq, gte, isNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import type { Orm } from "./database";
import { account, invitations, members, passkey, passwordResets, user } from "./schema";
import { type AdminScope, type SystemScope, systemOrm } from "./system";

// The members and invitations tables, and what sign-in needs to read from the
// sign-in library's tables. These are system tables (implementation plan
// §4.4): what sign-in needs takes a `SystemScope`, and what the admin routes
// need takes an `AdminScope`, which only the owner and admins can open.

type MemberRow = typeof members.$inferSelect;
type InvitationRow = typeof invitations.$inferSelect;

function toMember(row: MemberRow): Member {
  return {
    id: row.id,
    email: row.email,
    displayName: row.displayName,
    role: MemberRole.parse(row.role),
    status: MemberStatus.parse(row.status),
    timeZone: row.timeZone,
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toInvitation(row: InvitationRow): Invitation {
  return {
    id: row.id,
    email: row.email,
    role: GrantableRole.parse(row.role),
    invitedByMemberId: row.invitedByMemberId,
    expiresAt: row.expiresAt,
    createdAt: row.createdAt,
  };
}

/** Who a provider says is asking, as the member lookup needs it. */
export type SignInIdentity = {
  /** The sign-in library's user, or null for the dev provider. */
  readonly authUserId: string | null;
  readonly email: string;
  readonly displayName: string;
  /** When the library made the user, ISO 8601. Null for the dev provider. */
  readonly userCreatedAt: string | null;
};

async function findMember(db: Orm, identity: SignInIdentity) {
  const where =
    identity.authUserId === null
      ? eq(members.email, identity.email.toLowerCase())
      : eq(members.authUserId, identity.authUserId);
  return db.select().from(members).where(where).get();
}

/**
 * The member a sign-in belongs to, made on its first request if it may have
 * one. Null when it may not: the install has members and no open invitation
 * for this address was made before the sign-in was.
 *
 * Making a member is one batch, and each statement decides for itself, so two
 * requests at the same moment cannot make two owners:
 *
 * - On an install with no members, the first user the sign-in library made
 *   becomes the owner. Another user made at the same moment is not the first,
 *   and gets nothing.
 * - Otherwise the address needs an open, unexpired invitation, older than the
 *   user, which gives the role and is marked accepted in the same batch. An
 *   older user cannot claim a newer invitation: the invitation was meant for
 *   whoever signs up with its link. One that expired between sign-up and the
 *   first request lets nobody in (the T0.13 review, issue #25).
 *
 * Usually one read. A first request adds one batch and a second read.
 */
export async function memberForSignIn(
  scope: SystemScope,
  identity: SignInIdentity,
  now: Date = new Date(),
): Promise<Member | null> {
  const db = systemOrm(scope, "write");
  const found = await findMember(db, identity);
  if (found) return toMember(found);

  const id = newId(now.getTime());
  const at = now.toISOString();
  const email = identity.email.toLowerCase();
  const signedUpAt = identity.userCreatedAt ?? at;

  await db.batch([
    db.run(sql`
      INSERT INTO members
        (id, auth_user_id, email, display_name, role, status, time_zone, version, created_at, updated_at)
      SELECT ${id}, ${identity.authUserId}, ${email}, ${identity.displayName},
        CASE WHEN NOT EXISTS (SELECT 1 FROM members) THEN 'owner'
             ELSE (SELECT role FROM invitations
                   WHERE email = ${email} AND accepted_at IS NULL AND expires_at > ${at})
        END,
        'active', 'UTC', 1, ${at}, ${at}
      WHERE (
          NOT EXISTS (SELECT 1 FROM members)
          AND (${identity.authUserId} IS NULL
               OR ${identity.authUserId} = (SELECT id FROM "user" ORDER BY created_at, id LIMIT 1))
        )
        OR EXISTS (
          SELECT 1 FROM invitations
          WHERE email = ${email} AND accepted_at IS NULL AND created_at <= ${signedUpAt}
            AND expires_at > ${at}
        )
      ON CONFLICT DO NOTHING
    `),
    db.run(sql`
      UPDATE invitations SET accepted_at = ${at}
      WHERE email = ${email} AND accepted_at IS NULL
        AND EXISTS (SELECT 1 FROM members WHERE id = ${id})
    `),
  ]);

  const made = await findMember(db, identity);
  return made ? toMember(made) : null;
}

/** Whether nobody has signed up yet: no member and no user of the sign-in library. */
export async function isEmptyInstall(scope: SystemScope): Promise<boolean> {
  const db = systemOrm(scope, "read");
  const [memberCount, userCount] = await db.batch([
    db.select({ n: count() }).from(members),
    db.select({ n: count() }).from(user),
  ]);
  return (memberCount[0]?.n ?? 0) === 0 && (userCount[0]?.n ?? 0) === 0;
}

/**
 * A member who may still have work done for them: active, by ID. Null for a
 * member who is disabled or gone. The job runner asks before it opens their
 * profile (T2.3).
 */
export async function activeMember(scope: SystemScope, id: string): Promise<Member | null> {
  const row = await systemOrm(scope, "read")
    .select()
    .from(members)
    .where(and(eq(members.id, id), eq(members.status, "active")))
    .get();
  return row ? toMember(row) : null;
}

/** The IDs of every active member, for the daily sweep to walk one at a time (T2.3). */
export async function activeMemberIds(scope: SystemScope): Promise<string[]> {
  const rows = await systemOrm(scope, "read")
    .select({ id: members.id })
    .from(members)
    .where(eq(members.status, "active"))
    .orderBy(asc(members.id));
  return rows.map((row) => row.id);
}

/** The status of the member a sign-in library user belongs to, or null when there is none yet. */
export async function memberStatusForUser(scope: SystemScope, authUserId: string) {
  const row = await systemOrm(scope, "read")
    .select({ status: members.status })
    .from(members)
    .where(eq(members.authUserId, authUserId))
    .get();
  return row ? MemberStatus.parse(row.status) : null;
}

/** How a sign-in library user can prove who they are: password, passkeys, TOTP. */
export async function signInFactors(scope: SystemScope, authUserId: string) {
  const db = systemOrm(scope, "read");
  const [passwords, passkeys, users] = await db.batch([
    db
      .select({ n: count() })
      .from(account)
      .where(
        and(
          eq(account.userId, authUserId),
          eq(account.providerId, "credential"),
          sql`${account.password} IS NOT NULL`,
        ),
      ),
    db.select({ n: count() }).from(passkey).where(eq(passkey.userId, authUserId)),
    db.select({ totp: user.twoFactorEnabled }).from(user).where(eq(user.id, authUserId)),
  ]);
  return {
    password: (passwords[0]?.n ?? 0) > 0,
    passkeys: passkeys[0]?.n ?? 0,
    totp: users[0]?.totp === true,
  };
}

/** Every member, oldest first. */
export async function listMembers(scope: AdminScope): Promise<Member[]> {
  const rows = await systemOrm(scope, "read")
    .select()
    .from(members)
    .orderBy(asc(members.createdAt));
  return rows.map(toMember);
}

/** One member by ID, with the sign-in library user behind it. */
export async function getMember(scope: AdminScope, id: string) {
  const row = await systemOrm(scope, "read").select().from(members).where(eq(members.id, id)).get();
  return row ? { member: toMember(row), authUserId: row.authUserId } : null;
}

export type MemberChanges = { role?: GrantableRole; status?: MemberStatus };

/**
 * Changes a member's role or status, if the row is still at the version the
 * caller read. Answers the changed member, the current one on a stale
 * version, or null when there is no such member.
 */
export async function updateMember(
  scope: AdminScope,
  id: string,
  version: number,
  changes: MemberChanges,
  now: Date = new Date(),
): Promise<{ updated: Member } | { stale: Member } | null> {
  const db = systemOrm(scope, "write");
  const rows = await db
    .update(members)
    .set({
      ...(changes.role ? { role: changes.role } : {}),
      ...(changes.status ? { status: changes.status } : {}),
      version: sql`${members.version} + 1`,
      updatedAt: now.toISOString(),
    })
    .where(and(eq(members.id, id), eq(members.version, version)))
    .returning();
  const updated = rows[0];
  if (updated) return { updated: toMember(updated) };
  const current = await getMember(scope, id);
  return current ? { stale: current.member } : null;
}

/**
 * Changes the signed-in member's own time zone, if their row is still at the
 * version they read. The ID is the actor's, from the sign-in middleware, so
 * no member changes another's; the time zone is the only column it writes.
 */
export async function setOwnTimeZone(
  scope: SystemScope,
  actorMemberId: string,
  version: number,
  timeZone: string,
  now: Date = new Date(),
): Promise<{ updated: Member } | { stale: Member } | null> {
  const db = systemOrm(scope, "write");
  const rows = await db
    .update(members)
    .set({ timeZone, version: sql`${members.version} + 1`, updatedAt: now.toISOString() })
    .where(and(eq(members.id, actorMemberId), eq(members.version, version)))
    .returning();
  const updated = rows[0];
  if (updated) return { updated: toMember(updated) };
  const current = await db.select().from(members).where(eq(members.id, actorMemberId)).get();
  return current ? { stale: toMember(current) } : null;
}

/** Invitations not yet accepted, newest first, expired ones included. */
export async function listOpenInvitations(scope: AdminScope): Promise<Invitation[]> {
  const rows = await systemOrm(scope, "read")
    .select()
    .from(invitations)
    .where(isNull(invitations.acceptedAt))
    .orderBy(sql`${invitations.createdAt} DESC`);
  return rows.map(toInvitation);
}

export type NewInvitation = {
  id: string;
  email: string;
  role: GrantableRole;
  invitedByMemberId: string;
  tokenHash: string;
  expiresAt: string;
};

/**
 * Makes an invitation, replacing any open one for the same address in the
 * same batch. Safe to repeat: the ID is the client's, and a repeat with the
 * same address and role answers the invitation already made.
 */
export async function createInvitation(
  scope: AdminScope,
  input: NewInvitation,
  now: Date = new Date(),
): Promise<{ invitation: Invitation } | { refused: "id_taken" } | { refused: "already_a_member" }> {
  const db = systemOrm(scope, "write");
  const existing = await db.select().from(invitations).where(eq(invitations.id, input.id)).get();
  if (existing) {
    return existing.email === input.email && existing.role === input.role
      ? { invitation: toInvitation(existing) }
      : { refused: "id_taken" };
  }
  const member = await db
    .select({ id: members.id })
    .from(members)
    .where(eq(members.email, input.email))
    .get();
  if (member) return { refused: "already_a_member" };

  const at = now.toISOString();
  await db.batch([
    db
      .delete(invitations)
      .where(and(eq(invitations.email, input.email), isNull(invitations.acceptedAt))),
    db
      .insert(invitations)
      .values({ ...input, acceptedAt: null, createdAt: at })
      .onConflictDoNothing({ target: invitations.id }),
  ]);
  const made = await db.select().from(invitations).where(eq(invitations.id, input.id)).get();
  if (!made) throw new Error("The invitation was not saved");
  return made.email === input.email && made.role === input.role
    ? { invitation: toInvitation(made) }
    : { refused: "id_taken" };
}

/** An open, unexpired invitation by the hash of its token. */
export async function openInvitationByTokenHash(
  scope: SystemScope,
  tokenHash: string,
  now: Date = new Date(),
): Promise<Invitation | null> {
  const row = await systemOrm(scope, "read")
    .select()
    .from(invitations)
    .where(and(eq(invitations.tokenHash, tokenHash), isNull(invitations.acceptedAt)))
    .get();
  if (!row || row.expiresAt <= now.toISOString()) return null;
  return toInvitation(row);
}

/** Deletes an invitation that has not been accepted. Deleting one already gone is not an error. */
export async function deleteOpenInvitation(scope: AdminScope, id: string): Promise<void> {
  await systemOrm(scope, "write")
    .delete(invitations)
    .where(and(eq(invitations.id, id), isNull(invitations.acceptedAt)));
}

/**
 * A sign-in library user with this address and no member: someone who signed
 * up and was never let in, such as the second of two sign-ups on an empty
 * install. Inviting the address removes it, so the invitee can sign up.
 */
export async function unenrolledUserId(scope: AdminScope, email: string): Promise<string | null> {
  const row = await systemOrm(scope, "read")
    .select({ id: user.id })
    .from(user)
    .leftJoin(members, eq(members.authUserId, user.id))
    .where(and(eq(user.email, email.toLowerCase()), isNull(members.id)))
    .get();
  return row?.id ?? null;
}

/**
 * Records that the scope's owner or admin is making a reset link for a member
 * (implementation plan §5.4, as built in T0.13). The admin route calls this
 * before it asks the sign-in library for the link, so no link exists without
 * its row; a read-only credential is refused here, before any link is made.
 */
export async function recordPasswordReset(
  scope: AdminScope,
  memberId: string,
  now: Date = new Date(),
): Promise<void> {
  await systemOrm(scope, "write")
    .insert(passwordResets)
    .values({
      id: newId(now.getTime()),
      memberId,
      madeByMemberId: scope.actorMemberId,
      createdAt: now.toISOString(),
    });
}

const maker = alias(members, "maker");

/**
 * The reset links made for a member since `since`, newest first. There is no
 * way to dismiss one: anyone signed in as the member could, the person who
 * used the link included.
 */
export async function recentPasswordResets(
  scope: SystemScope,
  memberId: string,
  since: Date,
): Promise<PasswordResetNotice[]> {
  const rows = await systemOrm(scope, "read")
    .select({
      id: passwordResets.id,
      madeBy: maker.displayName,
      madeAt: passwordResets.createdAt,
    })
    .from(passwordResets)
    .leftJoin(maker, eq(maker.id, passwordResets.madeByMemberId))
    .where(
      and(
        eq(passwordResets.memberId, memberId),
        gte(passwordResets.createdAt, since.toISOString()),
      ),
    )
    .orderBy(desc(passwordResets.createdAt), desc(passwordResets.id));
  return rows.map((row) => ({ id: row.id, madeBy: row.madeBy ?? null, madeAt: row.madeAt }));
}
