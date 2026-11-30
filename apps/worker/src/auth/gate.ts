import {
  type Database,
  isEmptyInstall,
  memberStatusForUser,
  openInvitationByTokenHash,
  systemScope,
} from "../data";
import { isTokenShaped, tokenHash } from "./tokens";

/**
 * What the sign-in library asks before it makes a user or a session. Both
 * only read our tables: nothing of ours is written in the same step as one of
 * the library's writes (implementation plan §5.3).
 */
export type SignInGate = {
  /** Whether this address may sign up, given the token from an invitation link, if any. */
  mayCreateUser(email: string, invitation: unknown): Promise<boolean>;
  /** Whether this user may start a session: not when their member is disabled. */
  mayStartSession(authUserId: string): Promise<boolean>;
};

export function signInGate(database: Database): SignInGate {
  const scope = systemScope(database, "the sign-in library's sign-up and session checks");
  return {
    async mayCreateUser(email, invitation) {
      if (isTokenShaped(invitation)) {
        const open = await openInvitationByTokenHash(scope, await tokenHash(invitation));
        if (open !== null) return open.email === email.trim().toLowerCase();
      }
      // The first person on an empty install needs no invitation. Two at the
      // same moment both pass here; only the first gets a member.
      return isEmptyInstall(scope);
    },
    async mayStartSession(authUserId) {
      return (await memberStatusForUser(scope, authUserId)) !== "disabled";
    },
  };
}
